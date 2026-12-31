// Packs the page, three.js, the fonts and the Blood simulation into one file you can double-click.
import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

const { outputFiles } = await build({
  entryPoints: ['web/main.js'], bundle: true, minify: true, format: 'esm', write: false, target: 'es2022',
  loader: { '.wasm': 'binary' },
})
const font = async (pkg, file, family, weight) => {
  const data = await readFile(`node_modules/@fontsource/${pkg}/files/${file}`, 'base64')
  return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data})}`
}
const fonts = await Promise.all([
  font('londrina-solid', 'londrina-solid-latin-400-normal.woff2', 'Londrina Solid', 400),
  font('cabin', 'cabin-latin-400-normal.woff2', 'Cabin', 400),
  font('cabin', 'cabin-latin-600-normal.woff2', 'Cabin', '600 700'),
])
const css = fonts.join('') + (await readFile('web/style.css', 'utf8'))
const js = outputFiles[0].text.replaceAll('</script', '<\\/script')
const html = (await readFile('web/index.html', 'utf8')).replace('/*STYLE*/', () => css).replace('/*SCRIPT*/', () => js)
await mkdir('dist', { recursive: true })
await writeFile('dist/blood-bees.html', html)
console.log(`dist/blood-bees.html ${(html.length / 1024).toFixed(0)} KB`)
