import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Sim, STATES, BEE, SCORE, PERSON, DT, DANCE, HIVES } from './sim.js'
import { Fleet } from './fleet.js'
import { Town, People, DECK_Y } from './town.js'
import { HiveCard, Graph, TopBee } from './panels.js'

const BEES = 600, PEOPLE = 180, SPEEDS = [1, 2, 4, 8, 16, 32, 64]
const $ = (id) => document.getElementById(id)

function start() {
  const canvas = $('view')
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.setPixelRatio(Math.min(devicePixelRatio, 2))
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFSoftShadowMap
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.05
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2400)
  const orbit = new OrbitControls(camera, canvas)
  Object.assign(orbit, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.52, minDistance: 1.6, maxDistance: 480, zoomToCursor: false })

  let sim, now, before, finished = 0, live, scores = new Float32Array(BEES * SCORE), geneData
  // The town keeps its first layout; a new hive only brings new bees and new crowds.
  const townSeed = 7
  const newSim = (seed) => {
    sim = new Sim(seed, BEES, PEOPLE)
    now = sim.readBees(); before = now.slice(); finished = 0; live = sim.now()
  }
  newSim(townSeed)
  const town = new Town(scene, sim.houses()), people = new People(scene, PEOPLE), fleet = new Fleet(scene, BEES)
  fleet.scale = 1.05
  const crowd = new Float32Array(PEOPLE * PERSON)
  const graph = new Graph(), card = new HiveCard(graph, (h) => look(hiveView(h))), top = new TopBee(sim)

  // Shows where each dance points: a pink spike from the dancer.
  const MAX_ARROWS = 80
  const arrows = new THREE.InstancedMesh(new THREE.ConeGeometry(0.13, 3.4, 5).rotateX(Math.PI / 2).translate(0, 0, 2.4), new THREE.MeshBasicMaterial({ color: '#ff2f6d', transparent: true, opacity: 0.75, depthWrite: false }), MAX_ARROWS)
  arrows.frustumCulled = false
  scene.add(arrows)
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.34).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: '#ffe14d' }))
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 40, 6, 1, true).translate(0, 21, 0), new THREE.MeshBasicMaterial({ color: '#ffe14d', transparent: true, opacity: 0.45, depthWrite: false, fog: false }))
  crown.add(beam)
  scene.add(crown)

  // Which hive each bee belongs to, and each hive's average genes.
  const home = new Uint8Array(BEES)
  let means = []
  function hatch() {
    geneData = sim.genes()
    let i = 0
    means = live.hives.map(({ size }, h) => {
      const mean = Array(10).fill(0)
      for (const end = i + size; i < end; i++) {
        const g = geneData.subarray(i * 10, i * 10 + 10)
        home[i] = h
        fleet.setGenes(i, g, h)
        g.forEach((v, k) => { mean[k] += v / size })
      }
      return mean
    })
    town.update(live)
  }

  let newsEnds = 0
  function tell(words) {
    $('news').textContent = words
    $('news').hidden = false
    newsEnds = performance.now() + 7000
  }

  // Camera
  let follow = null, glide = null
  const townView = [[70, 118, 262], [0, 0, 28]]
  const hiveView = (h) => { const { x, z } = live.hives[h]; return [[x + 9, 16, z + 25], [x - 1, 8, z]] }
  function look([p, t]) {
    setFollow(null)
    // Narrow screens stand further back to fit the same scene.
    const k = Math.max(1, 1.25 / camera.aspect), to = new THREE.Vector3(...t)
    glide = { to, from: new THREE.Vector3(...p).sub(to).multiplyScalar(k).add(to) }
  }
  function setFollow(who) {
    follow = who
    glide = null
    $('watch').hidden = who == null
    $('cam-top').setAttribute('aria-pressed', who === 'top')
    if (who != null) glide = { zoom: 7 }
  }
  const target = () => (follow === 'top' ? live.leader : follow)
  const where = new Float32Array(BEES * 3), at = new THREE.Vector3(), last = new THREE.Vector3(), v = new THREE.Vector3()
  const keys = new Set()
  addEventListener('keydown', (e) => { if (!e.target.matches('input,button') && !e.ctrlKey && !e.metaKey) {
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) pause(!paused) } else keys.add(e.key.toLowerCase())
  } })
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  addEventListener('blur', () => keys.clear())
  const down = (...k) => k.some((x) => keys.has(x))

  function moveCamera(dt) {
    const f = +(down('w', 'arrowup')) - +(down('s', 'arrowdown')), s = +(down('d', 'arrowright')) - +(down('a', 'arrowleft')), u = +down('e') - +down('q')
    if (f || s || u) {
      if (follow != null) setFollow(null)
      glide = null
      const pace = Math.max(8, camera.position.distanceTo(orbit.target) * 0.9) * dt
      camera.getWorldDirection(v).setY(0).normalize()
      const d = new THREE.Vector3(v.x * f - v.z * s, u, v.z * f + v.x * s).multiplyScalar(pace)
      orbit.target.add(d); camera.position.add(d)
    }
    const i = target()
    if (i != null) {
      at.set(where[i * 3], where[i * 3 + 1], where[i * 3 + 2])
      v.copy(at).sub(orbit.target).multiplyScalar(1 - Math.exp(-dt * 9))
      orbit.target.add(v); camera.position.add(v)
      if (glide?.zoom) {
        v.copy(camera.position).sub(orbit.target)
        const d = v.length(), k = d + (glide.zoom - d) * (1 - Math.exp(-dt * 4))
        camera.position.copy(orbit.target).add(v.multiplyScalar(k / d))
        if (Math.abs(k - glide.zoom) < 0.2) glide = null
      }
    } else if (glide?.to) {
      const k = 1 - Math.exp(-dt * 5)
      orbit.target.lerp(glide.to, k); camera.position.lerp(glide.from, k)
      if (camera.position.distanceTo(glide.from) < 0.3) glide = null
    }
    orbit.target.x = THREE.MathUtils.clamp(orbit.target.x, -230, 230)
    orbit.target.z = THREE.MathUtils.clamp(orbit.target.z, -230, 230)
    orbit.target.y = THREE.MathUtils.clamp(orbit.target.y, 0.5, 80)
    orbit.update()
    camera.position.y = Math.max(0.6, camera.position.y)
  }
  // A drag or a scroll takes over from a gliding camera. A click picks the nearest bee.
  let press = null
  canvas.addEventListener('pointerdown', (e) => { press = [e.clientX, e.clientY]; canvas.focus({ preventScroll: true }) })
  canvas.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 6) { press = null; glide = null } })
  canvas.addEventListener('wheel', () => { glide = null }, { passive: true })
  canvas.addEventListener('pointerup', (e) => {
    if (!press) return
    press = null
    let best = 32, hit = null
    for (let i = 0; i < BEES; i++) {
      v.set(where[i * 3], where[i * 3 + 1], where[i * 3 + 2]).project(camera)
      if (v.z > 1) continue
      const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - v.y * 0.5) * innerHeight - e.clientY)
      if (d < best) { best = d; hit = i }
    }
    if (hit != null) setFollow(hit)
  })
  $('unfollow').onclick = () => setFollow(null)
  $('cam-town').onclick = () => look(townView)
  $('cam-top').onclick = () => setFollow(follow === 'top' ? null : 'top')
  $('restart').onclick = () => {
    newSim(1 + Math.floor(Math.random() * 1e9))
    graph.rounds = []
    top.reset(sim)
    if (follow != null) setFollow(null)
    hatch(); refresh()
  }
  let speed = 1, paused = false
  const pause = (on) => { paused = on; $('pause').textContent = on ? 'Play' : 'Pause'; $('pause').setAttribute('aria-pressed', on) }
  $('pause').onclick = () => pause(!paused)
  const setSpeed = () => { speed = SPEEDS[+$('speed').value]; $('speedout').textContent = speed + '×'; $('speed').setAttribute('aria-valuetext', $('speedout').textContent) }
  $('speed').oninput = setSpeed
  setSpeed()

  function resize() {
    gl.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    // The bottom panel covers part of the view, so centre the scene in what is left.
    const hidden = $('top').classList.contains('folded') ? 40 : innerWidth < 760 ? 200 : 170
    camera.setViewOffset(innerWidth, innerHeight, 0, hidden / 2, innerWidth, innerHeight)
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  function fold(on) {
    $('top').classList.toggle('folded', on)
    document.body.classList.toggle('folded', on)
    $('fold').textContent = on ? 'Show genes' : 'Minimize'
    $('fold').setAttribute('aria-expanded', !on)
    resize()
  }
  $('fold').onclick = () => {
    const on = !$('top').classList.contains('folded')
    fold(on)
    try { localStorage.setItem('folded', on ? '1' : '') } catch { /* The choice just isn't remembered. */ }
  }
  let folded = false
  try { folded = localStorage.getItem('folded') === '1' } catch { /* Storage is blocked: start open. */ }
  fold(folded)

  function refresh() {
    sim.scores(scores)
    card.show(live)
    graph.now.fill(0)
    for (let i = 0; i < BEES; i++) graph.now[home[i]] += scores[i * SCORE + 4] / live.hives[home[i]].size
    if (performance.now() > newsEnds) $('news').hidden = true
    graph.draw()
    const i = live.leader, [delivered, guided, trips, , fitness] = scores.subarray(i * SCORE)
    const old = sim.champion()
    // Until someone brings blood home, last round's winner holds the spot.
    if (delivered === 0 && old) top.show({ ...old, title: `Round ${old.round} winner, ${HIVES[old.hive].name} hive` }, means[old.hive])
    else top.show({ hive: home[i], title: delivered ? `Top bee: ${i + 1}, ${HIVES[home[i]].name} hive` : 'No top bee yet', genes: geneData.subarray(i * 10, i * 10 + 10), delivered, guided, trips, fitness }, means[home[i]])
    const t = target()
    if (t != null) {
      $('watchname').textContent = `${follow === 'top' ? 'Top bee' : 'Bee'} ${t + 1}, ${HIVES[home[t]].name} hive`
      $('watchstate').textContent = `${STATES[now[t * BEE + 4]]}, ${scores[t * SCORE].toFixed(1)} mL home`
    }
  }

  let owed = 0, clock = performance.now(), nextPanel = 0, wing = 0
  function advance(dt) {
    owed = Math.min(owed + dt * speed, 64 * 0.1)
    let n = Math.floor(owed / DT)
    if (!n) return
    owed -= n * DT
    const t0 = performance.now()
    // Run in small bites, and drop time the machine cannot keep up with.
    while (n > 1) {
      const k = Math.min(n - 1, 8)
      sim.step(k); n -= k
      if (performance.now() - t0 > 14) break
    }
    sim.readBees(before)
    const round = sim.step(1)
    sim.readBees(now)
    live = sim.now()
    if (round - 1 > finished) {
      while (finished < round - 1) {
        const done = sim.round(finished++)
        graph.rounds.push(done)
        done.hives.forEach(({ heir }, h) => { if (heir !== h) tell(`The ${HIVES[h].name} hive died out after round ${finished}. A swarm from ${HIVES[heir].name} moved in.`) })
      }
      hatch()
      nextPanel = 0
    }
  }

  const m = new THREE.Matrix4(), view = new THREE.Frustum(), ball = new THREE.Sphere(new THREE.Vector3(), 3)
  function draw(time) {
    const a = Math.min(1, owed / DT)
    let k = 0
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    fleet.begin()
    for (let i = 0; i < BEES; i++) {
      const o = i * BEE
      let x = now[o], y = now[o + 1], z = now[o + 2], h = now[o + 3]
      if (Math.abs(x - before[o]) + Math.abs(z - before[o + 2]) < 2) {
        x = before[o] + (x - before[o]) * a
        y = before[o + 1] + (y - before[o + 1]) * a
        z = before[o + 2] + (z - before[o + 2]) * a
        const turn = Math.atan2(Math.sin(h - before[o + 3]), Math.cos(h - before[o + 3]))
        h = before[o + 3] + turn * a
      }
      where[i * 3] = x; where[i * 3 + 1] = y; where[i * 3 + 2] = z
      const state = now[o + 4]
      ball.center.set(x, y, z)
      if (view.intersectsSphere(ball)) fleet.place(i, x, y, z, h, state, now[o + 5], time, ball.center.distanceTo(camera.position) > 75)
      if (state === DANCE && k < MAX_ARROWS) arrows.setMatrixAt(k++, m.makeRotationY(now[o + 7]).setPosition(x, DECK_Y + 0.6, z))
    }
    arrows.count = k
    arrows.instanceMatrix.needsUpdate = true
    fleet.commit()
    const L = live.leader
    crown.visible = scores[L * SCORE] > 0
    crown.position.set(where[L * 3], where[L * 3 + 1], where[L * 3 + 2])
    // The marker keeps a steady size on screen.
    const size = THREE.MathUtils.clamp(crown.position.distanceTo(camera.position) / 32, 0.3, 9)
    crown.scale.setScalar(size)
    crown.position.y += 0.9 + size * 0.5
    crown.rotation.y = time * 2
    sim.readPeople(crowd)
    for (let i = 0; i < PEOPLE; i++) { const o = i * PERSON; people.place(i, crowd[o], crowd[o + 1], crowd[o + 2], crowd[o + 3], crowd[o + 4], crowd[o + 5], crowd[o + 6], time) }
    people.commit()
  }

  function frame(t) {
    requestAnimationFrame(frame)
    const dt = Math.min(0.1, (t - clock) / 1000)
    clock = t
    if (!paused) { advance(dt); wing += dt }
    draw(wing)
    moveCamera(dt)
    town.follow(orbit.target)
    if (t > nextPanel) { nextPanel = t + 200; refresh(); town.update(live) }
    gl.render(scene, camera)
    top.render(t / 1000)
  }
  hatch()
  refresh()
  look(townView)
  camera.position.copy(glide.from); orbit.target.copy(glide.to); glide = null
  // A handle for poking at the running page from the console.
  window.bees = { get live() { return live }, get rounds() { return graph.rounds }, get follow() { return target() }, camera, gl }
  requestAnimationFrame((t) => { clock = t; frame(t) })
}

try { start() } catch (e) {
  console.error(e)
  $('fail').hidden = false
  $('fail').textContent = `The simulator could not start: ${e.message}. It needs a browser with WebGL and WebAssembly turned on.`
}
