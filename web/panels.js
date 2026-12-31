// The hive ranking, the fitness graph and the top bee strip.
import * as THREE from 'three'
import { Fleet } from './fleet.js'
import { GENES, TRAITS, SEARCH, HIVES } from './sim.js'

const $ = (id) => document.getElementById(id)
const text = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s }
const mL = (v) => (v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 1 : 2) + ' L' : Math.round(v) + ' mL')

// One row for each hive. Pressing a row flies there; pointing at it picks out its line on the graph.
export class HiveCard {
  constructor(graph, visit) {
    $('hives').innerHTML = HIVES.map((h, i) => `<button data-h="${i}" title="Go to the ${h.name} hive"><i style="background:${h.color}"></i><span>${h.name}</span><b></b><b></b><b class="honey"></b></button>`).join('')
    this.rows = [...$('hives').children]
    this.rows.forEach((b, i) => {
      b.onclick = () => visit(i)
      b.onpointerenter = b.onfocus = () => { graph.only = i; graph.draw() }
      b.onpointerleave = b.onblur = () => { graph.only = null; graph.draw() }
    })
  }
  show(live) {
    $('round').innerHTML = `<span>Round ${live.round}</span><span>${Math.ceil(live.length - live.time)} s left</span>`
    $('clock').firstChild.style.transform = `scaleX(${1 - live.time / live.length})`
    this.rows.forEach((row, i) => {
      const h = live.hives[i], [bees, blood, honey] = row.querySelectorAll('b')
      bees.textContent = h.size
      blood.textContent = (h.blood / h.size).toFixed(1)
      honey.textContent = (h.honey / 1000).toFixed(0) + ' L'
    })
  }
}

export class Graph {
  constructor() {
    this.svg = document.querySelector('#graph svg')
    this.rounds = []
    this.now = HIVES.map(() => 0)
    this.at = this.only = null
    const move = (e) => {
      const r = this.svg.getBoundingClientRect(), n = this.span()
      const i = Math.round(((e.clientX - r.left - 30) / (r.width - 42)) * (n - 1))
      this.at = this.rounds.length ? Math.max(0, Math.min(this.rounds.length - 1, i)) : null
      this.draw()
    }
    this.svg.addEventListener('pointermove', move)
    this.svg.addEventListener('pointerdown', move)
    this.svg.addEventListener('pointerleave', () => { this.at = null; this.draw() })
    this.sizes = new ResizeObserver(() => this.draw())
    this.sizes.observe(this.svg)
  }
  span() { return Math.max(10, this.rounds.length + 1) }
  draw() {
    const { svg, rounds, now, only } = this, w = svg.clientWidth, h = svg.clientHeight, n = this.span(), k = rounds.length
    if (!w || !h) return
    const peak = Math.max(4, ...now, ...rounds.flatMap((r) => r.hives.map((a) => a.fitness))), step = [2, 5, 10, 20, 50, 100].find((s) => peak / s <= 3) ?? 200
    const top = Math.ceil(peak / step) * step
    const x = (i) => 30 + (i / (n - 1)) * (w - 42), y = (v) => h - 20 - (v / top) * (h - 30)
    let s = ''
    for (let v = 0; v <= top; v += step) s += `<line x1="30" x2="${w - 12}" y1="${y(v)}" y2="${y(v)}" stroke="#6b3039"/><text x="24" y="${y(v) + 4}" text-anchor="end">${v}</text>`
    HIVES.forEach(({ color }, a) => {
      const line = rounds.map((r, i) => `${x(i).toFixed(1)},${y(r.hives[a].fitness).toFixed(1)}`)
      s += `<g opacity="${only == null || only === a ? 1 : 0.2}">`
      if (k > 1) s += `<path d="M${line.join('L')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`
      if (k === 1) s += `<circle cx="${x(0)}" cy="${y(rounds[0].hives[a].fitness)}" r="4" fill="${color}"/>`
      s += `<circle cx="${x(k)}" cy="${y(now[a])}" r="4" fill="#2a0c14" stroke="${color}" stroke-width="2"/></g>`
    })
    s += `<text x="30" y="${h - 3}">round 1</text><text x="${w - 12}" y="${h - 3}" text-anchor="end">${n}</text>`
    const p = this.at == null ? null : rounds[this.at]
    if (p) {
      s += `<line x1="${x(this.at)}" x2="${x(this.at)}" y1="8" y2="${y(0)}" stroke="#fff1e2"/>`
      p.hives.forEach((a, i) => { s += `<circle cx="${x(this.at)}" cy="${y(a.fitness)}" r="4" fill="${HIVES[i].color}" stroke="#fff1e2"/>` })
    }
    svg.innerHTML = s
    text('graphnote', p ? `Round ${this.at + 1}: ${p.hives.map((a, i) => `${HIVES[i].name} ${a.fitness.toFixed(1)}`).join(', ')}` : 'Average fitness per bee. Open dots: this round so far.')
  }
}

