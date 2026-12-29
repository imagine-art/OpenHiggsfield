import { live } from '@openhiggsfield/studio-core';
import saved from '../data/rates.json';

export const liveRates = live(saved);
export const hasLiveRates = () => liveRates.get() !== saved;
let current: Promise<boolean> | undefined;
let updated = 0;

/** Refresh public data only. Retain each third party's own conditions and reading date. */
export function refreshRates(): Promise<boolean> {
  if (current) return current;
  if (Date.now() - updated < 5 * 60_000) return Promise.resolve(true);
  current = (async () => {
    try {
      const { fetchCatalog, withRates } = await import('../../../../scripts/rates/imagineart-rates.mjs');
      const catalog = await fetchCatalog((url, options) => fetch(url, {...options, referrerPolicy:'no-referrer'}));
      const other = saved.models.flatMap(m => m.providers.filter(p => p.provider !== 'ImagineArt')
        .map(p => ({...p, model:m.id})));
      const result = withRates(catalog, other);
      liveRates.set({...result, sources:saved.sources});
      updated = Date.now();
      return true;
    } catch {
      // Never mix a partial catalogue with prices from a different refresh.
      return false;
    } finally { current = undefined; }
  })();
  return current;
}
