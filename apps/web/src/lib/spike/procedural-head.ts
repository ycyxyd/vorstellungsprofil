import * as THREE from 'three'

/**
 * SPIKE — a procedurally generated head with the same ARKit-named morph targets a real avatar
 * exposes (jawOpen / mouthFunnel / mouthPucker / mouthSmile / mouthClose).
 *
 * Why this exists: the spike originally loaded a Ready Player Me GLB, but that CDN is unreachable
 * from both the dev sandbox and the product owner's network, which blocked the experiment
 * entirely. Since the whole point of S2 is "does audio-driven viseme estimation look right",
 * and that question only needs a mouth that visibly responds, generating the head locally removes
 * the dependency and unblocks the test.
 *
 * IMPORTANT for interpreting S1 (performance): this mesh is far lighter than a real avatar
 * (no skinning, no PBR textures, ~2k triangles vs ~30k + 1-2MB textures). A good framerate here
 * is a LOWER BOUND, not proof that a production avatar will perform. Re-run S1 with a real GLB
 * before trusting the performance result.
 */

const SEGMENTS = 32
const HEAD_RADIUS = 0.5

// Mouth centre on the sphere surface, in local space (z is "forward", toward the camera).
const MOUTH_Y = -0.15
const MOUTH_Z = 0.42

/** How strongly a vertex belongs to the mouth region — 1 at the mouth centre, 0 far away. */
function mouthInfluence(x: number, y: number, z: number): number {
  if (z < 0.1) return 0 // back of head never moves
  const dx = x
  const dy = y - MOUTH_Y
  const dz = z - MOUTH_Z
  // Wider horizontally than vertically, matching the shape of a real mouth region.
  const dist = Math.sqrt((dx / 0.26) ** 2 + (dy / 0.14) ** 2 + (dz / 0.5) ** 2)
  return Math.max(0, 1 - dist)
}

type Deform = (x: number, y: number, z: number, w: number) => [number, number, number]

const DEFORMS: Record<string, Deform> = {
  // Jaw drops: the mouth region moves down AND recedes into the head, denting the surface behind
  // the cavity so the dark interior is revealed. Pushing the surface back (rather than poking the
  // cavity out through it) is both physically sensible and avoids the two meshes intersecting in
  // a jagged mess.
  jawOpen: (x, y, z, w) => [x, y - 0.13 * w, z - 0.17 * w],
  // Rounded "oo": pull inward horizontally, push forward.
  mouthFunnel: (x, y, z, w) => [x * (1 - 0.45 * w), y - 0.03 * w, z + 0.07 * w],
  // Tighter round "u": stronger inward pull, more protrusion.
  mouthPucker: (x, y, z, w) => [x * (1 - 0.6 * w), y - 0.01 * w, z + 0.1 * w],
  // Spread "ee": widen horizontally, corners lift.
  mouthSmile: (x, y, z, w) => [x * (1 + 0.35 * w), y + 0.05 * w * Math.min(1, Math.abs(x) * 4), z - 0.02 * w],
  // Lips press together.
  mouthClose: (x, y, z, w) => [x, y + (y > MOUTH_Y ? -0.03 : 0.03) * w, z + 0.01 * w],
}

export const PROCEDURAL_MORPH_NAMES = Object.keys(DEFORMS)

