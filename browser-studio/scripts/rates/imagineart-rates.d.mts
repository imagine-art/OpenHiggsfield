import type saved from '../../apps/web/src/data/rates.json';
type Catalog = typeof saved;
export function fetchCatalog(fetchFn?: typeof fetch): Promise<Omit<Catalog, 'sources'>>;
export function withRates(catalog: Omit<Catalog, 'sources'>, comparisons: unknown[]): Omit<Catalog, 'sources'>;
