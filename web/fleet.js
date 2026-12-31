// Draws bees whose bodies are built from their genes. One instanced mesh per body part.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HIVE, FEED, DANCE, STUNNED } from './sim.js'

const HONEY = new THREE.Color('#f0a51c'), BLOOD = new THREE.Color('#c20d2a'), INK = new THREE.Color('#1d0a0e')
const EYE_DIM = new THREE.Color('#5c1220'), EYE_HOT = new THREE.Color('#ff2d3f'), LAMP = new THREE.Color('#5ff2ff')
const c = new THREE.Color(), c2 = new THREE.Color()
const root = new THREE.Matrix4(), local = new THREE.Matrix4(), out = new THREE.Matrix4()
const pos = new THREE.Vector3(), scl = new THREE.Vector3(), quat = new THREE.Quaternion(), eul = new THREE.Euler()

const rod = (r0, r1, from, to, sides = 5) => {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), sides, 1, true)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return g.translate(...a.add(b).multiplyScalar(0.5))
}

function furGeometry() {
  const tufts = [], n = 40
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996
    const v = [Math.cos(a) * r, y, Math.sin(a) * r]
    tufts.push(rod(0.24, 0.01, v.map((k) => k * 0.6), v, 3))
  }
  return mergeGeometries(tufts)
}
function wingGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.25, 0.22, 0.85, 0.32, 1, 0.05)
  s.bezierCurveTo(1.02, -0.2, 0.5, -0.32, 0, 0)
  const h = new THREE.Shape()
  h.moveTo(0, -0.03)
  h.bezierCurveTo(0.2, -0.05, 0.6, -0.25, 0.62, -0.42)
  h.bezierCurveTo(0.5, -0.6, 0.15, -0.4, 0, -0.03)
  return mergeGeometries([new THREE.ShapeGeometry(s, 6), new THREE.ShapeGeometry(h, 6)]).rotateX(Math.PI / 2)
}
function legGeometry() {
  const all = []
  for (const s of [-1, 1]) for (const z of [0.12, 0, -0.13]) {
    const knee = [s * 0.3, -0.12, z * 1.8]
    all.push(rod(0.024, 0.02, [s * 0.1, -0.08, z], knee), rod(0.02, 0.008, knee, [s * 0.36, -0.42, z * 2.6]))
  }
  return mergeGeometries(all)
}
function antennaGeometry() {
  const all = []
  for (const s of [-1, 1]) {
    all.push(rod(0.016, 0.013, [s * 0.05, 0.05, 0.05], [s * 0.12, 0.26, 0.16]), rod(0.013, 0.01, [s * 0.12, 0.26, 0.16], [s * 0.19, 0.3, 0.42]))
    all.push(new THREE.SphereGeometry(0.026, 6, 5).translate(s * 0.19, 0.3, 0.42))
  }
  return mergeGeometries(all)
}

