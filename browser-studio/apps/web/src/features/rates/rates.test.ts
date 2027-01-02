import { expect, it } from 'vitest';
import { compare, groupRates, ratesCsv } from './rates.ts';

it('exports matching offers with the same totals and safe spreadsheet cells', () => {
  const offer = { provider: 'Example', usd: 0.25, unit: 'second', condition: 'HD, "wide"',
    url: 'https://example.org', date: '2026-01-01', billsReferences: true, approximate: false, match: undefined };
  const model = compare({ id: 'one', name: '=Test', kind: 'video', maker: 'Maker', unit: 'second',
    since: '2026-01-01', measured: undefined, duration: undefined, references: undefined, offers: [offer] });
  const groups = groupRates([model], 'video', 'example', 'price');
  const csv = ratesCsv(groups, { count: 2, seconds: 3, references: 1 });
  expect(csv).toContain('"\'=Test","Example","HD, ""wide""');
  expect(csv).toContain('"0.25","second","2","3","1","$2.00"');
  expect(ratesCsv([], { count: 1 }).split('\r\n')).toHaveLength(2);
});
