// The scenery: ground, roads, houses, trees, the hives and the moving market crowds.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HOUSE, HIVES } from './sim.js'

export const PITCH = 54, DECK_Y = 7
// Matches src/town.blood: a 7 by 7 grid of blocks, with a hive in each of four parks.
const BLOCKS = 49, PARKS = [8, 12, 36, 40], EDGE = PITCH * 3.5
const ROADS = Array.from({ length: 8 }, (_, i) => (i - 3.5) * PITCH)
export const placeAt = (i) => [((i % 7) - 3) * PITCH, (Math.floor(i / 7) - 3) * PITCH]
const JAR_ML = 2500, MAX_JARS = 84

let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

// Collects coloured shapes, then merges them into one mesh.
class Kit {
  constructor() { this.list = [] }
  add(geo, color, x = 0, y = 0, z = 0, ry = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    if (ry) g.rotateY(ry)
    g.translate(x, y, z)
    const col = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.toArray(a, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    this.list.push(g)
  }
  box(color, w, h, d, x, y, z, ry) { this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry) }
  mesh(opts = {}) {
    const m = new THREE.Mesh(mergeGeometries(this.list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...opts }))
    m.castShadow = m.receiveShadow = true
    return m
  }
}

function gable(w, h, d) {
  const s = new THREE.Shape([new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)])
  return new THREE.ExtrudeGeometry(s, { depth: d * 2, bevelEnabled: false }).translate(0, 0, -d)
}

const WALLS = ['#f7ead2', '#f2c9a8', '#cfe0dc', '#f4dd9b', '#e9b9ae', '#dfe6c8']
const ROOFS = ['#8c3b3b', '#4f5d75', '#a65a35', '#5d4a66', '#3f6b66']

function house(kit, x, z, hw, hd, h, style) {
  const wall = WALLS[Math.floor(style * 97) % WALLS.length], roof = ROOFS[Math.floor(style * 53) % ROOFS.length]
  // Doors face the yard.
  const cx = Math.round(x / PITCH) * PITCH, face = Math.sign(cx - x) || 1
  kit.box(wall, hw * 2, h, hd * 2, x, h / 2, z)
  kit.add(gable(hw + 0.7, 3.2, hd + 0.6), roof, x, h, z)
  kit.box('#6d4a3c', 1.1, 2.6, 1.1, x + hw * 0.5, h + 2.4, z + hd * 0.4)
  kit.box('#7a2f2f', 0.2, 2.5, 1.4, x + face * hw, 1.25, z)
  kit.box('#e7ded0', 1.2, 0.3, 2.2, x + face * (hw + 0.6), 0.15, z)
  for (const sx of [-1, 1]) for (const oz of [-0.55, 0.55]) for (let y = 2; y < h - 0.8; y += 2.9) {
    kit.box('#fffaf0', 0.14, 1.6, 1.5, x + sx * hw, y + 0.3, z + oz * hd)
    kit.box('#ffd98a', 0.2, 1.3, 1.2, x + sx * hw, y + 0.3, z + oz * hd)
  }
  for (const sz of [-1, 1]) for (const ox of [-0.5, 0.5]) for (let y = 2; y < h - 0.8; y += 2.9) {
    kit.box('#fffaf0', 1.5, 1.6, 0.14, x + ox * hw, y + 0.3, z + sz * hd)
    kit.box('#ffd98a', 1.2, 1.3, 0.2, x + ox * hw, y + 0.3, z + sz * hd)
  }
}

function tree(kit, x, z, s) {
  const tone = ['#5d8a4a', '#6f9a4c', '#4b7a4f', '#8aa14a'][Math.floor(rand() * 4)]
  kit.add(new THREE.CylinderGeometry(0.22 * s, 0.35 * s, 2.4 * s, 6), '#6b4a3a', x, 1.2 * s, z)
  kit.add(new THREE.IcosahedronGeometry(1.7 * s, 1), tone, x, 3.3 * s, z)
  kit.add(new THREE.IcosahedronGeometry(1.15 * s, 1), tone, x + 0.8 * s, 4.3 * s, z + 0.4 * s)
}

