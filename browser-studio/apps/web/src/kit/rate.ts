import { liveRates } from './live-rates.ts';

interface PublishedRate {
  provider: string;
  usd: number;
  unit: string;
  resolution: string;
  mode: string;
  source: string;
  date: string;
  link?: string;
  note?: string;
  approximate?: boolean;
  expires?: string;
}

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 12,
});
export const dollars = (amount: number) => currency.format(amount);
export const normalizeName = (value: string) => value.toLowerCase().replace(/[\s_-]+/g, '');
export const isOfficial = (provider: string) => normalizeName(provider) === 'imagineart';

function prepareOffer(rate: PublishedRate) {
  const { resolution, mode, provider, unit, usd, note, approximate } = rate;
  const settings = [resolution, mode].filter(Boolean).join(' · ');
  const label = settings || (isOfficial(provider) ? 'Flat rate' : 'Settings not listed');
  return {
    provider, usd, unit, approximate, url: rate.link || rate.source, date: rate.date,
    condition: note ? label + ' · ' + note : label,
    // A converted estimate or a missing setting cannot establish a winner.
    match: !approximate && settings ? JSON.stringify([unit, resolution.toLowerCase(), mode.toLowerCase()]) : undefined,
    billsReferences: mode === 'Output + reference seconds',
  };
}

function prepareModel(model: ReturnType<typeof liveRates.get>['models'][number], today: string) {
  const { id, name, maker, kind, unit, since, inputs } = model;
  const duration = inputs.find(field => field.name === 'duration');
  const measured = inputs.find(field => field.measure && field.required)?.measure;
  const references = inputs.find(field => field.name === 'reference_video_urls')?.measure;
  const offers = model.providers
    .filter((rate: PublishedRate) => !rate.expires || rate.expires > today)
    .map(prepareOffer);
  return { id, name, maker, kind, unit, since, duration, measured, references, offers };
}
export type RateModel = ReturnType<typeof prepareModel>;
export function prepareRates(snapshot: ReturnType<typeof liveRates.get>) {
  const today = new Date().toISOString().slice(0, 10);
  return snapshot.models.filter(model => !model.deprecated_at)
    .map(model => prepareModel(model, today)).filter(model => model.offers.length);
}

/** The picker shows an example at explicitly listed settings. A job's selected settings may cost more. */
export function rateLabel(model: string, provider = 'ImagineArt', kind?: string): string | undefined {
  const name = normalizeName(model);
  const service = normalizeName(provider);
  const matches = liveRates.get().models.filter(rate => !rate.deprecated_at && (!kind || rate.kind === kind)
    && (normalizeName(rate.id) === name || normalizeName(rate.name) === name));
  if (matches.length !== 1) return;
  const rate = prepareModel(matches[0]!, new Date().toISOString().slice(0, 10));
  const offers = rate.offers.filter(offer => normalizeName(offer.provider) === service);
  const first = offers.sort((a, b) => a.usd - b.usd)[0];
  if (!first) return;
  const prefix = first.approximate ? 'About ' : offers.length > 1 ? 'From ' : '';
  return `${prefix}${dollars(first.usd)} / ${first.unit} · ${first.condition}`;
}
