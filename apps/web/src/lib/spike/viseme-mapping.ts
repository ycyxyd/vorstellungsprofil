/**
 * Maps the Oculus 15-viseme set (what wawa-lipsync detects from audio) onto the five vowel
 * expressions the VRM standard defines (aa / ih / ou / ee / oh).
 *
 * The two vocabularies do not line up:
 *   - Oculus has a viseme per consonant group (PP, FF, TH, DD, kk, CH, SS, nn, RR)
 *   - VRM has only vowels, because VRM lip sync was specified around Japanese kana
 *
 * Dropping consonants entirely makes speech look like silent-film mouthing between vowels, so
 * each consonant is mapped to the vowel shape whose mouth position it most resembles, at reduced
 * strength (consonants are shorter and less open than vowels).
 *
 * This matters for a trilingual product: German and English are consonant-heavy compared with
 * Japanese, so how consonants are handled decides whether the mouth reads as speaking or as
 * randomly flapping.
 */

export const VRM_VISEMES = ['aa', 'ih', 'ou', 'ee', 'oh'] as const
export type VrmViseme = (typeof VRM_VISEMES)[number]

export type VrmVisemeWeights = Record<VrmViseme, number>

export const SILENT_VRM_VISEMES: VrmVisemeWeights = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 }

/**
 * Per Oculus viseme: which VRM vowel it maps to, and how strongly.
 * Vowels map 1:1 at full strength; consonants borrow a vowel shape at partial strength.
 */
const OCULUS_TO_VRM: Record<string, { viseme: VrmViseme; strength: number }> = {
  // --- vowels: direct ---
  viseme_aa: { viseme: 'aa', strength: 1 },     // "father" — open
  viseme_E: { viseme: 'ee', strength: 1 },      // "bed" — spread
  viseme_I: { viseme: 'ih', strength: 1 },      // "bit" — narrow spread
  viseme_O: { viseme: 'oh', strength: 1 },      // "boat" — rounded
  viseme_U: { viseme: 'ou', strength: 1 },      // "boot" — tight round

  // --- consonants: nearest vowel shape, damped ---
  viseme_PP: { viseme: 'ou', strength: 0.15 },  // lips together (p/b/m) — closest to closed round
  viseme_FF: { viseme: 'ih', strength: 0.3 },   // lip-to-teeth (f/v) — slight spread
  viseme_TH: { viseme: 'ih', strength: 0.35 },  // tongue-to-teeth
  viseme_DD: { viseme: 'ih', strength: 0.35 },  // t/d/n — small opening
  viseme_kk: { viseme: 'aa', strength: 0.3 },   // k/g — back of mouth, jaw slightly open
  viseme_CH: { viseme: 'ou', strength: 0.45 },  // ch/j/sh — protruded
  viseme_SS: { viseme: 'ee', strength: 0.3 },   // s/z — teeth close, spread
  viseme_nn: { viseme: 'ih', strength: 0.25 },  // n/l
  viseme_RR: { viseme: 'oh', strength: 0.4 },   // r — slight rounding

  // silence closes everything
  viseme_sil: { viseme: 'aa', strength: 0 },
}

/**
 * Converts Oculus viseme scores into VRM expression weights.
 * Several Oculus visemes can map onto the same VRM vowel, so contributions are accumulated and
 * then clamped — taking only the max would drop the consonant contribution entirely.
 */
export function mapOculusToVrm(scores: Record<string, number>): VrmVisemeWeights {
  const out: VrmVisemeWeights = { ...SILENT_VRM_VISEMES }

  for (const [oculusName, rawScore] of Object.entries(scores)) {
    const mapping = OCULUS_TO_VRM[oculusName]
    if (!mapping || mapping.strength === 0) continue
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(1, rawScore)) : 0
    out[mapping.viseme] += score * mapping.strength
  }

  for (const key of VRM_VISEMES) out[key] = Math.min(1, out[key])
  return out
}

/**
 * Frame-to-frame smoothing. Raw per-frame viseme scores jitter badly; without this the mouth
 * flickers between shapes and reads as broken rather than as speech.
 * Opening is faster than closing, matching how mouths actually move.
 */
export function smoothVrmVisemes(
  previous: VrmVisemeWeights,
  next: VrmVisemeWeights,
  attack = 0.55,
  release = 0.25
): VrmVisemeWeights {
  const out: VrmVisemeWeights = { ...SILENT_VRM_VISEMES }
  for (const key of VRM_VISEMES) {
    const from = previous[key]
    const to = next[key]
    out[key] = from + (to - from) * (to > from ? attack : release)
  }
  return out
}