function buildHeadMesh(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(HEAD_RADIUS, SEGMENTS, SEGMENTS)
  // Slightly taller than wide, so it reads as a head rather than a ball.
  geometry.scale(0.92, 1.12, 0.92)

  const base = geometry.attributes.position as THREE.BufferAttribute
  const count = base.count

  geometry.morphAttributes.position = []
  const dictionary: Record<string, number> = {}

  PROCEDURAL_MORPH_NAMES.forEach((name, index) => {
    const deform = DEFORMS[name]
    const target = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const x = base.getX(i)
      const y = base.getY(i)
      const z = base.getZ(i)
      const w = mouthInfluence(x, y, z)
      const [nx, ny, nz] = w > 0 ? deform(x, y, z, w) : [x, y, z]
      target[i * 3] = nx
      target[i * 3 + 1] = ny
      target[i * 3 + 2] = nz
    }
    geometry.morphAttributes.position.push(new THREE.BufferAttribute(target, 3))
    dictionary[name] = index
  })

  const material = new THREE.MeshStandardMaterial({
    color: 0xe8b89a, roughness: 0.72, metalness: 0.02, flatShading: false,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.morphTargetDictionary = dictionary
  mesh.morphTargetInfluences = new Array(PROCEDURAL_MORPH_NAMES.length).fill(0)
  return mesh
}

/**
 * The dark interior behind the lips.
 *
 * It sits fully INSIDE the head (surface at mouth height is z ≈ 0.44, this front face reaches
 * ~0.40), so at rest it is completely hidden and the face reads as closed-mouthed. jawOpen dents
 * the surface backwards past it, revealing it as an opening. An earlier version poked it out
 * through the surface instead, which produced jagged intersection artifacts as soon as the head
 * deformed.
 */
function buildMouthCavity(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(0.13, 20, 16)
  geo.scale(1.45, 0.62, 0.5)
  const mat = new THREE.MeshBasicMaterial({ color: 0x2b1113 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(0, MOUTH_Y, 0.335)
  return mesh
}

function buildEye(side: -1 | 1): THREE.Group {
  const group = new THREE.Group()
  const white = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
  )
  const iris = new THREE.Mesh(
    new THREE.SphereGeometry(0.034, 16, 14),
    new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.4 })
  )
  iris.position.z = 0.052
  group.add(white, iris)
  group.position.set(side * 0.185, 0.16, 0.4)
  return group
}

/**
 * Scales the mouth cavity to match the current visemes.
 *
 * Morph targets deform the head surface, but the cavity is a separate mesh — without this it
 * stays a fixed dark ellipse, i.e. a permanently gaping mouth even in silence, which would make
 * it impossible to judge whether the lip motion tracks speech.
 */
export function applyCavityShape(
  cavity: THREE.Mesh,
  w: { jawOpen: number; mouthFunnel: number; mouthPucker: number; mouthSmile: number }
) {
  // The cavity is hidden at rest, so it only needs to grow enough to fill the dent the jaw makes.
  cavity.scale.y = 0.55 + w.jawOpen * 0.8
  // Rounded sounds narrow the opening; spread sounds widen it.
  const round = Math.max(w.mouthFunnel, w.mouthPucker)
  cavity.scale.x = 1 - round * 0.35 + w.mouthSmile * 0.25
  // Follow the jaw downward so the opening stays centred in the dent.
  cavity.position.y = MOUTH_Y - w.jawOpen * 0.06
}

/**
 * Builds the head and returns it with the meshes whose morph targets should be driven —
 * the same shape the GLB path produces, so the render loop treats both identically.
 */
export function createProceduralHead(): {
  group: THREE.Group
  morphMeshes: THREE.Mesh[]
  mouthCavity: THREE.Mesh
} {
  const group = new THREE.Group()
  const head = buildHeadMesh()
  const mouthCavity = buildMouthCavity()
  group.add(head)
  group.add(mouthCavity)
  group.add(buildEye(-1), buildEye(1))

  // Brows give the face an orientation so it does not read as an abstract blob.
  const browMat = new THREE.MeshStandardMaterial({ color: 0x3b2b20, roughness: 0.8 })
  for (const side of [-1, 1] as const) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.03), browMat)
    brow.position.set(side * 0.185, 0.26, 0.42)
    brow.rotation.z = side * 0.08
    group.add(brow)
  }

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0xdca88c, roughness: 0.7 })
  )
  nose.position.set(0, 0.02, 0.47)
  nose.rotation.x = Math.PI / 2
  group.add(nose)

  // Position so the face sits where the camera is already looking (matches the GLB path, whose
  // avatars are authored standing with the head near y=1.6).
  group.position.set(0, 1.6, 0)

  // Start closed rather than mid-yawn.
  applyCavityShape(mouthCavity, { jawOpen: 0, mouthFunnel: 0, mouthPucker: 0, mouthSmile: 0 })

  return { group, morphMeshes: [head], mouthCavity }
}
