// Read only the public comparison tables. ImagineArt prices always come from
// the catalogue's cost formula, even when these pages quote a different price.
const platform = 'https://platform.imagine.art/pricing'
const overview = 'https://www.imagine.art/api'
const pricing = overview + '/pricing'
const image = overview + '/image'
const kling = overview + '/models/kling'
const seedance = overview + '/models/seedance'
export const competitorSources = [platform, overview, pricing, image, kling, seedance]

function check(condition, source, detail) {
  if (!condition) throw Error(`Check the price table at ${source}. ${detail}`)
}

function text(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

// These server-rendered tables have explicit end tags and no merged cells.
// Require one exact header and a rectangular body before indexing columns.
function table(html, source, header) {
  const candidates = []
  for (const [, section] of html.matchAll(/<table\b[^>]*>(.*?)<\/table>/gs)) {
    const rows = [...section.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)].map(([, row]) =>
      [...row.matchAll(/<(td|th)\b[^>]*>(.*?)<\/\1>/gs)].map(match => match[2]))
    if (rows[0]?.map(text).join('|') !== header.join('|')) continue
    check(!/\s(?:colspan|rowspan)=/i.test(section) && rows.length > 1 &&
      rows.length === section.match(/<tr\b/g).length &&
      rows.every(row => row.length === header.length) &&
      section.match(/<t[dh]\b/g).length === rows.length * header.length, source, 'Incomplete table.')
    candidates.push(rows.slice(1))
  }
  check(candidates.length === 1, source, `Expected one table with columns ${header.join(', ')}.`)
  return candidates[0]
}

function anchor(cell, source) {
  const links = [...cell.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)]
  const href = links[0]?.[1].match(/\shref="([^"]+)"/)?.[1]
  check(links.length === 1 && href, source, 'Expected one source link per entry.')
  return { href, label: text(links[0][2]), title: links[0][1].match(/\stitle="([^"]+)"/)?.[1] }
}

function dollars(label, source) {
  const usd = Number(label.slice(1))
  check(/^\$\d+(?:\.\d+)?$/.test(label) && Number.isFinite(usd) && usd > 0, source, `Invalid USD price “${label}”.`)
  return usd
}

function modelNames(html, models) {
  const names = new Map(models.map(model => [model.name, model]))
  // Some short display names differ from the catalogue. The public pricing
  // page prints the exact API ID next to each of these names.
  for (const [cell] of table(html, pricing, ['Model', 'Resolution', 'Duration', 'Price'])) {
    const match = cell.match(/^(.*?)<code\b[^>]*>([\w.-]+)<\/code>/s)
    check(match, pricing, 'Missing model ID.')
    const name = text(match[1])
    const model = models.find(m => m.id === match[2])
    check(name && model && (!names.has(name) || names.get(name) === model), pricing, `Unknown or ambiguous model “${name}”.`)
    names.set(name, model)
  }
  return names
}

// Use the provider's tooltip, never the nearby maximum resolution. A single
// price can cover multiple explicit sizes. Missing sizes remain unspecified.
function terms(title, unit) {
  const detail = title?.match(/^(.+)\. Opens the source\.$/)?.[1]
  if (detail === 'No sound' && unit === 'second') return { sizes: [''], mode: 'silent', unit }
  if (detail === 'Per image' && unit === 'image') return { sizes: [''], mode: '', unit }
  const match = detail?.match(/^(\d+(?:\.\d+)?[Kp])(?: and (\d+[Kp]))?(?:,? (draft|no sound|low quality|per video|from its token price|on offer until \d{1,2} [A-Z][a-z]{2} \d{4}))?$/)
  check(match, platform, `Unrecognized price conditions “${title}”.`)
  const [, first, second, condition] = match
  const sizes = second ? [first, second] : [first]
  const result = { sizes, unit, mode: '' }
  if (condition === 'per video') result.unit = 'video'
  else if (condition === 'from its token price') {
    result.approximate = true
    result.note = 'Estimated from token pricing'
  } else if (condition?.startsWith('on offer until ')) {
    const expiry = Date.parse(condition.slice('on offer until '.length) + ' 00:00:00 GMT')
    check(Number.isFinite(expiry), platform, `Invalid offer date “${condition}”.`)
    result.expires = new Date(expiry).toISOString().slice(0, 10)
    result.note = 'Offer until ' + result.expires
  } else if (condition) result.mode = condition === 'no sound' ? 'silent' : condition
  return result
}

