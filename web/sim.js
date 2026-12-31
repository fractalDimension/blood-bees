// Talks to the Blood simulation. Layouts match src/web.blood.
import wasm from './bees.wasm'

export const GENES = [
  { name: 'Wings', look: 'wing length' },
  { name: 'Thorax', look: 'chest size' },
  { name: 'Belly', look: 'abdomen size' },
  { name: 'Stinger', look: 'stinger length' },
  { name: 'Antennae', look: 'antenna length' },
  { name: 'Eyes', look: 'eye size' },
  { name: 'Glow', look: 'tail light' },
  { name: 'Stripes', look: 'stripe darkness' },
  { name: 'Fuzz', look: 'fur thickness' },
  { name: 'Legs', look: 'leg length' },
]
export const TRAITS = ['Speed', 'Agility', 'Navigation', 'Sight', 'Dancing', 'Capacity', 'Harvest', 'Evasion', 'Stamina']
export const STATES = ['Waiting in the hive', 'Searching', 'Closing in', 'Drinking', 'Flying home', 'Dancing', 'Swatted']
export const [HIVE, SEARCH, APPROACH, FEED, HOME, DANCE, STUNNED] = [0, 1, 2, 3, 4, 5, 6]
export const BEE = 8, SCORE = 5, PERSON = 7, HOUSE = 6, DT = 1 / 30

const module = new WebAssembly.Module(wasm)

export class Sim {
  constructor(seed, bees, people) {
    this.x = new WebAssembly.Instance(module, {}).exports
    this.x.__wasm_call_ctors?.()
    this.bees = bees
    this.people = people
    this.size = Math.max(bees * 10, 1024)
    this.buf = this.x.blood_alloc(this.size * 4, 16) >>> 0
    if (!this.buf) throw new Error('The simulation ran out of memory')
    this.h = this.x.bb_new(seed, bees, people)
  }
  // Copies `n` numbers out through the shared buffer. Memory can grow, so the view is fresh.
  read(name, n, into = new Float32Array(n)) {
    this.x[name](this.h, this.buf, this.size)
    into.set(new Float32Array(this.x.memory.buffer, this.buf, n))
    return into
  }
  step(n) { return this.x.bb_step(this.h, n) }
  readBees(into) { return this.read('bb_bees', this.bees * BEE, into) }
  readPeople(into) { return this.read('bb_people', this.people * PERSON, into) }
  scores(into) { return this.read('bb_scores', this.bees * SCORE, into) }
  genes(into) { return this.read('bb_genes', this.bees * 10, into) }
  houses() { return this.read('bb_houses', 32 * HOUSE) }
  hive() {
    const [round, time, length, blood, raw, honey, leader, ...crowds] = this.read('bb_hive', 10)
    return { round, time, length, blood, raw, honey, leader, crowds }
  }
  round(i) {
    this.x.bb_round(this.h, i, this.buf, this.size)
    const [blood, mean, best, fitness, ...genes] = new Float32Array(this.x.memory.buffer, this.buf, 14)
    return { blood, mean, best, fitness, genes }
  }
  champion() {
    const [round, index, delivered, guided, trips, fitness, ...genes] = this.read('bb_champion', 16)
    return round ? { round, index, delivered, guided, trips, fitness, genes } : null
  }
  weights() {
    this.x.bb_weights(this.buf, this.size)
    return new Float32Array(this.x.memory.buffer, this.buf, 90).slice()
  }
  express(genes) {
    new Float32Array(this.x.memory.buffer, this.buf, 10).set(genes)
    this.x.bb_express(this.buf, 10, this.buf + 64, 9)
    return new Float32Array(this.x.memory.buffer, this.buf + 64, 9).slice()
  }
}
