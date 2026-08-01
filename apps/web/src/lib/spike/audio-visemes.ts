/**
 * SPIKE — audio-driven viseme estimation ("route B" in docs/08 §2.3).
 *
 * The question this answers: with Oculus Lipsync end-of-life and native speech-to-speech APIs
 * emitting audio WITHOUT phoneme timestamps, can we estimate mouth shapes from the audio signal
 * alone and still have it look right? If yes, we keep the low-latency conversation stack. If it
 * looks wrong, we fall back to a cascade pipeline with TTS viseme timestamps and pay for it in
 * latency and barge-in quality.
 *
 * This is deliberately NOT a neural model — the whole point is to find out whether the cheap,
 * zero-dependency, runs-anywhere approach is good enough before committing to anything heavier.
 *
 * Method: two acoustic cues drive an ARKit blendshape set.
 *   - loudness (RMS)          -> how far the jaw opens
 *   - spectral centroid (Hz)  -> mouth shape: low = rounded (o/u), high = spread (i/e)
 * Both are smoothed over time, because raw per-frame values jitter and read as a twitching mouth.
 */

export interface VisemeWeights {
  jawOpen: number
  mouthFunnel: number   // rounded, "oo"
  mouthPucker: number   // tighter round, "u"
  mouthSmile: number    // spread, "ee"
  mouthClose: number
}

export const SILENT_VISEMES: VisemeWeights = {
  jawOpen: 0, mouthFunnel: 0, mouthPucker: 0, mouthSmile: 0, mouthClose: 0,
}

// Below this RMS the signal is treated as silence. Set above typical room tone so the avatar is
// still rather than chewing on background noise — an idle mouth that twitches looks broken.
const SILENCE_RMS = 0.012

// Spectral centroid range (Hz) mapped to rounded..spread. Speech centroid mostly lands in this
// band; anything outside is clamped.
const CENTROID_MIN = 500
const CENTROID_MAX = 2800

// Attack is faster than release: mouths open quickly and close more slowly. Symmetric smoothing
// makes speech look mushy and lagging.
const ATTACK = 0.5
const RELEASE = 0.18

function lerp(from: number, to: number, t: number) {
  return from + (to - from) * t
}

function smooth(prev: number, next: number) {
  return lerp(prev, next, next > prev ? ATTACK : RELEASE)
}

export function computeRms(timeDomain: Float32Array): number {
  let sum = 0
  for (let i = 0; i < timeDomain.length; i++) sum += timeDomain[i] * timeDomain[i]
  return Math.sqrt(sum / timeDomain.length)
}

/** Spectral centroid — the "brightness" of the sound, i.e. where its energy is concentrated. */
export function computeSpectralCentroid(freqData: Uint8Array, sampleRate: number, fftSize: number): number {
  let weighted = 0
  let total = 0
  const binHz = sampleRate / fftSize
  for (let i = 0; i < freqData.length; i++) {
    const magnitude = freqData[i] / 255
    weighted += magnitude * (i * binHz)
    total += magnitude
  }
  return total > 0 ? weighted / total : 0
}

export class VisemeEstimator {
  private current: VisemeWeights = { ...SILENT_VISEMES }

  /**
   * @param rms       0..~1 loudness of the current frame
   * @param centroid  spectral centroid in Hz
   * @param gain      user-facing sensitivity multiplier (mic levels vary wildly by device)
   */
  update(rms: number, centroid: number, gain = 1): VisemeWeights {
    if (rms < SILENCE_RMS) {
      // Decay to closed rather than snapping shut.
      this.current = {
        jawOpen: smooth(this.current.jawOpen, 0),
        mouthFunnel: smooth(this.current.mouthFunnel, 0),
        mouthPucker: smooth(this.current.mouthPucker, 0),
        mouthSmile: smooth(this.current.mouthSmile, 0),
        mouthClose: smooth(this.current.mouthClose, 0.15),
      }
      return { ...this.current }
    }

    // sqrt compresses the range: loudness is perceptual, and a linear map leaves the mouth barely
    // open for normal speech and slammed open on the occasional loud syllable.
    const openness = Math.min(1, Math.sqrt(rms * 9) * gain)

    const brightness = Math.max(0, Math.min(1,
      (centroid - CENTROID_MIN) / (CENTROID_MAX - CENTROID_MIN)))

    // Dark -> rounded lips, bright -> spread lips. Scaled by openness so a quiet sound does not
    // produce an exaggerated shape.
    const rounded = (1 - brightness) * openness
    const spread = brightness * openness

    this.current = {
      jawOpen: smooth(this.current.jawOpen, openness * 0.85),
      mouthFunnel: smooth(this.current.mouthFunnel, rounded * 0.7),
      mouthPucker: smooth(this.current.mouthPucker, rounded * 0.4),
      mouthSmile: smooth(this.current.mouthSmile, spread * 0.5),
      mouthClose: smooth(this.current.mouthClose, 0),
    }
    return { ...this.current }
  }

  reset() {
    this.current = { ...SILENT_VISEMES }
  }
}
