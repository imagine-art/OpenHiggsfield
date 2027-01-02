// A common workload per comparison. Job review still uses the chosen model and settings.
export const rateExample = 'Nano Banana Pro · 1K image · Dec 2026';
export const videoRateExample = 'Kling 2.6 Pro · per second without audio · Dec 2026';
type Rate = { id: 'fal' | 'replicate' | 'openrouter' | 'imagineart'; usd: number; url: string };

function sortedRates(rates: Rate[]) {
  const fal = rates.find(row => row.id === 'fal')!;
  return rates.sort((a, b) => a.usd - b.usd).map(row => ({
    ...row,
    price: (row.id === 'openrouter' ? '≈ $' : '$') + row.usd,
    saving: row.usd < fal.usd ? Math.round((1 - row.usd / fal.usd) * 100) : 0,
  }));
}
export const providerRates = sortedRates([
  { id: 'fal', usd: 0.15, url: 'https://fal.ai/nano-banana-pro' },
  { id: 'replicate', usd: 0.15, url: 'https://replicate.com/google/nano-banana-pro' },
  { id: 'openrouter', usd: 0.1344, url: 'https://openrouter.ai/blog/insights/image-generation-models-compared/' },
  { id: 'imagineart', usd: 0.09, url: 'https://www.imagine.art/api' },
]);
export const videoRates = sortedRates([
  { id: 'fal', usd: 0.07, url: 'https://fal.ai/models/fal-ai/kling-video/v2.6/pro/text-to-video' },
  { id: 'replicate', usd: 0.07, url: 'https://replicate.com/kwaivgi/kling-v2.6' },
  { id: 'imagineart', usd: 0.042, url: 'https://www.imagine.art/api' },
]);