export class Fleet {
  constructor(scene, count, { detail = 1, shadows = true } = {}) {
    this.count = count
    this.scale = 1
    const ball = new THREE.SphereGeometry(1, 10 * detail, 8 * detail)
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o })
    const part = (geo, material, per = 1, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, material, count * per)
      m.frustumCulled = false
      m.castShadow = shadow && shadows
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      scene.add(m)
      return m
    }
    this.thorax = part(ball, mat({ color: '#3a1712' }), 1, true)
    this.fur = part(furGeometry(), mat({ color: '#f3d9a4', roughness: 1 }))
    this.belly = part(ball, mat({ roughness: 0.35 }), 1, true)
    this.bands = part(new THREE.TorusGeometry(1, 0.16, 6, 14 * detail), mat({}), 3)
    this.sting = part(new THREE.ConeGeometry(0.055, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5), mat({ color: '#2a0710', roughness: 0.25 }))
    this.head = part(ball, mat({ color: '#2a1110' }))
    this.eyes = part(ball, new THREE.MeshBasicMaterial(), 2)
    this.antennae = part(antennaGeometry(), mat({ color: '#1d0a0e' }))
    this.legs = part(legGeometry(), mat({ color: '#1d0a0e' }))
    this.wings = part(wingGeometry(), new THREE.MeshStandardMaterial({ color: '#fff3ea', transparent: true, opacity: 0.62, side: THREE.DoubleSide, roughness: 0.2, depthWrite: false }), 2)
    this.glow = part(ball, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }))
    this.parts = [this.thorax, this.fur, this.belly, this.bands, this.sting, this.head, this.eyes, this.antennae, this.legs, this.wings, this.glow]
    this.body = Array.from({ length: count }, () => null)
  }

  // Works out the fixed measurements of bee `i` from its 10 genes.
  setGenes(i, g) {
    const chest = 0.15 + 0.12 * g[1], belly = 0.13 + 0.19 * g[2], long = belly * 1.45 + 0.08
    this.body[i] = {
      chest, belly, long, wing: 0.38 + 0.85 * g[0], sting: 0.08 + 0.62 * g[3], feel: 0.45 + 1.45 * g[4],
      eye: 0.045 + 0.105 * g[5], glow: g[6], stripe: g[7], fur: chest * (1 + 0.95 * g[8]), leg: 0.45 + 1.0 * g[9],
    }
    this.eyes.setColorAt(i * 2, c.lerpColors(EYE_DIM, EYE_HOT, g[5]))
    this.eyes.setColorAt(i * 2 + 1, c)
    this.eyes.instanceColor.needsUpdate = true
    this.glow.setColorAt(i, c.lerpColors(HONEY, LAMP, 0.35 + 0.65 * g[6]))
    this.glow.instanceColor.needsUpdate = true
  }

  put(mesh, k, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    quat.setFromEuler(eul.set(rx, ry, rz))
    local.compose(pos.set(x, y, z), quat, scl.set(sx, sy, sz))
    mesh.setMatrixAt(k, out.multiplyMatrices(root, local))
  }

  place(i, x, y, z, heading, state, load, time) {
    const b = this.body[i]
    let pitch = 0, roll = 0, yaw = heading
    if (state === DANCE) {
      // The waggle: shake side to side while running along the danced direction.
      const t = time * 1.4 + i, run = Math.sin(t * 2) * 0.7
      yaw += Math.sin(time * 26 + i) * 0.35
      x += Math.sin(heading) * run
      z += Math.cos(heading) * run
      y += 0.35
    } else if (state === HIVE) y += 0.3
    else if (state === FEED) pitch = 0.75
    else if (state === STUNNED) { roll = Math.PI; y += 0.15 } else { y += Math.sin(time * 5 + i * 1.7) * 0.12; pitch = 0.08 }
    quat.setFromEuler(eul.set(pitch, yaw, roll, 'YXZ'))
    eul.order = 'XYZ'
    root.compose(pos.set(x, y, z), quat, scl.setScalar(this.scale))

    const belly = b.belly * (1 + 0.32 * load), long = b.long * (1 + 0.18 * load), tail = -b.chest * 0.75 - long * 0.9
    this.put(this.thorax, i, 0, 0, 0, b.chest, b.chest, b.chest * 1.15)
    this.put(this.fur, i, 0, 0.01, 0, b.fur, b.fur, b.fur * 1.05)
    this.put(this.belly, i, 0, -0.03, tail, belly, belly * 0.95, long)
    this.belly.setColorAt(i, c.lerpColors(HONEY, BLOOD, Math.min(1, load * 1.3)))
    c2.lerpColors(c, INK, 0.1 + 0.9 * b.stripe)
    for (let k = 0; k < 3; k++) {
      const at = [0.48, 0, -0.48][k], r = Math.sqrt(1 - at * at) * 0.93
      this.put(this.bands, i * 3 + k, 0, -0.03, tail + at * long, belly * r, belly * r * 0.95, long * (0.35 + 0.65 * b.stripe))
      this.bands.setColorAt(i * 3 + k, c2)
    }
    this.put(this.sting, i, 0, -0.03, tail - long * 0.92, 0.8 + b.sting, 0.8 + b.sting, b.sting)
    const front = b.chest * 1.05 + 0.08
    this.put(this.head, i, 0, 0.01, front, 0.12, 0.12, 0.1)
    this.put(this.eyes, i * 2, -0.075, 0.045, front + 0.04, b.eye, b.eye * 1.2, b.eye)
    this.put(this.eyes, i * 2 + 1, 0.075, 0.045, front + 0.04, b.eye, b.eye * 1.2, b.eye)
    this.put(this.antennae, i, 0, 0.03, front, 0.8 + b.feel * 0.2, b.feel, b.feel)
    this.put(this.legs, i, 0, 0, 0, b.leg)
    const still = state === HIVE || state === STUNNED
    const flap = still ? 0.12 : Math.sin(time * 55 + i * 2.1) * 0.75 + 0.25, sweep = still ? 0.95 : 0.25
    this.put(this.wings, i * 2, 0.05, b.chest * 0.75, -0.02, b.wing, 1, b.wing, 0, sweep, flap)
    this.put(this.wings, i * 2 + 1, -0.05, b.chest * 0.75, -0.02, -b.wing, 1, b.wing, 0, -sweep, -flap)
    this.put(this.glow, i, 0, -0.03, tail - long * 0.55, (belly * 0.75 + 0.05) * (0.3 + 1.25 * b.glow))
  }

  commit() {
    for (const p of this.parts) p.instanceMatrix.needsUpdate = true
    this.belly.instanceColor.needsUpdate = true
    this.bands.instanceColor.needsUpdate = true
  }
}
