'use client'

/**
 * SPIKE S1+S2 — throwaway experiment, NOT part of the product.
 *
 * Answers two questions from docs/08 §3 before any avatar work is scheduled:
 *   S1  Can a WebView render a Three.js talking head at an acceptable framerate on a real
 *       mid-range phone? (If not, "one web implementation reused everywhere" is dead.)
 *   S2  Does audio-driven viseme estimation look right in EN / DE / ZH? (If not, we must fall
 *       back to a cascade pipeline and give up latency + barge-in quality.)
 *
 * Microphone input is used on purpose rather than a TTS clip: it is the same signal path
 * production would use, and it lets a human speak all three languages and judge immediately.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  computeRms,
  computeSpectralCentroid,
  SILENT_VISEMES,
  VisemeEstimator,
  type VisemeWeights,
} from '@/lib/spike/audio-visemes'

// Ready Player Me serves GLB avatars; morphTargets=ARKit gives the blendshapes we drive.
const DEFAULT_AVATAR =
  'https://models.readyplayer.me/64bfa15f0e72c63d7c3934a6.glb?morphTargets=ARKit,Oculus%20Visemes&textureAtlas=1024'

// All three product languages must be judged — lip shapes differ per language, and English is a
// primary market, not an afterthought.
const TEST_PHRASES: Array<{ lang: string; flag: string; text: string; hint: string }> = [
  {
    lang: 'English', flag: 'EN',
    text: 'Tell me about a time you solved a difficult problem under pressure.',
    hint: 'Watch "oo" in "solved" (round) vs "ee" in "me" (spread)',
  },
  {
    lang: 'Deutsch', flag: 'DE',
    text: 'Erzählen Sie mir von einer schwierigen Situation, die Sie gelöst haben.',
    hint: 'Umlaute (ö/ü) sollten runde Lippen zeigen',
  },
  {
    lang: '中文', flag: 'ZH',
    text: '请讲一个你在压力下解决困难问题的经历。',
    hint: '注意「压力」的圆唇 vs「机」的展唇',
  },
]

type Status = 'idle' | 'loading' | 'ready' | 'listening' | 'error'

export default function AvatarSpikePage() {
  const mountRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [fps, setFps] = useState(0)
  const [minFps, setMinFps] = useState(999)
  const [weights, setWeights] = useState<VisemeWeights>(SILENT_VISEMES)
  const [gain, setGain] = useState(1)
  const [avatarUrl, setAvatarUrl] = useState(DEFAULT_AVATAR)
  const [morphsFound, setMorphsFound] = useState<string[]>([])
  const [deviceInfo, setDeviceInfo] = useState('')

  const gainRef = useRef(gain)
  gainRef.current = gain

  // Mutable refs for the render loop — putting these in state would re-render every frame.
  const sceneRef = useRef<{
    renderer?: THREE.WebGLRenderer
    scene?: THREE.Scene
    camera?: THREE.PerspectiveCamera
    meshes: THREE.Mesh[]
    raf?: number
  }>({ meshes: [] })
  const audioRef = useRef<{
    ctx?: AudioContext
    analyser?: AnalyserNode
    stream?: MediaStream
    estimator: VisemeEstimator
  }>({ estimator: new VisemeEstimator() })

  useEffect(() => {
    setDeviceInfo(
      `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x · ` +
      `${navigator.hardwareConcurrency || '?'} cores · ${navigator.userAgent.slice(0, 60)}`
    )
  }, [])

  const loadAvatar = useCallback(async (overrideUrl?: string) => {
    if (!mountRef.current) return
    const url = overrideUrl ?? avatarUrl
    setStatus('loading')
    setError('')

    const mount = mountRef.current
    const width = mount.clientWidth
    const height = mount.clientHeight

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    // Cap DPR: phones report 3x, and rendering 3x costs framerate for no visible gain here.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    mount.innerHTML = ''
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 100)
    camera.position.set(0, 1.62, 0.75)
    camera.lookAt(0, 1.6, 0)

    scene.add(new THREE.AmbientLight(0xffffff, 1.6))
    const key = new THREE.DirectionalLight(0xffffff, 1.4)
    key.position.set(1, 2, 2)
    scene.add(key)

    sceneRef.current = { renderer, scene, camera, meshes: [] }

    try {
      const gltf = await new GLTFLoader().loadAsync(url)
      scene.add(gltf.scene)

      const meshes: THREE.Mesh[] = []
      const found = new Set<string>()
      gltf.scene.traverse(obj => {
        const mesh = obj as THREE.Mesh
        if (mesh.isMesh && mesh.morphTargetDictionary) {
          meshes.push(mesh)
          Object.keys(mesh.morphTargetDictionary).forEach(k => found.add(k))
        }
      })
      sceneRef.current.meshes = meshes
      setMorphsFound([...found])

      if (meshes.length === 0) {
        setError('模型加载了，但没有找到 morph targets（blendshapes）——无法驱动口型。检查 URL 是否带 morphTargets 参数。')
        setStatus('error')
        return
      }
      setStatus('ready')
    } catch (e) {
      setError(
        `模型加载失败：${(e as Error).message}。` +
        `如果是网络/DNS 问题（常见于中国大陆访问 readyplayer.me），请改用下方的「选择本地 .glb 文件」——` +
        `先在 readyplayer.me 生成形象并下载 GLB。生产环境本来也必须自托管模型，不能依赖国外 CDN。`
      )
      setStatus('error')
      return
    }

    // ---- render loop + FPS sampling ----
    let frames = 0
    let lastSample = performance.now()
    let warmupUntil = performance.now() + 2000 // ignore load-time stutter in the min-FPS figure

    const animate = () => {
      sceneRef.current.raf = requestAnimationFrame(animate)

      const analyser = audioRef.current.analyser
      let w = SILENT_VISEMES
      if (analyser) {
        const time = new Float32Array(analyser.fftSize)
        const freq = new Uint8Array(analyser.frequencyBinCount)
        analyser.getFloatTimeDomainData(time)
        analyser.getByteFrequencyData(freq)
        const rms = computeRms(time)
        const centroid = computeSpectralCentroid(
          freq, audioRef.current.ctx?.sampleRate ?? 48000, analyser.fftSize)
        w = audioRef.current.estimator.update(rms, centroid, gainRef.current)
      }

      for (const mesh of sceneRef.current.meshes) {
        const dict = mesh.morphTargetDictionary
        const infl = mesh.morphTargetInfluences
        if (!dict || !infl) continue
        for (const [name, value] of Object.entries(w)) {
          const idx = dict[name]
          if (idx !== undefined) infl[idx] = value
        }
      }

      renderer.render(scene, camera)

      frames++
      const now = performance.now()
      if (now - lastSample >= 500) {
        const currentFps = Math.round((frames * 1000) / (now - lastSample))
        setFps(currentFps)
        if (now > warmupUntil) setMinFps(prev => Math.min(prev, currentFps))
        setWeights(w)
        frames = 0
        lastSample = now
      }
    }
    animate()
  }, [avatarUrl])

  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      })
      const ctx = new AudioContext()
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.1
      source.connect(analyser)
      audioRef.current = { ctx, analyser, stream, estimator: new VisemeEstimator() }
      setStatus('listening')
      setMinFps(999)
    } catch (e) {
      setError(`麦克风打不开：${(e as Error).message}。手机上必须用 HTTPS 或 localhost 才能授权麦克风。`)
      setStatus('error')
    }
  }

  const stopMic = () => {
    audioRef.current.stream?.getTracks().forEach(t => t.stop())
    audioRef.current.ctx?.close()
    audioRef.current = { estimator: new VisemeEstimator() }
    setStatus('ready')
  }

  useEffect(() => () => {
    if (sceneRef.current.raf) cancelAnimationFrame(sceneRef.current.raf)
    sceneRef.current.renderer?.dispose()
    audioRef.current.stream?.getTracks().forEach(t => t.stop())
    audioRef.current.ctx?.close()
  }, [])

  const fpsColor = fps >= 50 ? 'text-green-600' : fps >= 30 ? 'text-amber-600' : 'text-red-600'

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <header>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 inline-block px-2 py-0.5 rounded">
            SPIKE · 实验代码，不是产品功能
          </p>
          <h1 className="text-xl font-bold text-gray-900 mt-2">数字人 Spike：WebView 性能 + 音频驱动口型</h1>
          <p className="text-sm text-gray-600 mt-1">
            要回答两件事：<b>①</b> 手机 WebView 里 3D 帧率够不够；<b>②</b> 纯音频推断的口型在
            EN/DE/ZH 三语下像不像。判断标准见页面底部。
          </p>
        </header>

        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div ref={mountRef} className="w-full h-[380px] bg-gradient-to-b from-slate-100 to-slate-200" />

          <div className="p-4 space-y-3 border-t border-gray-100">
            <div className="flex flex-wrap items-center gap-3">
              {status === 'idle' && (
                <button onClick={() => loadAvatar()} className="btn-primary">① 加载 3D 形象</button>
              )}
              {status === 'loading' && <span className="text-sm text-gray-500">加载中…（首次需下载约 10-20MB 模型）</span>}
              {status === 'ready' && (
                <button onClick={startMic} className="btn-primary">② 打开麦克风开始测试</button>
              )}
              {status === 'listening' && (
                <button onClick={stopMic} className="btn-secondary">停止</button>
              )}
              {status === 'error' && (
                <button onClick={() => loadAvatar()} className="btn-secondary">重试</button>
              )}

              {(status === 'ready' || status === 'listening') && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-500">FPS</span>
                  <span className={`font-mono font-bold ${fpsColor}`}>{fps}</span>
                  {minFps < 999 && <span className="text-gray-400 font-mono text-xs">min {minFps}</span>}
                </div>
              )}
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-xl">{error}</div>
            )}

            {status === 'listening' && (
              <>
                <label className="block text-sm">
                  <span className="text-gray-600">麦克风灵敏度（不同设备差异很大，调到说话时嘴自然张合）</span>
                  <input type="range" min="0.3" max="3" step="0.1" value={gain}
                    onChange={e => setGain(Number(e.target.value))} className="w-full mt-1" />
                </label>
                <div className="grid grid-cols-5 gap-2 text-[11px]">
                  {Object.entries(weights).map(([k, v]) => (
                    <div key={k} className="bg-slate-50 rounded-lg p-1.5">
                      <div className="text-gray-500 truncate">{k}</div>
                      <div className="h-1.5 bg-gray-200 rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-primary-500" style={{ width: `${v * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <section className="bg-white rounded-2xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800 mb-2">三语测试句（请三种都念一遍）</h2>
          <div className="space-y-2">
            {TEST_PHRASES.map(p => (
              <div key={p.flag} className="flex gap-3 text-sm">
                <span className="font-mono text-xs bg-primary-100 text-primary-700 px-1.5 py-0.5 rounded h-fit">{p.flag}</span>
                <div>
                  <p className="text-gray-800">{p.text}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{p.hint}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-4 text-sm">
          <h2 className="font-semibold text-gray-800 mb-2">判断标准（请照这个记录结论）</h2>
          <ul className="space-y-1.5 text-gray-700">
            <li><b>S1 性能</b>：真机上持续 <b>≥30 FPS</b> 且不明显发烫 → WebView 路线可行。
              低于 30 或几分钟就烫手 → 需要改原生渲染。</li>
            <li><b>S2 口型</b>：说话时嘴的开合<b>跟得上</b>、停顿时嘴<b>闭上</b>、圆唇/展唇有区别
              → 音频驱动够用，保留低延迟对话方案。
              如果看起来像「乱动的嘴」或明显对不上 → 必须改级联管线（牺牲延迟换精度）。</li>
            <li><b>三语都要测</b>——英语、德语、中文的音素分布不同，只测一种不算数。</li>
          </ul>
          {morphsFound.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs text-gray-500">
                模型里找到 {morphsFound.length} 个 morph target（点开看）
              </summary>
              <p className="mt-1 text-[11px] font-mono text-gray-500 break-all">{morphsFound.join(', ')}</p>
            </details>
          )}
          {deviceInfo && <p className="mt-3 text-[11px] text-gray-400 font-mono break-all">{deviceInfo}</p>}
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-gray-800">模型来源</p>
            <p className="text-xs text-gray-500 mt-0.5">
              CDN 加载不了（中国大陆常见）就用本地文件。
              <b>生产环境无论如何都要自托管模型</b>，不能依赖 readyplayer.me 的 CDN。
            </p>
          </div>

          <label className="block text-sm">
            <span className="text-gray-600">A. 从 URL 加载</span>
            <input value={avatarUrl} onChange={e => setAvatarUrl(e.target.value)}
              className="input mt-1 font-mono text-xs" />
          </label>

          <label className="block text-sm">
            <span className="text-gray-600">
              B. 选择本地 .glb 文件（先去 <a href="https://readyplayer.me" target="_blank" rel="noreferrer"
                className="text-primary-600 underline">readyplayer.me</a> 免费生成并下载）
            </span>
            <input
              type="file"
              accept=".glb,model/gltf-binary"
              onChange={e => {
                const file = e.target.files?.[0]
                if (!file) return
                // Object URL keeps the file entirely client-side — nothing is uploaded anywhere.
                const objectUrl = URL.createObjectURL(file)
                setAvatarUrl(file.name)
                loadAvatar(objectUrl)
              }}
              className="mt-1 block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3
                         file:rounded-lg file:border-0 file:bg-primary-50 file:text-primary-700 file:text-xs"
            />
          </label>
        </section>
      </div>
    </main>
  )
}