export class TopBee {
  constructor(sim) {
    const canvas = $('portrait')
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.scene = new THREE.Scene()
    this.scene.add(new THREE.HemisphereLight('#fff0df', '#8c3040', 2.2))
    const sun = new THREE.DirectionalLight('#ffe0b0', 3)
    sun.position.set(-2, 3, 2)
    this.scene.add(sun)
    this.cam = new THREE.PerspectiveCamera(26, 2, 0.1, 20)
    this.fleet = new Fleet(this.scene, 1, { detail: 2, shadows: false })
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.sizes = new ResizeObserver(() => {
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (!w || !h) return
      this.gl.setSize(w, h, false)
      this.cam.aspect = w / h
      this.cam.updateProjectionMatrix()
    })
    this.sizes.observe(canvas)
    this.picked = null
    $('genome').innerHTML = '<svg></svg>' + GENES.map((g, i) => `<button data-g="${i}">${g.name}</button>`).join('')
    $('traits').innerHTML = TRAITS.map((t) => `<div><span>${t}</span><s><i></i></s><b></b></div>`).join('')
    for (const b of $('genome').querySelectorAll('button')) {
      const g = +b.dataset.g
      b.onpointerenter = b.onfocus = b.onclick = () => this.pick(g)
      b.onpointerleave = b.onblur = () => this.pick(null)
    }
    this.strand = new ResizeObserver(() => this.drawGenes())
    this.strand.observe($('genome'))
    this.reset(sim)
  }
  reset(sim) { this.sim = sim; this.weights = sim.weights(); this.genes = null; this.mean = null; this.hive = 0 }

  pick(g) {
    this.picked = g
    $('traits').className = g == null ? '' : 'pick'
    ;[...$('traits').children].forEach((row, t) => {
      const w = g == null ? 0 : this.weights[g * 9 + t]
      row.classList.toggle('hit', w !== 0)
      row.lastChild.textContent = w > 0 ? '+' : w < 0 ? '−' : ''
    })
    for (const b of $('genome').querySelectorAll('button')) b.classList.toggle('on', +b.dataset.g === g)
    if (g == null) return text('genehint', 'Point at or tap a gene to see what it changes. White ticks: ' + HIVES[this.hive].name + ' hive average.')
    const list = (sign) => TRAITS.filter((_, t) => this.weights[g * 9 + t] * sign > 0).map((t) => t.toLowerCase()).join(', ')
    const down = list(-1)
    text('genehint', `${GENES[g].name} (${GENES[g].look}): raises ${list(1)}${down ? `; lowers ${down}` : ''}`)
  }

  show({ title, genes, delivered, guided, trips, fitness, hive }, mean) {
    text('topname', title)
    text('topstats', `${mL(delivered)} in ${trips} trip${trips === 1 ? '' : 's'}, fitness ${fitness.toFixed(1)}. Its dances led others to ${mL(guided)}.`)
    const same = this.genes && genes.every((v, i) => v === this.genes[i]) && mean === this.mean
    if (same) return
    this.genes = [...genes]
    this.mean = mean
    this.hive = hive
    this.fleet.setGenes(0, this.genes, hive)
    this.drawGenes()
    const t = this.sim.express(this.genes)
    ;[...$('traits').children].forEach((row, i) => { row.children[1].firstChild.style.width = t[i] * 100 + '%' })
    if (this.picked == null) this.pick(null)
  }

  // The genome as a strand of DNA: each rung is one gene, filled as far as the gene is strong.
  drawGenes() {
    if (!this.genes) return
    const svg = $('genome').firstChild, w = svg.clientWidth, h = svg.clientHeight, cell = w / 10, mid = h / 2
    if (!w || !h) return
    const amp = (x) => mid - 5 - (Math.cos((x / cell) * Math.PI * 2) * 0.5 + 0.5) * mid * 0.32
    let s = ''
    for (let g = 0; g < 10; g++) {
      const x = (g + 0.5) * cell, a = amp(x), len = a * 2, bw = Math.min(26, cell * 0.42), v = this.genes[g], top = mid - a
      s += `<rect x="${x - bw / 2}" y="${top}" width="${bw}" height="${len}" fill="#6b3039"/><rect x="${x - bw / 2}" y="${top + len * (1 - v)}" width="${bw}" height="${len * v}" fill="#ff4d57"/>`
      if (this.mean) { const y = top + len * (1 - this.mean[g]); s += `<rect x="${x - bw / 2 - 4}" y="${y - 1}" width="${bw + 8}" height="2" fill="#fff1e2"/>` }
    }
    for (const sign of [-1, 1]) {
      let d = ''
      for (let x = 0; x <= w; x += 6) d += `${d ? 'L' : 'M'}${x},${(mid + sign * (amp(x) + 1)).toFixed(1)}`
      s += `<path d="${d}" fill="none" stroke="#ffbe45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
    }
    svg.innerHTML = s
  }

  render(time) {
    if (!this.genes || !this.gl.domElement.clientHeight) return
    const a = this.calm ? 0.9 : time * 0.5
    this.cam.position.set(Math.sin(a) * 3.3, 1.15, Math.cos(a) * 3.3)
    this.cam.lookAt(0, 0.02, -0.18)
    this.fleet.begin()
    this.fleet.place(0, 0, 0, 0.15, 0, SEARCH, 0.35, this.calm ? 0 : time * 0.25)
    this.fleet.commit()
    this.gl.render(this.scene, this.cam)
  }
}