function market(i) {
  const k = new Kit(), x = 0, z = 0, hues = ['#d8433f', '#2f8f8b', '#e2912c', '#7c5aa6']
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2 + Math.PI / 4, sx = x + Math.cos(a) * 8.2, sz = z + Math.sin(a) * 8.2
    k.box('#8a6246', 3.2, 1, 1.4, sx, 0.5, sz, -a + Math.PI / 2)
    k.add(new THREE.ConeGeometry(2.6, 1.3, 8), hues[(q + i) % 4], sx, 3.5, sz)
    k.add(new THREE.CylinderGeometry(2.6, 2.6, 0.35, 8), '#fff4e2', sx, 2.75, sz)
    k.add(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 5), '#fff4e2', sx, 1.4, sz)
    for (let j = 0; j < 5; j++) k.add(new THREE.IcosahedronGeometry(0.2, 0), hues[(j + q) % 4], sx + (rand() - 0.5) * 1.6, 1.15, sz + (rand() - 0.5) * 1.6)
    // Bunting between the stalls.
    const b = a + Math.PI / 2, ex = x + Math.cos(b) * 8.2, ez = z + Math.sin(b) * 8.2
    for (let j = 1; j < 9; j++) {
      const t = j / 9
      k.add(new THREE.ConeGeometry(0.28, 0.6, 3).rotateX(Math.PI), hues[j % 4], sx + (ex - sx) * t, 4.2 - Math.sin(t * Math.PI) * 1.1, sz + (ez - sz) * t)
    }
  }
  return k.mesh()
}