const providers = ['fal', 'Higgsfield']

function platformPrices(html, names, models) {
  const rows = table(html, platform, ['Model', 'Resolution', 'Duration', 'ImagineArt', ...providers])
  const listings = new Map()
  for (const [cell, , , basis, ...prices] of rows) {
    const { label, href } = anchor(cell, platform)
    const model = names.get(label)
    const units = [...text(basis).matchAll(/\/\s*(s|img|video|edit)\b/g)]
    const url = new URL(href, platform).href
    check(model && /^https:\/\/platform\.imagine\.art\/models\//.test(url) && !listings.has(url) &&
      units.length === 1, platform, `Unknown model, duplicate link or billing unit for “${label}”.`)
    const unit = {s: 'second', img: 'image', video: 'video', edit: 'edit'}[units[0][1]]
    const quotes = []
    for (const [index, price] of prices.entries()) {
      if (text(price) === '—') continue
      const provider = providers[index]
      const { href: link, title, label: amount } = anchor(price, platform)
      const validHost = index === 0 ? /^https:\/\/fal\.ai\// : /^https:\/\/(?:open\.)?higgsfield\.ai(?:\/|$)/
      check(validHost.test(link) && amount === text(price), platform, `Unexpected ${provider} listing for ${label}.`)
      const item = /\/image-to-video(?:\/|$)/.test(link) ? models.find(m => m.id === model.id + '-frames') : model
      const { sizes, ...details } = terms(title, unit)
      check(item && item.type === (['video', 'second'].includes(details.unit) ? 'video' : 'image'),
        platform, `Incorrect model or unit for ${label}.`)
      for (const resolution of sizes) {
        quotes.push({ model: item.id, provider, usd: dollars(amount, platform), resolution, ...details, link, source: platform })
      }
    }
    check(quotes.length, platform, `No provider price for ${label}.`)
    listings.set(url, { model, quotes })
  }
  return listings
}

// The overview repeats a subset with shorter labels. Cross-check both links
// and the quote, retaining the more specific conditions from the platform.
function checkOverview(html, listings) {
  const rows = table(html, overview, ['Model', 'ImagineArt', ...providers, 'You save'])
  const seen = new Set()
  for (const [cell, , fal, higgsfield] of rows) {
    for (const [index, price] of [fal, higgsfield].entries()) {
      if (text(price) === '—') continue
      const model = anchor(cell, overview)
      const quote = anchor(price, overview)
      const amount = dollars(quote.label, overview)
      const matching = listings.get(model.href)?.quotes.filter(q => q.provider === providers[index] && q.link === quote.href)
      const label = text(price).slice(quote.label.length).trim()
        .replace(/^(\d+K)–(\d+K)$/, '$1 and $2').replace(/, low$/, ' low quality')
      const sizes = matching?.map(q => q.resolution).join(' and ')
      const expected = [sizes, matching?.[0]?.mode].filter(Boolean).join(' ')
      check(text(price).startsWith(quote.label) && matching?.length && matching.every(q => q.usd === amount) && label === expected &&
        !seen.has(quote.href), overview, `Conflicting quote for ${model.label} at ${providers[index]}.`)
      seen.add(quote.href)
    }
  }
  check(seen.size, overview, 'No comparison prices found.')
}

