import { dollars, isOfficial, normalizeName, type RateModel } from '../../kit/rate.ts';

export const kinds: Record<string, string> = {
  video: 'Video', image: 'Images', edit: 'Image editing', avatar: 'Talking avatars',
  enhance: 'Image enhancement', upscale: 'Video upscaling',
};
export type Order = 'price' | 'savings' | 'newest';

/** The match key includes unit, resolution and mode. A flat clip rate can never beat a per-second rate. */
export function compare(model: RateModel) {
  const offers = model.offers.map(offer => {
    const peers = offer.match
      ? model.offers.filter(other => other.match === offer.match && other.provider !== offer.provider)
      : [];
    const cheapest = peers.length > 0 && peers.every(other => other.usd >= offer.usd);
    const highest = Math.max(offer.usd, ...peers.map(other => other.usd));
    const savings = cheapest && highest > 0 ? (highest - offer.usd) / highest : 0;
    return { ...offer, cheapest, savings };
  }).sort((a, b) => Number(isOfficial(b.provider)) - Number(isOfficial(a.provider))
    || a.usd - b.usd || a.provider.localeCompare(b.provider));
  return {
    ...model, offers,
    price: Math.min(...offers.filter(o => o.unit === model.unit && !o.approximate).map(o => o.usd)),
    savings: Math.max(...offers.map(offer => offer.savings)),
    search: normalizeName([model.id, model.name, model.maker,
      ...offers.flatMap(offer => [offer.provider, offer.condition])].join(' ')),
  };
}
export type Comparison = ReturnType<typeof compare>;

export function groupRates(catalog: Comparison[], kind: string, query: string, order: Order) {
  const search = normalizeName(query);
  const groups = new Map<string, Comparison[]>();
  for (const model of catalog) {
    if ((kind && model.kind !== kind) || !model.search.includes(search)) continue;
    const label = `${kinds[model.kind] ?? model.kind} · per ${model.unit}`;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(model);
  }
  for (const models of groups.values()) {
    models.sort((a, b) => {
      if (order === 'savings' && a.savings !== b.savings) return b.savings - a.savings;
      if (order === 'newest' && a.since !== b.since) return (b.since ?? '').localeCompare(a.since ?? '');
      return a.price - b.price || a.name.localeCompare(b.name);
    });
  }
  return [...groups];
}

export function positiveCount(value: string) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

/** Only the ImagineArt catalog specifies the allowed clip lengths. */
export function lengthHint(model: RateModel, seconds: number, references: number) {
  const choices = model.duration?.values;
  if (choices?.length && !choices.includes(String(seconds))) {
    return choices.length === Number(choices.at(-1)) - Number(choices[0]) + 1
      ? `Choose ${choices[0]}–${choices.at(-1)} s` : `Choose ${choices.join(' or ')} s`;
  }
  const limit = model.duration ?? model.measured;
  if (limit?.min != null && limit.max != null && (seconds < limit.min || seconds > limit.max)) {
    return `Choose ${limit.min}–${limit.max} s`;
  }
  const ref = model.references;
  if (references > 0 && ref && (references < ref.min || references > ref.max)) {
    return `Use ${ref.min}–${ref.max} s of references`;
  }
}

export interface Batch { count?: number; seconds?: number; references?: number }

export function estimate(model: Comparison, offer: Comparison['offers'][number], batch: Batch) {
  const { count, seconds, references } = batch;
  if (!count) return '—';
  let units = count;
  if (offer.unit === 'second') {
    const extra = offer.billsReferences ? references : 0;
    if (!seconds || extra == null) return '—';
    const hint = isOfficial(offer.provider) && lengthHint(model, seconds, extra);
    if (hint) return hint;
    units *= seconds + extra;
  }
  if (!Number.isSafeInteger(units)) return '—';
  return (offer.approximate ? '≈ ' : '') + dollars(offer.usd * units);
}


function cell(value: string | number) {
  const text = String(value);
  // A provider's name or note can start with a spreadsheet formula marker.
  const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function ratesCsv(groups: [string, Comparison[]][], batch: Batch) {
  const rows: (string | number)[][] = [[
    'Model', 'Provider', 'Settings', 'USD per unit', 'Unit', 'Quantity', 'Seconds per clip',
    'Billed reference seconds per clip', 'Estimate', 'Rate date', 'Source',
  ]];
  for (const [, models] of groups) {
    for (const model of models) {
      for (const offer of model.offers) {
        const timed = offer.unit === 'second';
        rows.push([model.name, offer.provider, offer.condition, offer.usd, offer.unit, batch.count ?? '',
          timed ? batch.seconds ?? '' : '', timed && offer.billsReferences ? batch.references ?? '' : '',
          estimate(model, offer, batch), offer.date, offer.url]);
      }
    }
  }
  return rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
