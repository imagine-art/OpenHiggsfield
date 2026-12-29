import type { GenerateRequest } from '@openhiggsfield/contracts';
import { live } from '@openhiggsfield/studio-core';
import { useEffect, useState } from 'react';
import saved from '../data/imagine-costs.json';
import { lengthOfMedia } from './duration.ts';
import { useLive } from './live.ts';

interface Factor { default?: number | string; values?: Record<string, number> }
interface Price { base: number; formula?: string; factors?: Record<string, Factor> }
interface Rates {
  costs: Record<string, Record<string, Price>>;
  usd?: number;
  taken: string;
  offline: boolean;
}
const rates = live<Rates>({ costs: saved.costs, usd: saved.rate.usd_per_credit, taken: saved.taken, offline: true });
const seconds = new WeakMap<Blob, number>();

// Both public endpoints work without a key. Never send request fields or files.
async function read(url: string) {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return;
  const result = await response.json();
  if (result?.status === 'success') return result.data;
}

/** Only a user-initiated refresh contacts ImagineArt. Keep the dated prices if offline. */
export async function refreshImagineRates(): Promise<boolean> {
  const [listed, credit] = await Promise.allSettled([read(saved.source), read(saved.rateSource)]);
  const costs = listed.status === 'fulfilled' ? listed.value : undefined;
  const rate = credit.status === 'fulfilled' ? credit.value : undefined;
  if (!costs?.['image/generate'] || !costs?.['video/generate']) return false;
  const usd = rate?.usd_per_credit;
  rates.set({ costs, usd: Number.isFinite(usd) && usd > 0 ? usd : undefined, taken: new Date().toISOString().slice(0, 10), offline: false });
  return true;
}

/** Match the provider's choice fields. Only an omitted input may take the API default. */
function factor(request: GenerateRequest, price: Price, key: 'resolution' | 'duration' | 'scale') {
  const field = price.factors?.[key];
  if (!field) return;
  const choice = key === 'scale' ? request.model.extras.find(c => c.key === key) : request.model[key];
  const selected = key === 'scale' ? request.extras?.scale : request[key];
  if (selected !== undefined && (choice?.key !== key || !choice.values.includes(selected))) return;
  const value = selected ?? field.default;
  if (value == null) return;
  const multiplier = field.values ? field.values[value] : key === 'duration' ? Number(value) : undefined;
  if (typeof multiplier === 'number' && Number.isFinite(multiplier) && multiplier > 0) return multiplier;
}

const credits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 7 });
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 10 });

/** Total for the batch at the selected settings. Never execute a remote formula as code. */
export function imagineQuote(request: GenerateRequest, count: number): string | undefined {
  const { model } = request;
  if (model.provider !== 'imagineart' || !Number.isSafeInteger(count) || count < 1) return;
  const { costs, usd, taken, offline } = rates.get();
  const price = costs[model.output + '/generate']?.[model.id];
  if (!price || !Number.isFinite(price.base) || price.base < 0) return;
  const stamp = (count > 1 ? ' for ' + count + ' requests' : '') + ' · ' + (offline ? 'Saved rates ' : 'Rates ') + taken;
  const amount = (total: number) => credits.format(total) + (total === 1 ? ' credit' : ' credits') +
    (usd === undefined ? '' : ' (' + dollars.format(total * usd) + ')');
  let unit = price.base * count;
  if (unit === 0) return amount(0) + stamp;
  if (price.formula === undefined) return price.factors ? undefined : amount(unit) + stamp;
  if (typeof price.formula !== 'string') return;
  const terms = price.formula.replace(/\s/g, '').split('*');
  if (terms.shift() !== 'base') return;
  for (const [i, term] of terms.entries()) {
    if (term === 'resolution' || term === 'duration' || term === 'scale') {
      const multiplier = factor(request, price, term);
      if (multiplier === undefined) return;
      unit *= multiplier;
    } else if (term === '(duration+reference_video_urls)' && i === terms.length - 1) {
      const duration = factor(request, price, 'duration');
      if (!duration || !price.factors?.reference_video_urls) return;
      const extra = request.video ? seconds.get(request.video.blob) : price.factors.reference_video_urls.default;
      if (extra === undefined) return amount(unit * duration) + ' + ' + amount(unit) + ' per reference video second' + stamp;
      if (typeof extra !== 'number' || !Number.isFinite(extra) || extra < 0) return;
      unit *= duration + extra;
    } else if ((term === 'audio_url' || term === 'video_url' || term === 'draft_length') && i === terms.length - 1) {
      if (!price.factors?.[term]) return;
      const source = term === 'audio_url' ? 'audio' : term === 'video_url' ? 'video' : 'draft';
      // The trim and draft tools supply their selection in seconds. The API
      // takes only the file or draft ID, and measures it on the server.
      if (!model.duration && request.duration) {
        const requested = Number(request.duration);
        if (Number.isFinite(requested) && requested > 0) return 'Estimate ' + amount(unit * requested) + stamp;
      }
      const blob = source === 'draft' ? undefined : request[source]?.blob;
      const length = blob && seconds.get(blob);
      if (!length) return amount(unit) + ' per second of ' + source + stamp;
      unit *= length;
    } else return;
  }
  return Number.isFinite(unit) ? amount(unit) + stamp : undefined;
}

/** React preview and the synchronous confirmation share the same prices and measurements. */
export function useImagineQuote(request: GenerateRequest | undefined, count: number): string | undefined {
  const current = useLive(rates);
  const [, redraw] = useState(0);
  const model = request?.model.provider === 'imagineart' ? request.model : undefined;
  const factors = model && current.costs[model.output + '/generate']?.[model.id]?.factors;
  const kind = factors?.audio_url ? 'audio' : factors?.video_url || factors?.reference_video_urls ? 'video' : undefined;
  const blob = kind && request?.[kind]?.blob;
  useEffect(() => {
    if (!kind || !blob || seconds.has(blob)) return;
    let active = true;
    void lengthOfMedia(blob, kind).then(length => {
      // No published rounding rule for fractional lengths. Keep the unit rate.
      if (active && Number.isSafeInteger(length) && length > 0) {
        seconds.set(blob, length);
        redraw(n => n + 1);
      }
    }).catch(() => { /* Keep the per-second price when the browser cannot decode this file. */ });
    return () => { active = false; };
  }, [kind, blob]);
  return request && imagineQuote(request, count);
}