export class Town {
  constructor(scene, houses) {
    scene.background = new THREE.Color('#f6cfa8')
    scene.fog = new THREE.Fog('#f6cfa8', 220, 900)
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 p; void main(){ float h = clamp(normalize(p).y, 0., 1.);
        vec3 c = mix(vec3(.965,.81,.66), vec3(.93,.58,.5), smoothstep(0.,.22,h)); c = mix(c, vec3(.36,.45,.62), smoothstep(.15,.75,h));
        gl_FragColor = vec4(c, 1.); }`,
    }))
    scene.add(sky)
    scene.add(new THREE.HemisphereLight('#ffe9d6', '#7d8a55', 1.5))
    const sun = new THREE.DirectionalLight('#ffd3a0', 2.9)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -125, right: 125, top: 110, bottom: -110, near: 10, far: 380 })
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.25
    scene.add(sun, sun.target)
    this.sun = sun
    this.follow({ x: 0, z: 0 })

    const flat = (color, w, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 1 }))
      m.position.set(x, y, z)
      m.receiveShadow = true
      scene.add(m)
    }
    flat('#93ab5c', 2400, 2400, 0, 0, 0)
    const all = EDGE * 2 + 10
    for (const r of ROADS) { flat('#e3d3b8', all, 10, 0, 0.03, r); flat('#e3d3b8', 10, all, r, 0.035, 0) }
    for (const r of ROADS) { flat('#8d8288', all - 3, 6.4, 0, 0.06, r); flat('#8d8288', 6.4, all - 3, r, 0.065, 0) }

    const k = new Kit()
    for (let i = 0; i < houses.length; i += HOUSE) house(k, ...houses.subarray(i, i + HOUSE))
    for (let i = 0; i < BLOCKS; i++) {
      const [x, z] = placeAt(i)
      if (PARKS.includes(i)) {
        for (const [a, b] of [[17, 17], [-17, 17], [17, -17], [-19, -15], [20, 2]]) tree(k, x + a, z + b, 1)
        continue
      }
      k.add(new THREE.CylinderGeometry(7.6, 7.6, 0.16, 28), '#dcc6a2', x, 0.06, z)
      for (const s of [-1, 1]) { tree(k, x + s * 21, z + s * 3, 0.8 + rand() * 0.4); tree(k, x - s * 3, z + s * 21, 0.8 + rand() * 0.4) }
    }
    for (let i = 0; i < 300; i++) {
      const x = (rand() - 0.5) * 680, z = (rand() - 0.5) * 680
      if (Math.max(Math.abs(x), Math.abs(z)) > EDGE + 18) tree(k, x, z, 1.4 + rand() * 1.8)
    }
    for (const r of ROADS) for (const s of ROADS) {
      k.add(new THREE.CylinderGeometry(0.1, 0.16, 5, 6), '#3c3440', r + 5.6, 2.5, s + 5.6)
      k.add(new THREE.SphereGeometry(0.42, 8, 6), '#ffe6a8', r + 5.6, 5.2, s + 5.6)
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + 0.2
      k.add(new THREE.SphereGeometry(1, 12, 6).scale(130 + rand() * 70, 30 + rand() * 35, 100), ['#7f9a62', '#8a9f6a', '#71906a'][i % 3], Math.cos(a) * 640, -4, Math.sin(a) * 640)
    }
    scene.add(k.mesh())
    this.markets = Array.from({ length: 11 }, (_, i) => { const m = market(i); scene.add(m); return m })
    this.hives = HIVES.map(({ color }, h) => {
      const g = new THREE.Group(), [x, z] = placeAt(PARKS[h])
      g.position.set(x, 0, z)
      scene.add(g)
      return this.hive(g, color)
    })
  }

  // Shadows cover the part of town the camera is looking at.
  follow(at) {
    const x = Math.round(at.x / 4) * 4, z = Math.round(at.z / 4) * 4
    this.sun.target.position.set(x, 0, z)
    this.sun.position.set(x - 120, 113, z + 80)
  }

  hive(scene, color) {
    const k = new Kit(), bark = '#5a3b31'
    // The old oak: trunk to one side, one branch reaching over the deck.
    k.add(new THREE.CylinderGeometry(1.1, 2.1, 15, 9), bark, -10, 7.5, 0)
    k.add(new THREE.CylinderGeometry(0.45, 0.85, 12, 7).rotateZ(-1.35), bark, -4.6, 15.4, 0)
    for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.2, 0.7, 5, 5).rotateZ(1.2).rotateY(i * 1.05), bark, -10, 0.5, 0)
    const crown = [[-10, 20, 0, 6], [-14, 17.5, 4, 4.4], [-13.5, 18, -5, 4.6], [-6, 21, 4, 4.4], [-5, 20.5, -4.5, 4.2], [0, 19.6, 0.5, 3.6]]
    crown.forEach(([x, y, z, r], i) => k.add(new THREE.IcosahedronGeometry(r, 2), ['#5f7f3d', '#6d8d42', '#54753c'][i % 3], x, y, z))
    // The hive itself: a straw skep hanging from the branch.
    k.add(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 5), '#3c2a24', 0, 15.6, 0)
    ;[1.0, 1.6, 2.0, 2.2, 2.15, 1.8].forEach((r, i) => k.add(new THREE.TorusGeometry(r * 0.72, r * 0.42, 8, 20).rotateX(Math.PI / 2), i % 2 ? color : '#e0a033', 0, 14.8 - i * 0.82, 0))
    k.add(new THREE.SphereGeometry(0.62, 12, 8), '#2a0a10', 0, 11.6, 2.35)
    // The deck: a slab of comb where bees wait and dance.
    k.add(new THREE.CylinderGeometry(7.6, 7.1, 0.5, 6), '#d89a2b', 0, DECK_Y - 0.3, 0)
    k.add(new THREE.CylinderGeometry(2.5, 2.5, 0.1, 32), color, 0, DECK_Y, 0)
    // A flag in the hive's colour, tall enough to find from across town.
    k.add(new THREE.CylinderGeometry(0.16, 0.16, 9, 6), '#fff4e2', -10, 29, 0)
    k.box(color, 6.5, 3.6, 0.15, -6.7, 31.4, 0)
    for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.28, 0.4, DECK_Y - 0.4, 6), '#7a5138', Math.cos(i * 1.047) * 5.6, DECK_Y / 2 - 0.2, Math.sin(i * 1.047) * 5.6)
    scene.add(k.mesh())

    // The big honey jar at the foot of the tree, and the row of full ones.
    const glass = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false })
    const honey = new THREE.MeshStandardMaterial({ color: '#a30f1f', roughness: 0.15, emissive: '#5a0610' })
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 1, 24).translate(0, 0.5, 0), honey)
    fill.position.set(-3, 0.1, 11.5)
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 4.6, 24), glass)
    jar.position.set(-3, 2.3, 11.5)
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.4, 24), new THREE.MeshStandardMaterial({ color: '#e9c98a' }))
    lid.position.set(-3, 4.8, 11.5)
    lid.castShadow = true
    const jars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 10), honey, MAX_JARS)
    const lids = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 0.18, 10), lid.material, MAX_JARS)
    const m = new THREE.Matrix4()
    for (let i = 0; i < MAX_JARS; i++) {
      const x = 0.6 + (i % 14) * 1.05, z = 14.5 - Math.floor(i / 14) * 1.05
      jars.setMatrixAt(i, m.makeTranslation(x, 0.5, z))
      lids.setMatrixAt(i, m.makeTranslation(x, 1.08, z))
    }
    jars.castShadow = true
    jars.frustumCulled = lids.frustumCulled = false
    scene.add(fill, jar, lid, jars, lids)
    return { fill, jars, lids }
  }

  update({ hives, crowds }) {
    this.hives.forEach(({ fill, jars, lids }, h) => {
      const { honey } = hives[h]
      fill.scale.y = 0.05 + ((honey % JAR_ML) / JAR_ML) * 4.3
      jars.count = lids.count = Math.min(MAX_JARS, Math.floor(honey / JAR_ML))
    })
    this.markets.forEach((m, i) => { const [x, z] = placeAt(crowds[i]); m.position.set(x, 0, z) })
  }
}

const SKIN = ['#f3c9a5', '#d99e73', '#a86f4a', '#7a4a32', '#f0b98d'], PALE = new THREE.Color('#e9edf0')
const SHIRT = ['#3f7cac', '#e8c547', '#5b8c5a', '#d97b66', '#8d6a9f', '#f4f1e8', '#40798c', '#c98bb0']
const HAIR = ['#2b1d18', '#6b3f22', '#b98a3e', '#8f8f8f', '#9c3b20'], PANTS = ['#33415c', '#5c4033', '#4a4e4d', '#6a4c5d']

export class People {
  constructor(scene, count) {
    const part = (g, per = 1) => {
      const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9 }), count * per)
      m.castShadow = true
      m.frustumCulled = false
      scene.add(m)
      return m
    }
    this.count = count
    this.torso = part(new THREE.CapsuleGeometry(0.27, 0.45, 3, 8))
    this.head = part(new THREE.SphereGeometry(0.24, 10, 8))
    this.hair = part(new THREE.SphereGeometry(0.265, 10, 6, 0, 6.3, 0, 1.75).rotateX(-0.35))
    this.legs = part(new THREE.CapsuleGeometry(0.1, 0.6, 2, 6).translate(0, -0.38, 0), 2)
    this.arms = part(new THREE.CapsuleGeometry(0.075, 0.48, 2, 6).translate(0, -0.3, 0), 2)
    const c = new THREE.Color()
    this.skin = []
    for (let i = 0; i < count; i++) {
      this.skin.push(new THREE.Color(SKIN[(i * 7) % 5]))
      this.torso.setColorAt(i, c.set(SHIRT[(i * 5) % 8]))
      this.hair.setColorAt(i, c.set(HAIR[(i * 3) % 5]))
      for (const k of [0, 1]) this.legs.setColorAt(i * 2 + k, c.set(PANTS[i % 4]))
    }
    this.root = new THREE.Object3D()
    this.bit = new THREE.Object3D()
    this.root.add(this.bit)
    this.c = c
  }
  put(mesh, k, x, y, rx = 0, rz = 0) {
    this.bit.position.set(x, y, 0)
    this.bit.rotation.set(rx, 0, rz)
    this.bit.updateMatrix()
    mesh.setMatrixAt(k, new THREE.Matrix4().multiplyMatrices(this.root.matrix, this.bit.matrix))
  }
  place(i, x, z, heading, walking, faint, blood, swat, time) {
    const r = this.root
    r.position.set(x, faint ? 0.3 : 0, z)
    r.rotation.set(faint ? -Math.PI / 2 : 0, heading, 0, 'YXZ')
    r.scale.setScalar(1.12)
    r.updateMatrix()
    const s = walking && !faint ? Math.sin(time * 8 + i) * 0.6 : 0
    this.put(this.torso, i, 0, 1.1)
    this.put(this.head, i, 0, 1.68)
    this.put(this.hair, i, 0, 1.71)
    this.put(this.legs, i * 2, 0.13, 0.82, s)
    this.put(this.legs, i * 2 + 1, -0.13, 0.82, -s)
    const wave = swat > 0 ? -2.4 + Math.sin(time * 30) * 0.7 : -s
    this.put(this.arms, i * 2, 0.33, 1.4, wave, 0.15)
    this.put(this.arms, i * 2 + 1, -0.33, 1.4, s, -0.15)
    // The more blood they lose, the paler they get.
    this.c.lerpColors(PALE, this.skin[i], Math.min(1, blood * 1.15))
    this.head.setColorAt(i, this.c)
    this.arms.setColorAt(i * 2, this.c)
    this.arms.setColorAt(i * 2 + 1, this.c)
  }
  commit() {
    for (const m of [this.torso, this.head, this.hair, this.legs, this.arms]) m.instanceMatrix.needsUpdate = true
    this.head.instanceColor.needsUpdate = this.arms.instanceColor.needsUpdate = true
  }
}
