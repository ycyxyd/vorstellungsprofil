'use client'

/**
 * SPIKE S1+S2 — throwaway experiment, NOT part of the product.
 *
 * Answers two questions from docs/08 §3 before any avatar work is scheduled:
 *   S1  Can a WebView render a real 3D avatar at an acceptable framerate on a mid-range phone?
 *       (If not, "one web implementation reused everywhere" is dead.)
 *   S2  Does audio-driven viseme detection look right in EN / DE / ZH? (If not, we must fall back
 *       to a cascade pipeline and give up latency + barge-in quality.)
 *
 * Stack, and why:
 *   - VRM + @pixiv/three-vrm — open standard, self-hosted file (no third-party CDN in the runtime
 *     path), standardised aa/ih/ou/ee/oh visemes
 *   - wawa-lipsync — purpose-built browser viseme detection from audio (frequency bands + deltas),
 *     which is what production would use since realtime speech APIs emit audio without phoneme
 *     timestamps
 *
 * Microphone input is used on purpose rather than a TTS clip: it is the same signal path
 * production would use, and it lets a human speak all three languages and judge immediately.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Lipsync } from 'wawa-lipsync'
import type { VRM } from '@pixiv/three-vrm'
import {
  mapOculusToVrm,
  smoothVrmVisemes,
  SILENT_VRM_VISEMES,
  VRM_VISEMES,
  type VrmVisemeWeights,
} from '@/lib/spike/viseme-mapping'
import { applyVrmVisemes, frameHead, loadVrmAvatar } from '@/lib/spike/vrm-avatar'

const SELF_HOSTED_AVATAR = '/models/spike-avatar.vrm'

// All three product languages must be judged — lip shapes differ per language, and English is a
// primary market, not an afterthought.
const TEST_PHRASES: Array<{ flag: string; text: string; hint: string }> = [
  {
    flag: 'EN',
    text: 'Tell me about a time you solved a difficult problem under pressure.',
    hint: 'Watch "oo" in "solved" (round) vs "ee" in "me" (spread)',
  },
  {
    flag: 'DE',
    text: 'Erzählen Sie mir von einer schwierigen Situation, die Sie gelöst haben.',
    hint: 'Umlaute (ö/ü) sollten runde Lippen zeigen',
  },
  {
    flag: 'ZH',
    text: '请讲一个你在压力下解决困难问题的经历。',
    hint: '注意「压力」的圆唇 vs「机」的展唇',
  },
]

type Status = 'idle' | 'loading' | 'ready' | 'listening' | 'demo' | 'error'

export default function AvatarSpikePage() {
  const mountRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [fps, setFps] = useState(0)
  const [minFps, setMinFps] = useState(999)
  const [weights, setWeights] = useState<VrmVisemeWeights>(SILENT_VRM_VISEMES)
  const [availableVisemes, setAvailableVisemes] = useState<string[]>([])
  const [deviceInfo, setDeviceInfo] = useState('')
  const [currentViseme, setCurrentViseme] = useState('')
  // Hardware-independent cost figures. FPS alone cannot be compared across devices, but triangle
  // and draw-call counts explain WHY a device is slow and predict how much a lighter model helps.
  const [renderStats, setRenderStats] = useState<{ tris: number; calls: number } | null>(null)

  const sceneRef = useRef<{
    renderer?: THREE.WebGLRenderer
    scene?: THREE.Scene
    camera?: THREE.PerspectiveCamera
    vrm?: VRM
    raf?: number
    clock: THREE.Clock
  }>({ clock: new THREE.Clock() })

  const lipsyncRef = useRef<Lipsync | null>(null)
  const smoothedRef = useRef<VrmVisemeWeights>(SILENT_VRM_VISEMES)
  const demoRef = useRef<(() => VrmVisemeWeights) | null>(null)
  // Written by the fixed-rate audio timer, read by the render loop.
  const latestVisemeRef = useRef<VrmVisemeWeights>(SILENT_VRM_VISEMES)
  const audioTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setDeviceInfo(
      `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x · ` +
      `${navigator.hardwareConcurrency || '?'} cores · ${navigator.userAgent.slice(0, 70)}`
    )
  }, [])

  const loadAvatar = useCallback(async (url: string) => {
    if (!mountRef.current) return
    setStatus('loading')
    setError('')

    const mount = mountRef.current
    const width = mount.clientWidth
    const height = mount.clientHeight

    if (sceneRef.current.raf) cancelAnimationFrame(sceneRef.current.raf)
    sceneRef.current.renderer?.dispose()

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    // Cap DPR: phones report 3x, and rendering at 3x costs framerate for no visible gain here.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    mount.innerHTML = ''
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.05, 50)

    scene.add(new THREE.AmbientLight(0xffffff, 1.9))
    const key = new THREE.DirectionalLight(0xffffff, 1.5)
    key.position.set(1, 1.6, 2)
    scene.add(key)

    sceneRef.current = { ...sceneRef.current, renderer, scene, camera }

    try {
      const { vrm, availableVisemes: found } = await loadVrmAvatar(url)
      scene.add(vrm.scene)
      sceneRef.current.vrm = vrm
      setAvailableVisemes(found)

      if (found.length === 0) {
        setError('模型加载成功，但没有任何 aa/ih/ou/ee/oh 口型表情——无法驱动口型。请换一个带 viseme 的 VRM。')
        setStatus('error')
        return
      }

      frameHead(vrm, camera)
      setStatus('ready')
    } catch (e) {
      const msg = (e as Error).message
      setError(
        msg.includes('fetch') || msg.includes('404')
          ? `模型加载失败：${msg}。请先运行 npm run spike:avatar 下载模型，或用下方的文件选择器。`
          : `模型加载失败：${msg}`
      )
      setStatus('error')
      return
    }

    let frames = 0
    let lastSample = performance.now()
    const warmupUntil = performance.now() + 2000 // ignore load-time stutter in the min-FPS figure

    const animate = () => {
      sceneRef.current.raf = requestAnimationFrame(animate)
      const delta = sceneRef.current.clock.getDelta()

      let target = SILENT_VRM_VISEMES
      if (demoRef.current) {
        target = demoRef.current()
      } else if (lipsyncRef.current) {
        // Audio analysis runs on its own fixed-rate timer (see startMic), NOT here: the library
        // averages over a sample history that assumes a steady ~60Hz feed, so driving it from
        // requestAnimationFrame starves it whenever rendering slows down and the visemes degrade
        // exactly when the device is already struggling. The render loop only consumes the
        // latest result.
        target = latestVisemeRef.current
      }

      smoothedRef.current = smoothVrmVisemes(smoothedRef.current, target)
      if (sceneRef.current.vrm) {
        applyVrmVisemes(sceneRef.current.vrm, smoothedRef.current)
        // Drives spring bones, blinking and expression application.
        sceneRef.current.vrm.update(delta)
      }

      renderer.render(scene, camera)

      frames++
      const now = performance.now()
      if (now - lastSample >= 500) {
        const currentFps = Math.round((frames * 1000) / (now - lastSample))
        setFps(currentFps)
        if (now > warmupUntil) setMinFps(prev => Math.min(prev, currentFps))
        setWeights({ ...smoothedRef.current })
        setRenderStats({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls })
        frames = 0
        lastSample = now
      }
    }
    animate()
  }, [])

  const startMic = async () => {
    try {
      const lipsync = new Lipsync({ fftSize: 2048, historySize: 8 })
      await lipsync.connectMicrophone()
      lipsyncRef.current = lipsync
      demoRef.current = null

      // ~60Hz regardless of render framerate — see the render loop for why this is decoupled.
      if (audioTimerRef.current) clearInterval(audioTimerRef.current)
      audioTimerRef.current = setInterval(() => {
        const ls = lipsyncRef.current
        if (!ls) return
        ls.processAudio()
        const viseme = ls.viseme
        latestVisemeRef.current = viseme ? mapOculusToVrm({ [viseme]: 1 }) : SILENT_VRM_VISEMES
        setCurrentViseme(viseme ?? '')
      }, 16)

      setStatus('listening')
      setMinFps(999)
    } catch (e) {
      setError(
        `麦克风打不开：${(e as Error).message}。` +
        `手机通过局域网 HTTP 打开时浏览器会拒绝麦克风（需要 HTTPS 或 localhost）——` +
        `这种情况请用「演示动画」测帧率，口型判断在电脑上做。`
      )
      setStatus('error')
    }
  }

  /**
   * Drives the mouth from a synthetic viseme sequence instead of the microphone.
   * Needed because getUserMedia requires HTTPS or localhost: a phone opened over plain LAN HTTP —
   * exactly how S1 gets tested — is silently denied the mic, which would leave the phone measuring
   * framerate on a motionless face.
   */
  const startDemo = () => {
    lipsyncRef.current = null
    const started = performance.now()
    demoRef.current = () => {
      const t = (performance.now() - started) / 1000
      const inSentence = (t % 5) < 3.4
      if (!inSentence) return SILENT_VRM_VISEMES
      // Step through vowels at a syllable-like rate, with an envelope per syllable.
      const idx = Math.floor(t * 3.5) % VRM_VISEMES.length
      const env = Math.max(0, Math.sin(t * Math.PI * 3.5))
      return { ...SILENT_VRM_VISEMES, [VRM_VISEMES[idx]]: env }
    }
    setStatus('demo')
    setMinFps(999)
  }

  const stop = () => {
    demoRef.current = null
    lipsyncRef.current = null
    if (audioTimerRef.current) { clearInterval(audioTimerRef.current); audioTimerRef.current = null }
    latestVisemeRef.current = SILENT_VRM_VISEMES
    setCurrentViseme('')
    setStatus('ready')
  }

  useEffect(() => () => {
    if (sceneRef.current.raf) cancelAnimationFrame(sceneRef.current.raf)
    if (audioTimerRef.current) clearInterval(audioTimerRef.current)
    sceneRef.current.renderer?.dispose()
  }, [])

  const fpsColor = fps >= 50 ? 'text-green-600' : fps >= 30 ? 'text-amber-600' : 'text-red-600'
  const live = status === 'listening' || status === 'demo'

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <header>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 inline-block px-2 py-0.5 rounded">
            SPIKE · 实验代码，不是产品功能
          </p>
          <h1 className="text-xl font-bold text-gray-900 mt-2">数字人 Spike：VRM 形象 + 音频驱动口型</h1>
          <p className="text-sm text-gray-600 mt-1">
            <b>①</b> 手机 WebView 里 3D 帧率够不够；<b>②</b> 纯音频推断的口型在 EN/DE/ZH 三语下像不像。
            形象用 VRM 开放标准（<b>模型自托管，不依赖任何外部 CDN</b>），
            口型用 <code className="text-xs bg-gray-100 px-1 rounded">wawa-lipsync</code>。
          </p>
        </header>

        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div ref={mountRef} className="w-full h-[420px] bg-gradient-to-b from-slate-100 to-slate-200" />

          <div className="p-4 space-y-3 border-t border-gray-100">
            <div className="flex flex-wrap items-center gap-3">
              {(status === 'idle' || status === 'error') && (
                <button onClick={() => loadAvatar(SELF_HOSTED_AVATAR)} className="btn-primary">
                  ① 加载 VRM 形象
                </button>
              )}
              {status === 'loading' && <span className="text-sm text-gray-500">加载中…（模型约 10MB）</span>}
              {status === 'ready' && (
                <>
                  <button onClick={startMic} className="btn-primary">② 打开麦克风（判断 S2 用这个）</button>
                  <button onClick={startDemo} className="btn-secondary">或：演示动画（测帧率用）</button>
                </>
              )}
              {live && <button onClick={stop} className="btn-secondary">停止</button>}

              {(status === 'ready' || live) && (
                <div className="flex items-center gap-2 text-sm ml-auto">
                  <span className="text-gray-500">FPS</span>
                  <span className={`font-mono font-bold ${fpsColor}`}>{fps}</span>
                  {minFps < 999 && <span className="text-gray-400 font-mono text-xs">min {minFps}</span>}
                  {renderStats && (
                    <span className="text-gray-400 font-mono text-xs">
                      · {(renderStats.tris / 1000).toFixed(0)}k tri · {renderStats.calls} calls
                    </span>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-xl">{error}</div>
            )}

            {status === 'demo' && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                演示模式：口型是合成序列，<b>不是真实语音</b>。只能用来测帧率（S1）和确认动画本身正常；
                <b>S2「像不像」必须用麦克风、亲口念三种语言</b>。
              </p>
            )}

            {live && (
              <div className="space-y-2">
                {currentViseme && (
                  <p className="text-xs text-gray-500">
                    当前检测到的 viseme：<code className="bg-gray-100 px-1 rounded">{currentViseme}</code>
                  </p>
                )}
                <div className="grid grid-cols-5 gap-2 text-[11px]">
                  {VRM_VISEMES.map(k => (
                    <div key={k} className="bg-slate-50 rounded-lg p-1.5">
                      <div className="text-gray-500">{k}</div>
                      <div className="h-1.5 bg-gray-200 rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-primary-500" style={{ width: `${weights[k] * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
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
              低于 30 或几分钟就烫手 → 需要改原生渲染。<b>请用中低端机测。</b></li>
            <li><b>S2 口型</b>：说话时嘴的开合<b>跟得上</b>、停顿时嘴<b>闭上</b>、圆唇/展唇有区别
              → 音频驱动够用，保留低延迟对话方案。
              明显对不上或看着别扭 → 改级联管线（牺牲延迟换精度）。</li>
            <li><b>三语都要测</b>——英语、德语、中文的音素分布不同，只测一种不算数。</li>
          </ul>
          {availableVisemes.length > 0 && (
            <p className="mt-3 text-xs text-gray-500">
              模型支持的口型：
              <code className="bg-gray-100 px-1 rounded ml-1">{availableVisemes.join(', ')}</code>
              {availableVisemes.length < VRM_VISEMES.length && (
                <b className="text-amber-700"> ⚠️ 该模型缺少部分口型，效果会打折</b>
              )}
            </p>
          )}
          {deviceInfo && <p className="mt-2 text-[11px] text-gray-400 font-mono break-all">{deviceInfo}</p>}
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-gray-800">换一个 VRM 形象</p>
            <p className="text-xs text-gray-500 mt-0.5">
              默认模型来自 <code className="bg-gray-100 px-1 rounded">npm run spike:avatar</code>，
              保存在自己的 <code className="bg-gray-100 px-1 rounded">public/models/</code> 下。
              免费形象可用 <a href="https://vroid.com/en/studio" target="_blank" rel="noreferrer"
                className="text-primary-600 underline">VRoid Studio</a> 自己做（导出 .vrm）。
            </p>
          </div>
          <label className="block text-sm">
            <span className="text-gray-600">选择本地 .vrm 文件</span>
            <input
              type="file"
              accept=".vrm"
              onChange={e => {
                const file = e.target.files?.[0]
                if (!file) return
                // Object URL keeps the file entirely client-side — nothing is uploaded anywhere.
                loadAvatar(URL.createObjectURL(file))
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
