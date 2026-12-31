# Blood bees

A small 3D town where the bees want blood instead of nectar. They hunt the townspeople, carry blood home to make blood honey, and evolve round by round with a genetic algorithm.

**To play:** open `dist/blood-bees.html` in a browser. It is one file and works offline.

## What you can do

- Drag to turn, right-drag or WASD to move, Q and E for down and up, scroll to zoom.
- Click any bee to follow it. The buttons jump to the town, the hive or the current top bee.
- Pause with the button or the space bar, and set the speed from 1× to 64×. At 64× a round takes about 2 seconds.
- Read the hive's fitness per round at the top right, and the top bee and its genes along the bottom. **Minimize** shrinks the bottom panel to a slim bar.

## How it works

Each round lasts 120 seconds. All 300 bees start at the hive. Some scout, and the rest wait for a dance.

**Dances.** A bee that comes home with blood dances. The dance points bees that are in the hive at that moment toward the blood. The better the dancer, the truer the direction. The pink spikes over the deck show where each dance points.

**Genes.** Ten genes, each from 0 to 1. Every gene changes several traits, every trait depends on several genes, and every gene shows on the body.

| Gene | Raises | Lowers | You see |
|---|---|---|---|
| Wings | speed, dancing | evasion, stamina | wing length |
| Thorax | speed, agility, capacity | stamina | chest size |
| Belly | capacity, stamina | speed, agility | abdomen size |
| Stinger | harvest | agility, evasion | stinger length |
| Antennae | navigation, sight, dancing | speed | antenna length |
| Eyes | sight, navigation, harvest | evasion | eye size and brightness |
| Glow | dancing, navigation | evasion | tail light |
| Stripes | evasion, dancing | sight, stamina | stripe darkness |
| Fuzz | stamina, evasion, harvest | speed, sight | fur |
| Legs | agility, dancing, capacity, evasion | speed | leg length |

**Fitness** of a bee is

    0.7 × blood it brought home
    + 0.3 × the hive's average blood per bee
    + 0.15 × blood other bees brought home on trips its dances sent them on,
             counted up to twice its own

The hive average is the same for every bee in a round, so it moves the graph but cannot favour one bee over another, or hold a better bee back. The last term is how a bee gets ahead by helping the hive.

**Breeding.** The best 2% carry over unchanged. Every other bee has two parents, each the fittest of four drawn at random. Genes are mixed one by one and sometimes mutate.

The numbers to tune are in `src/genome.blood` (what genes do) and `src/hive.blood` (behaviour and fitness).

## Code

The simulation is written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly. three.js draws it.

- `src/`: genes, town, hive, the functions the page calls, and tests
- `web/`: the page. `web/bees.wasm` is the compiled simulation, so you only need Blood to change `src/`
- `dist/`: the packed page

```sh
npm install
blood test          # simulation tests
npm run build:sim   # src/ to web/bees.wasm (Blood 0.0.28, Clang 16+ and wasm-ld)
npm run build       # web/ to dist/blood-bees.html
```
