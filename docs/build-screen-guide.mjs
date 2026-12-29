// The offline gallery and the Pages copy share one screenshot manifest.
import { mkdir, copyFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import './screens/guide-data.js'

const docs = dirname(fileURLToPath(import.meta.url))
const screens = join(docs, 'screens')
const rows = globalThis.screenGuide
const routes = new Set()
const photos = new Set()
if (!Array.isArray(rows) || !rows.length) throw Error('Empty screen guide')
for (const [studio, route, ...images] of rows) {
  if (studio !== 'OpenHiggsfield' || !route.startsWith('#/') || routes.has(route) || images.length !== 2)
    throw Error('Check the screen guide entry for ' + route)
  routes.add(route)
  for (const name of images) {
    if (!/^preview\/[a-zA-Z0-9._-]+\.jpg$/.test(name) || photos.has(name))
      throw Error('Invalid or duplicate screenshot ' + name)
    if (!(await stat(join(screens, name))).isFile()) throw Error('Missing screenshot ' + name)
    photos.add(name)
  }
}
if (process.argv.includes('--site')) {
  const dist = join(docs, '..', 'browser-studio/apps/web/dist')
  await stat(join(dist, 'index.html'))
  const target = join(dist, 'screen-guide')
  await mkdir(join(target, 'preview'), { recursive: true })
  for (const name of ['guide.html', 'guide-data.js', 'guide.css', 'guide.js', ...photos]) {
    await copyFile(join(screens, name), join(target, name === 'guide.html' ? 'index.html' : name))
  }
}
console.log('OpenHiggsfield screen guide · ' + rows.length + ' routes · ' + photos.size + ' pictures')