function resolutionPrices(html, source, listings) {
  const isKling = source === kling
  const sizes = isKling ? ['480p', '1080p'] : ['720p', '1080p', '4K']
  const rows = table(html, source, ['Provider', ...sizes])
  const [official, ...others] = rows
  const links = new Set([...official.join('').matchAll(/\shref="([^"]+)"/g)].map(m => m[1]))
  const listing = listings.get([...links][0])
  check(text(official[0]) === 'ImagineArt' && links.size === 1 && listing, source, 'Missing model link.')
  const { model, quotes } = listing
  const context = text(html)
  const notes = {}
  if (isKling) {
    const discount = context.match(/WaveSpeed’s prices include a (\d+%) discount\./)
    check(context.includes(model.name + ', in US dollars for each second of output.') &&
      context.includes('before its pack discounts') && context.includes('Yir’s are its NanoAPI channel.') && discount,
      source, 'Review the video mode, channel and discount terms.')
    notes.WaveSpeed = discount[1] + ' discount included'
    notes.Yir = 'NanoAPI channel'
    notes['Kling direct'] = 'Converted from units before pack discounts'
  } else {
    check(context.includes(model.name + ' API prices per second of 16:9 video.') &&
      context.includes('Prices are for requests without a video input.') && context.includes('fal bills by token'),
      source, 'Review the aspect ratio, video input and token terms.')
    notes.fal = 'Estimated from token pricing'
  }
  const expected = isKling ? ['Higgsfield', 'Replicate', 'WaveSpeed', 'fal', 'Kling direct', 'Yir']
    : ['Replicate', 'OpenRouter', 'WaveSpeed', 'fal']
  const seen = new Set()
  for (const [cell, ...prices] of others) {
    const provider = text(cell)
    check(expected.includes(provider) && !seen.has(provider), source, `Unexpected provider “${provider}”.`)
    seen.add(provider)
    for (const [index, price] of prices.entries()) {
      const label = text(price)
      if (label === 'Not offered' || label === 'Not listed') continue
      const match = label.match(/^(about )?(\$[\d.]+)\s*\/\s*s$/)
      check(match, source, `Invalid per-second rate “${label}”.`)
      const resolution = sizes[index]
      const mode = isKling ? (resolution === '480p' ? 'draft' : '') : '16:9, no video input'
      const usd = dollars(match[2], source)
      const existing = quotes.find(q => q.provider === provider && q.resolution === resolution)
      check(!existing || (existing.usd === usd && existing.unit === 'second'), source, `Conflicting price for ${provider} at ${resolution}.`)
      const quote = { model: model.id, provider, usd, unit: 'second', resolution, mode, source }
      if (match[1]) quote.approximate = true
      if (notes[provider]) quote.note = notes[provider]
      if (existing) Object.assign(existing, quote)
      else quotes.push(quote)
    }
  }
  check(seen.size === expected.length, source, 'Missing provider row.')
}

function imagePrices(html, models) {
  const rows = table(html, image, ['API', 'Price per ~1MP image', 'Max resolution', 'Edit images via API', 'Free tier'])
  const quotes = []
  for (const [cell, price] of rows) {
    // Exclude unrelated products and ranges spanning several different models.
    const model = models.find(m => m.type === 'image' && m.maker + ' ' + m.name === text(cell))
    if (!model) continue
    quotes.push({ model: model.id, provider: model.maker, usd: dollars(text(price), image),
      resolution: '~1 MP', mode: '', unit: 'image', source: image })
  }
  check(quotes.length, image, 'No catalogue models matched the comparison table.')
  return quotes
}

export function parseCompetitors(pages, date, models) {
  function page(source) {
    const html = pages.get(source)
    check(typeof html === 'string' && html.length, source, 'Empty response.')
    return html.replace(/<(script|style)\b[^>]*>.*?<\/\1>/gs, '').replace(/<!--.*?-->/gs, '')
  }
  const names = modelNames(page(pricing), models)
  const listings = platformPrices(page(platform), names, models)
  checkOverview(page(overview), listings)
  for (const source of [kling, seedance]) resolutionPrices(page(source), source, listings)
  const quotes = [...listings.values()].flatMap(entry => entry.quotes).concat(imagePrices(page(image), models))
  return quotes.filter(q => !q.expires || date <= q.expires).map(quote => {
    const model = models.find(m => m.id === quote.model)
    const sizes = model.inputs.find(i => i.name === 'resolution')?.values
    const resolution = sizes?.find(size => size.toLowerCase() === quote.resolution.toLowerCase()) ?? quote.resolution
    return { ...quote, resolution, date }
  })
}
