import { describe, expect, it } from 'vitest'
import {
  computeRms,
  computeSpectralCentroid,
  VisemeEstimator,
} from './audio-visemes'

describe('computeRms', () => {
  it('is 0 for silence', () => {
    expect(computeRms(new Float32Array(128))).toBe(0)
  })

  it('equals the amplitude for a constant signal', () => {
    const buf = new Float32Array(128).fill(0.5)
    expect(computeRms(buf)).toBeCloseTo(0.5, 5)
  })

  it('ignores sign — a negative signal is just as loud', () => {
    const pos = new Float32Array(64).fill(0.3)
    const neg = new Float32Array(64).fill(-0.3)
    expect(computeRms(pos)).toBeCloseTo(computeRms(neg), 6)
  })
})

describe('computeSpectralCentroid', () => {
  const SAMPLE_RATE = 48000
  const FFT = 2048

  it('is 0 when there is no energy', () => {
    expect(computeSpectralCentroid(new Uint8Array(64), SAMPLE_RATE, FFT)).toBe(0)
  })

  it('reports a low centroid when energy sits in the low bins', () => {
    const data = new Uint8Array(64)
    data[2] = 255
    const centroid = computeSpectralCentroid(data, SAMPLE_RATE, FFT)
    expect(centroid).toBeCloseTo(2 * (SAMPLE_RATE / FFT), 1)
  })

  it('reports a higher centroid when energy moves to higher bins', () => {
    const low = new Uint8Array(64); low[3] = 255
    const high = new Uint8Array(64); high[40] = 255
    expect(computeSpectralCentroid(high, SAMPLE_RATE, FFT))
      .toBeGreaterThan(computeSpectralCentroid(low, SAMPLE_RATE, FFT))
  })
})

describe('VisemeEstimator', () => {
  it('keeps the mouth shut for silence', () => {
    const est = new VisemeEstimator()
    const w = est.update(0, 0)
    expect(w.jawOpen).toBe(0)
    expect(w.mouthFunnel).toBe(0)
  })

  it('does not react to room tone below the silence floor', () => {
    const est = new VisemeEstimator()
    // 0.01 sits under SILENCE_RMS (0.012) — a mouth that twitches on background noise reads
    // as broken, so this must stay closed.
    const w = est.update(0.01, 1500)
    expect(w.jawOpen).toBe(0)
  })

  it('opens the jaw once the signal is clearly speech', () => {
    const est = new VisemeEstimator()
    let w = est.update(0.2, 1500)
    for (let i = 0; i < 10; i++) w = est.update(0.2, 1500)
    expect(w.jawOpen).toBeGreaterThan(0.3)
  })

  it('rounds the lips for dark sounds and spreads them for bright ones', () => {
    const dark = new VisemeEstimator()
    const bright = new VisemeEstimator()
    let d = dark.update(0.2, 600)
    let b = bright.update(0.2, 2600)
    for (let i = 0; i < 10; i++) {
      d = dark.update(0.2, 600)
      b = bright.update(0.2, 2600)
    }
    expect(d.mouthFunnel).toBeGreaterThan(b.mouthFunnel)
    expect(b.mouthSmile).toBeGreaterThan(d.mouthSmile)
  })

  it('clamps a centroid above the mapped range instead of overshooting', () => {
    const est = new VisemeEstimator()
    let w = est.update(0.2, 99999)
    for (let i = 0; i < 10; i++) w = est.update(0.2, 99999)
    expect(w.mouthSmile).toBeLessThanOrEqual(1)
    expect(w.mouthFunnel).toBeGreaterThanOrEqual(0)
  })

  it('opens faster than it closes', () => {
    // Mouths snap open and relax shut; symmetric smoothing looks mushy.
    const opening = new VisemeEstimator()
    const afterOneLoudFrame = opening.update(0.3, 1500).jawOpen

    const closing = new VisemeEstimator()
    for (let i = 0; i < 30; i++) closing.update(0.3, 1500)
    const open = closing.update(0.3, 1500).jawOpen
    const afterOneSilentFrame = closing.update(0, 0).jawOpen
    const dropped = open - afterOneSilentFrame

    expect(afterOneLoudFrame).toBeGreaterThan(dropped)
  })

  it('never emits weights outside 0..1, whatever the input', () => {
    const est = new VisemeEstimator()
    for (const [rms, centroid, gain] of [[5, 8000, 4], [0.5, 0, 3], [1, 3000, 10]]) {
      for (let i = 0; i < 5; i++) {
        const w = est.update(rms, centroid, gain)
        for (const v of Object.values(w)) {
          expect(v).toBeGreaterThanOrEqual(0)
          expect(v).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it('reset() returns it to the closed state', () => {
    const est = new VisemeEstimator()
    for (let i = 0; i < 10; i++) est.update(0.3, 1500)
    est.reset()
    expect(est.update(0, 0).jawOpen).toBe(0)
  })
})
