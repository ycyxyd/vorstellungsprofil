import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import { VRM_VISEMES, type VrmVisemeWeights } from './viseme-mapping'

/**
 * Loads and drives a VRM avatar.
 *
 * VRM was chosen over Ready Player Me GLB because:
 *   - it is an open standard (glTF 2.0 based) with license metadata baked into the file
 *   - the file is downloaded once and SELF-HOSTED, so there is no third-party CDN in the runtime
 *     path — readyplayer.me proved unreachable from both the dev sandbox and the product owner's
 *     network, which is exactly the failure a production avatar must not have
 *   - it standardises the five vowel visemes (aa/ih/ou/ee/oh) as expressions, so lip sync does not
 *     depend on how a particular model happened to name its blendshapes
 */
export interface LoadedVrm {
  vrm: VRM
  /** Expression names the model actually implements — a model may omit some. */
  availableVisemes: string[]
}

export async function loadVrmAvatar(url: string): Promise<LoadedVrm> {
  const loader = new GLTFLoader()
  loader.register(parser => new VRMLoaderPlugin(parser))

  const gltf = await loader.loadAsync(url)
  const vrm = gltf.userData.vrm as VRM | undefined
  if (!vrm) {
    throw new Error('这个文件不是有效的 VRM（缺少 VRM 扩展）。请确认导出的是 .vrm 而不是普通 .glb。')
  }

  // Removes unused vertices/joints; without this, large models waste memory and draw calls, which
  // matters for the mobile framerate question this spike exists to answer.
  VRMUtils.removeUnnecessaryVertices(gltf.scene)
  VRMUtils.combineSkeletons(gltf.scene)

  // VRM 0.x models face away from the camera; 1.0 faces toward it.
  if (vrm.meta?.metaVersion === '0') {
    VRMUtils.rotateVRM0(vrm)
  }

  const manager = vrm.expressionManager
  const availableVisemes = VRM_VISEMES.filter(name => !!manager?.getExpression(name))

  return { vrm, availableVisemes }
}

/** Applies viseme weights to the model. Names the model lacks are skipped silently. */
export function applyVrmVisemes(vrm: VRM, weights: VrmVisemeWeights) {
  const manager = vrm.expressionManager
  if (!manager) return
  for (const name of VRM_VISEMES) {
    if (manager.getExpression(name)) manager.setValue(name, weights[name])
  }
}

/**
 * Frames the camera on the avatar's head.
 *
 * Hard-coding a position does not work across models — VRM avatars differ in height, and an
 * earlier version of this spike put the camera inside the mesh so only the nose was visible.
 * Reading the head bone makes it correct for any model.
 */
export function frameHead(vrm: VRM, camera: THREE.PerspectiveCamera, distance = 0.72) {
  const head = vrm.humanoid?.getNormalizedBoneNode('head')
  const target = new THREE.Vector3()
  if (head) {
    head.getWorldPosition(target)
  } else {
    new THREE.Box3().setFromObject(vrm.scene).getCenter(target)
  }
  // Look slightly below the head bone: that bone sits near the skull's centre, while the face —
  // and the mouth we are here to watch — is lower and forward.
  const lookAt = target.clone().add(new THREE.Vector3(0, -0.05, 0))
  camera.position.set(lookAt.x, lookAt.y + 0.02, lookAt.z + distance)
  camera.lookAt(lookAt)
  camera.updateProjectionMatrix()
}
