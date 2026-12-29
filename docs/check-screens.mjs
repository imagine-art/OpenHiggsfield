// Capture the gallery routes in a temporary directory after a production build.
import './screens/guide-data.js'
import { createServer } from 'node:http'
import { realpathSync, mkdtempSync, statSync, createReadStream } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { extname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(new URL('../browser-studio/package.json', import.meta.url))('playwright-core')
const root = realpathSync(fileURLToPath(new URL('../browser-studio/apps/web/dist', import.meta.url)))
const output = mkdtempSync(join(tmpdir(), 'OpenHiggsfield-screens-'))
const inventory = globalThis.screenGuide.map(([, route]) => route)
const routes = process.argv.length > 2 ? process.argv.slice(2) : inventory
if (!routes.length || routes.some((route) => !inventory.includes(route)))
  throw Error('Use an exact route from docs/screens/guide-data.js including its # prefix.')
const types = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
}
const prefix = '/OpenHiggsfield/'
const server = createServer((req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
    if (!path.startsWith(prefix)) throw Error()
    const file = realpathSync(join(root, path.slice(prefix.length) || 'index.html'))
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw Error()
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
const browser = await chromium.launch({ channel: process.env.SCREEN_BROWSER || 'chrome', headless: true })
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port + prefix
  const page = await browser.newPage({ deviceScaleFactor: 0.72 })
  const issues = []
  let current
  page.on('pageerror', (e) => issues.push([current, e.message]))
  for (const route of routes) {
    current = route
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
      if (width === 1440) await page.goto(base + route, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(width === 1440 ? 360 : 160)

      await page.evaluate(() => {
        window.scrollTo(0, 0)
        return document.fonts.ready
      })
      const result = await page.evaluate(() => ({
        text: document.body.innerText.trim().slice(0, 180),
        width: document.documentElement.scrollWidth,
      }))
      if (!result.text || /This page (stopped working|does not exist)/i.test(result.text))
        issues.push([route, width, 'Check rendering'])
      if (result.width > width + 1) issues.push([route, width, 'Horizontal overflow', result.width])
      const label =
        route
          .slice(1)
          .replace(/^\//, '')
          .replace(/[^a-z0-9-]/gi, '-') || 'landing'
      await page.screenshot({
        path: join(output, label + '-' + width + '.jpg'),
        quality: 76,
        animations: 'disabled',
      })
    }
  }
  console.log(routes.length + ' routes at 1440 and 390 pixels. Captures in ' + output)
  if (issues.length) {
    console.error(issues)
    process.exitCode = 1
  }
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
