import { describe, expect, it } from 'vitest'
import {
  mapOculusToVrm,
  smoothVrmVisemes,
  SILENT_VRM_VISEMES,
  VRM_VISEMES,
} from './viseme-mapping'

describe('mapOculusToVrm', () => {
  it('maps each Oculus vowel to its VRM counterpart at full strength', () => {
    expect(mapOculusToVrm({ viseme_aa: 1 }).aa).toBe(1)
    expect(mapOculusToVrm({ viseme_E: 1 }).ee).toBe(1)
    expect(mapOculusToVrm({ viseme_I: 1 }).ih).toBe(1)
    expect(mapOculusToVrm({ viseme_O: 1 }).oh).toBe(1)
    expect(mapOculusToVrm({ viseme_U: 1 }).ou).toBe(1)
  })

  it('keeps consonants weaker than vowels rather than dropping them', () => {
    // Dropping them makes speech look like silent mouthing between vowels; treating them at full
    // strength makes the mouth gape on every consonant.
    const ff = mapOculusToVrm({ viseme_FF: 1 })
    expect(ff.ih).toBeGreaterThan(0)
    expect(ff.ih).toBeLessThan(1)
  })

  it('returns everything closed for silence', () => {
    expect(mapOculusToVrm({ viseme_sil: 1 })).toEqual(SILENT_VRM_VISEMES)
  })

  it('accumulates when several Oculus visemes share a VRM vowel', () => {
    // viseme_I and viseme_DD both land on 'ih'; taking only the max would discard the consonant.
    const both = mapOculusToVrm({ viseme_I: 0.5, viseme_DD: 0.6 })
    const onlyVowel = mapOculusToVrm({ viseme_I: 0.5 })
    expect(both.ih).toBeGreaterThan(onlyVowel.ih)
  })

  it('never exceeds 1 even when many visemes stack on one vowel', () => {
    const w = mapOculusToVrm({ viseme_I: 1, viseme_DD: 1, viseme_FF: 1, viseme_TH: 1, viseme_nn: 1 })
    expect(w.ih).toBeLessThanOrEqual(1)
  })

  it('ignores unknown viseme names instead of throwing', () => {
    expect(() => mapOculusToVrm({ viseme_bogus: 1 })).not.toThrow()
    expect(mapOculusToVrm({ viseme_bogus: 1 })).toEqual(SILENT_VRM_VISEMES)
  })

  it('clamps out-of-range and non-finite scores', () => {
    const w = mapOculusToVrm({ viseme_aa: 5, viseme_E: -3, viseme_O: NaN })
    expect(w.aa).toBe(1)
    expect(w.ee).toBe(0)
    expect(w.oh).toBe(0)
  })

  it('always returns every VRM viseme key', () => {
    const w = mapOculusToVrm({})
    for (const key of VRM_VISEMES) expect(w).toHaveProperty(key)
  })
})

describe('smoothVrmVisemes', () => {
  it('moves toward the target rather than snapping', () => {
    const out = smoothVrmVisemes(SILENT_VRM_VISEMES, { ...SILENT_VRM_VISEMES, aa: 1 })
    expect(out.aa).toBeGreaterThan(0)
    expect(out.aa).toBeLessThan(1)
  })

  it('opens faster than it closes', () => {
    const opening = smoothVrmVisemes(SILENT_VRM_VISEMES, { ...SILENT_VRM_VISEMES, aa: 1 }).aa
    const closing = 1 - smoothVrmVisemes({ ...SILENT_VRM_VISEMES, aa: 1 }, SILENT_VRM_VISEMES).aa
    expect(opening).toBeGreaterThan(closing)
  })

  it('converges on the target when held', () => {
    let w = SILENT_VRM_VISEMES
    const target = { ...SILENT_VRM_VISEMES, aa: 1 }
    for (let i = 0; i < 40; i++) w = smoothVrmVisemes(w, target)
    expect(w.aa).toBeCloseTo(1, 2)
  })

  it('settles back to closed after speech stops', () => {
    let w = { ...SILENT_VRM_VISEMES, aa: 1, ee: 0.6 }
    for (let i = 0; i < 60; i++) w = smoothVrmVisemes(w, SILENT_VRM_VISEMES)
    expect(w.aa).toBeCloseTo(0, 2)
    expect(w.ee).toBeCloseTo(0, 2)
  })
})
