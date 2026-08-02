#!/usr/bin/env node
/**
 * Downloads a sample VRM avatar for the digital-human spike into apps/web/public/models/.
 *
 * Why a script rather than committing the file: it is ~10MB of binary that would bloat the repo,
 * and the point of the spike is precisely that the model is SELF-HOSTED (served from our own
 * origin) rather than fetched from a third-party CDN at runtime — models.readyplayer.me turned
 * out to be unreachable from both the dev sandbox and the product owner's network, which is
 * exactly the failure mode production must not have.
 *
 * Source is pixiv's official three-vrm example model on GitHub (raw.githubusercontent.com), which
 * is reachable where readyplayer.me is not.
 *
 * Usage: npm run spike:avatar
 */

import { createWriteStream } from 'node:fs'
import { mkdir, stat, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'apps', 'web', 'public', 'models')
const OUT_FILE = join(OUT_DIR, 'spike-avatar.vrm')

const SOURCE =
  'https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm'

const MIN_PLAUSIBLE_BYTES = 100_000 // anything smaller is an error page, not a model

async function main() {
  try {
    const existing = await stat(OUT_FILE)
    if (existing.size > MIN_PLAUSIBLE_BYTES) {
      console.log(`✓ Already present: ${OUT_FILE} (${(existing.size / 1e6).toFixed(1)} MB)`)
      console.log('  Delete it and re-run to re-download.')
      return
    }
  } catch {
    // not present — fall through and download
  }

  await mkdir(OUT_DIR, { recursive: true })
  console.log(`Downloading sample VRM…\n  from ${SOURCE}`)

  const res = await fetch(SOURCE, { redirect: 'follow' })
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`)
  if (!res.body) throw new Error('Response had no body')

  await pipeline(Readable.fromWeb(res.body), createWriteStream(OUT_FILE))

  const written = await stat(OUT_FILE)
  if (written.size < MIN_PLAUSIBLE_BYTES) {
    // A captive portal or error page would leave a small file that fails confusingly later.
    await unlink(OUT_FILE)
    throw new Error(`Downloaded only ${written.size} bytes — that is not a VRM. Check your network.`)
  }

  console.log(`✓ Saved ${OUT_FILE} (${(written.size / 1e6).toFixed(1)} MB)`)
  console.log('  Now open http://localhost:3000/spike/avatar')
}

main().catch(err => {
  console.error(`\n✗ Download failed: ${err.message}\n`)
  console.error('If GitHub is unreachable from your network, obtain a .vrm another way')
  console.error('(VRoid Studio exports one for free) and save it to:')
  console.error(`  ${OUT_FILE}`)
  console.error('The spike page also accepts a local file directly via its file picker.\n')
  process.exit(1)
})
