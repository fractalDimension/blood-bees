// Draws bees whose bodies are built from their genes. One instanced mesh per body part.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HIVE, FEED, DANCE, STUNNED, HIVES } from './sim.js'

const HONEY = new THREE.Color('#f0a51c'), BLOOD = new THREE.Color('#c20d2a'), INK = new THREE.Color('#1d0a0e')
const EYE_DIM = new THREE.Color('#5c1220'), EYE_HOT = new THREE.Color('#ff2d3f'), LAMP = new THREE.Color('#5ff2ff')
const TEAM = HIVES.map((h) => new THREE.Color(h.color).multiplyScalar(0.8))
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
    const bead = new THREE.SphereGeometry(1, 7 * detail, 5 * detail)
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o })
    const part = (geo, material, per = 1, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, material, count * per)
      m.frustumCulled = false
      m.castShadow = shadow && shadows
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      scene.add(m)
      return m
    }
    this.thorax = part(ball, mat({}), 1, true)
    this.fur = part(furGeometry(), mat({ color: '#f3d9a4', roughness: 1 }))
    this.belly = part(ball, mat({ roughness: 0.35 }), 1, true)
    this.bands = part(new THREE.TorusGeometry(1, 0.16, 4, 11 * detail), mat({}), 3)
    this.sting = part(new THREE.ConeGeometry(0.055, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5), mat({ color: '#2a0710', roughness: 0.25 }))
    this.head = part(bead, mat({ color: '#2a1110' }))
    this.eyes = part(bead, new THREE.MeshBasicMaterial(), 2)
    this.antennae = part(antennaGeometry(), mat({ color: '#1d0a0e' }))
    this.legs = part(legGeometry(), mat({ color: '#1d0a0e' }))
    this.wings = part(wingGeometry(), new THREE.MeshStandardMaterial({ color: '#fff3ea', transparent: true, opacity: 0.62, side: THREE.DoubleSide, roughness: 0.2, depthWrite: false }), 2)
    this.glow = part(bead, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }))
    this.parts = [this.thorax, this.fur, this.belly, this.bands, this.sting, this.head, this.eyes, this.antennae, this.legs, this.wings, this.glow]
    for (const p of [this.thorax, this.belly, this.bands, this.eyes, this.glow]) p.setColorAt(0, c)
    this.body = Array.from({ length: count }, () => null)
  }

  // Works out the fixed measurements of bee `i` from its 10 genes.
  setGenes(i, g, hive) {
    const chest = 0.15 + 0.12 * g[1], belly = 0.13 + 0.19 * g[2], long = belly * 1.45 + 0.08
    this.body[i] = {
      chest, belly, long, wing: 0.38 + 0.85 * g[0], sting: 0.08 + 0.62 * g[3], feel: 0.45 + 1.45 * g[4],
      eye: 0.045 + 0.105 * g[5], glow: g[6], stripe: g[7], fur: chest * (1 + 0.95 * g[8]), leg: 0.45 + 1.0 * g[9],
      eyeColor: EYE_DIM.clone().lerp(EYE_HOT, g[5]), lamp: HONEY.clone().lerp(LAMP, 0.35 + 0.65 * g[6]), team: TEAM[hive],
    }
  }

  // Each frame starts empty, and only the bees in view are added.
  begin() { for (const p of this.parts) p.count = 0 }

  put(mesh, color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    quat.setFromEuler(eul.set(rx, ry, rz))
    local.compose(pos.set(x, y, z), quat, scl.set(sx, sy, sz))
    const k = mesh.count++
    mesh.setMatrixAt(k, out.multiplyMatrices(root, local))
    if (color) mesh.setColorAt(k, color)
  }

  // `far` leaves out the parts too small to see from a distance.
  place(i, x, y, z, heading, state, load, time, far = false) {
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
    this.put(this.thorax, b.team, 0, 0, 0, b.chest, b.chest, b.chest * 1.15)
    this.put(this.belly, c.lerpColors(HONEY, BLOOD, Math.min(1, load * 1.3)), 0, -0.03, tail, belly, belly * 0.95, long)
    const still = state === HIVE || state === STUNNED
    const flap = still ? 0.12 : Math.sin(time * 55 + i * 2.1) * 0.75 + 0.25, sweep = still ? 0.95 : 0.25
    this.put(this.wings, null, 0.05, b.chest * 0.75, -0.02, b.wing, 1, b.wing, 0, sweep, flap)
    this.put(this.wings, null, -0.05, b.chest * 0.75, -0.02, -b.wing, 1, b.wing, 0, -sweep, -flap)
    if (far) return
    this.put(this.fur, null, 0, 0.01, 0, b.fur, b.fur, b.fur * 1.05)
    c2.lerpColors(c, INK, 0.1 + 0.9 * b.stripe)
    for (let k = 0; k < 3; k++) {
      const at = [0.48, 0, -0.48][k], r = Math.sqrt(1 - at * at) * 0.93
      this.put(this.bands, c2, 0, -0.03, tail + at * long, belly * r, belly * r * 0.95, long * (0.35 + 0.65 * b.stripe))
    }
    this.put(this.sting, null, 0, -0.03, tail - long * 0.92, 0.8 + b.sting, 0.8 + b.sting, b.sting)
    const front = b.chest * 1.05 + 0.08
    this.put(this.head, null, 0, 0.01, front, 0.12, 0.12, 0.1)
    this.put(this.eyes, b.eyeColor, -0.075, 0.045, front + 0.04, b.eye, b.eye * 1.2, b.eye)
    this.put(this.eyes, b.eyeColor, 0.075, 0.045, front + 0.04, b.eye, b.eye * 1.2, b.eye)
    this.put(this.antennae, null, 0, 0.03, front, 0.8 + b.feel * 0.2, b.feel, b.feel)
    this.put(this.legs, null, 0, 0, 0, b.leg)
    this.put(this.glow, b.lamp, 0, -0.03, tail - long * 0.55, (belly * 0.75 + 0.05) * (0.3 + 1.25 * b.glow))
  }

  commit() {
    for (const p of this.parts) {
      p.instanceMatrix.needsUpdate = true
      if (p.instanceColor) p.instanceColor.needsUpdate = true
    }
  }
}
