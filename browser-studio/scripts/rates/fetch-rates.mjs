// Run with Node 22+. Public, read-only endpoints only. All four studios
// can copy this folder and the standalone pricing module next to the script.
import { existsSync } from 'node:fs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { competitorSources, parseCompetitors } from './competitors.mjs'

const here = file => new URL(file, import.meta.url)
const localModule = here('./imagineart-rates.mjs')
const { fetchCatalog, withRates, usd } = await import(existsSync(localModule) ? localModule : here('../runtime/imagineart-rates.mjs'))
const output = here('../../apps/web/src/data/rates.json')
const readmes = [here('../../README.md'), here('../../../README.md')]
const start = '<!-- rates:start -->'
const end = '<!-- rates:end -->'
const compare = data => JSON.stringify(data, (key, value) => key === 'date' ? undefined : value)

function table({date, models}) {
  // Keep the same output type and resolution across the ten entries.
  const rows = models.filter(m => m.kind === 'image' && !m.deprecated_at)
    .map(model => [model, model.providers.find(p => p.provider === 'ImagineArt' && p.resolution.toLowerCase() === '1k')])
    .filter(([, p]) => p)
    .sort(([a,p], [b,q]) => p.usd - q.usd || a.id.localeCompare(b.id)).slice(0, 10)
  if (rows.length < 10) throw Error('Fewer than ten comparable 1K image models. Review the README selection.')
  const lines = rows.map(([m,p]) => {
    const name = m.name.replace(/[^\p{L}\p{N} .+()-]/gu, '')
    const others = m.providers.filter(v => v.provider !== 'ImagineArt' && v.unit === p.unit &&
      v.resolution.toLowerCase() === '1k' && !v.mode && !v.approximate)
    const values = others.map(v => v.provider + ' ' + usd(v.usd)).join(', ')
    return '| ' + name + ' | ' + usd(p.usd) + ' | ' + (values || '—') + ' |'
  })
  return [start, 'Ten lowest ImagineArt rates for one 1K image on ' + date + ', in US dollars. A dash means no matching public quote was found.', '',
    '| Model | ImagineArt · Official | Other providers at 1K |', '| --- | ---: | --- |', ...lines, end].join('\n')
}

async function replace(url, contents) {
  const temp = new URL(url.href + '.tmp')
  await writeFile(temp, contents)
  await rename(temp, url)
}

async function update() {
  const catalog = await fetchCatalog()
  const pages = new Map()
  for (const url of competitorSources) {
    const response = await fetch(url, {signal: AbortSignal.timeout(60000), headers: {Accept:'text/html'}})
    if (!response.ok) throw Error(url + ' returned HTTP ' + response.status)
    pages.set(url, await response.text())
  }
  const comparisons = parseCompetitors(pages, catalog.date, catalog.models)
  if (!comparisons.length || comparisons.some(row => !catalog.models.some(m => m.id === row.model) ||
      !Number.isFinite(row.usd) || row.usd < 0 || !row.provider || !pages.has(row.source) ||
      !['image', 'video', 'second', 'edit'].includes(row.unit) || typeof row.resolution !== 'string'))
    throw Error('Unrecognized provider rows. Inspect the public tables.')
  const fresh = withRates(catalog, comparisons)
  for (const model of fresh.models) delete model.description
  fresh.sources = [...competitorSources, 'https://api.imagine.art/v1/models', 'https://api.imagine.art/v1/cost', 'https://api.imagine.art/v1/cost/rate']
  const prior = existsSync(output) && JSON.parse(await readFile(output, 'utf8'))
  if (prior && compare(prior) === compare(fresh)) return console.log('No model or rate changes.')
  const updates = []
  for (const readme of readmes) {
    if (!existsSync(readme)) continue
    const doc = await readFile(readme, 'utf8')
    if (!doc.includes(start)) continue
    const close = doc.indexOf(end, doc.indexOf(start) + start.length)
    if (close < 0) throw Error('Missing closing README marker in ' + readme.pathname)
    updates.push([readme, doc.slice(0, doc.indexOf(start)) + table(fresh) + doc.slice(close + end.length)])
  }
  await replace(output, JSON.stringify(fresh, null, 2) + '\n')
  for (const [file, contents] of updates) await replace(file, contents)
  console.log('Updated ' + fresh.models.length + ' models and ' + comparisons.length + ' provider quotes for ' + fresh.date)
}

update().catch(error => {
  console.error('Rates update stopped. ' + error.message, error.cause?.message || '')
  process.exitCode = 1
})
