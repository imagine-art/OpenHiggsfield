import { LOCAL_MODELS } from '@openhiggsfield/providers';
import { Badge, Button, Empty, Field, LinkButton, SearchBox } from '@openhiggsfield/ui';
import { ArrowUpRight, Calculator, Monitor } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { localImagine } from '../../kit/imagine-access.ts';
import { useLive } from '../../kit/live.ts';
import { liveRates, refreshRates } from '../../kit/live-rates.ts';
import { dollars, isOfficial, normalizeName, prepareRates } from '../../kit/rate.ts';
import { compare, groupRates, kinds, lengthHint, positiveCount, type Comparison, type Order } from './rates.ts';
import './rates.css';

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
});
const sourceNames: Record<string, string> = {
  '/v1/models': 'Model catalog', '/v1/cost': 'Model costs', '/v1/cost/rate': 'Credit value',
  '/pricing': 'Provider comparisons', '/api': 'ImagineArt API', '/api/pricing': 'Published rates',
  '/api/image': 'Image comparisons', '/api/models/kling': 'Kling', '/api/models/seedance': 'Seedance',
};

interface Batch { count?: number; seconds?: number; references?: number }

function estimate(model: Comparison, offer: Comparison['offers'][number], batch: Batch) {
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

function ModelRates({ model, batch }: { model: Comparison; batch: Batch }) {
  const local = LOCAL_MODELS.find(option => normalizeName(option.name) === normalizeName(model.name));
  return <article className="rate-model">
    <header>
      <h3>{model.name}</h3>
      <p className="dim">{model.maker}</p>
      {model.since && <p className="small dim">Added {date(model.since)}</p>}
    </header>
    <ul>
      {model.offers.map((offer, i) => <li key={i} className="rate-offer">
        <div className="row wrap">
          <a className="rate-link" href={offer.url} target="_blank" rel="noreferrer">
            {offer.provider}<ArrowUpRight size={13} aria-hidden />
          </a>
          {isOfficial(offer.provider) && <Badge tone="soft">Official</Badge>}
          {offer.cheapest && <Badge>Cheapest</Badge>}
        </div>
        <div>
          {offer.approximate && 'About '}<strong>{dollars(offer.usd)}</strong> / {offer.unit}
          <p className="dim small">{offer.condition}</p>
        </div>
        <div className="rate-total">
          <span className="small dim">Estimate</span>
          <strong>{estimate(model, offer, batch)}</strong>
          {offer.savings > 0 && <span className="small">
            {offer.savings.toLocaleString('en-US', { style: 'percent', maximumFractionDigits: 1 })} less
          </span>}
        </div>
      </li>)}
      {local && <li className="rate-local row wrap">
        <Monitor size={16} aria-hidden /> Free on your computer
        <LinkButton href="#/sources" size="small">Set up {local.name}</LinkButton>
      </li>}
    </ul>
  </article>;
}

function RateBrowser({ query }: PageProps) {
  const snapshot = useLive(liveRates);
  const [refresh, setRefresh] = useState<'saved'|'checking'|'fresh'|'failed'>('saved');
  const update = async () => {
    setRefresh('checking');
    setRefresh(await refreshRates() ? 'fresh' : 'failed');
  };
  const catalog = useMemo(() => prepareRates(snapshot).map(compare), [snapshot]);
  const filters = Object.entries(kinds).filter(([key]) => catalog.some(model => model.kind === key));
  const comparisonDates = new Set<string>();
  for (const { offers } of catalog) for (const offer of offers) {
    if (!isOfficial(offer.provider)) comparisonDates.add(offer.date);
  }
  const [kind, setKind] = useState(filters.find(([value]) => value === query.get('kind'))?.[0] ?? '');
  const [search, setSearch] = useState(query.get('q') ?? '');
  const [order, setOrder] = useState<Order>('price');
  const [quantity, setQuantity] = useState('10');
  const [duration, setDuration] = useState('8');
  const [referenceSeconds, setReferenceSeconds] = useState('0');
  const groups = groupRates(catalog, kind, search, order);
  const count = positiveCount(quantity);
  const seconds = positiveCount(duration);
  const timed = groups.some(([, models]) => models.some(m => m.offers.some(o => o.unit === 'second')));
  const hasReferences = groups.some(([, models]) => models.some(m => m.offers.some(o => o.billsReferences)));
  const references = !hasReferences || referenceSeconds === '0' ? 0 : positiveCount(referenceSeconds);
  const valid = count && (!timed || (seconds && references != null && Number.isSafeInteger(count * (seconds + references))));

  return <div className="page rate-page">
    <div className="page-head">
      <div>
        <h1 className="display page-title">Models and <span className="title-lime">rates</span></h1>
        <p>Compare public prices in US dollars and estimate what your project will cost.</p>
      </div>
      <div className="row wrap">
        <Button disabled={refresh === 'checking'} onClick={() => void update()}>Refresh rates</Button>
        <LinkButton href="https://platform.imagine.art/">Get your API key <ArrowUpRight size={16} aria-hidden /></LinkButton>
        {localImagine() ? <LinkButton href="#/sources" tone="lime">Choose a model</LinkButton>
          : <LinkButton href="https://github.com/imagine-art/OpenHiggsfield/releases/latest" tone="lime">
          Open the app to use your key <ArrowUpRight size={16} aria-hidden />
        </LinkButton>}
      </div>
    </div>
    <p className="dim" role="status">
      {refresh === 'saved' ? 'Published prices' : refresh === 'checking' ? 'Checking ImagineArt prices…' : refresh === 'fresh' ? 'ImagineArt prices updated' : 'Couldn’t refresh ImagineArt. Showing saved prices'}
      {' · '}{date(snapshot.date)}
    </p>
    <div className="rate-tools">
      <SearchBox label="Find a model, provider or setting" value={search} onChange={setSearch} />
      <select className="input" aria-label="Type of work" value={kind} onChange={e => setKind(e.target.value)}>
        <option value="">All types</option>
        {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select className="input" aria-label="Sort models" value={order} onChange={e => setOrder(e.target.value as Order)}>
        <option value="price">Price · lowest first</option>
        <option value="savings">Savings · highest first</option>
        <option value="newest">Newest first</option>
      </select>
    </div>
    {groups.length > 0 ? <>
      <section className={'panel rate-calculator' + (hasReferences ? ' rate-references' : '')} aria-label="Cost calculator">
        <div>
          <h2 className="row"><Calculator size={18} aria-hidden /> Cost calculator</h2>
          <p className={valid ? 'dim' : 'bad-text'} role="status">
            {valid ? timed
              ? `${count} ${count === 1 ? 'clip' : 'clips'} of ${seconds} ${seconds === 1 ? 'second' : 'seconds'} each`
              : 'Each estimate covers the full quantity.'
            : 'Use whole numbers. Set the quantity and clip length to at least one.'}
          </p>
        </div>
        <Field label="Quantity">
          <input className="input" type="number" inputMode="numeric" min="1" step="1"
            value={quantity} aria-invalid={!count} onChange={e => setQuantity(e.target.value)} />
        </Field>
        {timed && <Field label="Seconds per clip">
          <input className="input" type="number" inputMode="numeric" min="1" step="1"
            value={duration} aria-invalid={!seconds} onChange={e => setDuration(e.target.value)} />
        </Field>}
        {hasReferences && <Field label="Reference seconds per clip">
          <input className="input" type="number" inputMode="numeric" min="0" step="1"
            value={referenceSeconds} aria-invalid={references == null} onChange={e => setReferenceSeconds(e.target.value)} />
        </Field>}
      </section>
      <p className="rate-help dim">
        {timed && 'Seconds apply only to per-second prices. '}
        {hasReferences && 'Only rates marked “Output + reference seconds” include the reference video length. '}
        {order === 'price' && 'Models start with the lowest published rate in each group. '}
        Savings compare the lowest and highest rates for the same model and settings.
        {' '}Check supported lengths and any extra charges on the provider’s page.
      </p>
      {groups.map(([label, models]) => <section className="rate-group" key={label}>
        <div className="section-head"><h2>{label}</h2><span className="dim">{models.length} {models.length === 1 ? 'model' : 'models'}</span></div>
        {models.map(model => <ModelRates key={model.id} model={model} batch={{ count, seconds, references }} />)}
      </section>)}
    </> : <Empty title="No matching rates" action={<Button onClick={() => { setSearch(''); setKind(''); }}>Show all rates</Button>}>
      Try another model name or clear the filters.
    </Empty>}
    <div className="rate-sources stack">
      <p>Prices read from the providers’ public pages on {date(snapshot.date)}.
        {[...comparisonDates].some(read => read !== snapshot.date) && <> Other providers’ rates were read on {[...comparisonDates].map(date).join(' and ')}.</>}
        {' '}ImagineArt makes this software.
      </p>
      <div className="row wrap">
        {snapshot.sources.map(url => <a className="rate-link" key={url} href={url} target="_blank" rel="noreferrer">
          {sourceNames[new URL(url).pathname] ?? new URL(url).hostname} <ArrowUpRight size={13} aria-hidden />
        </a>)}
      </div>
    </div>
  </div>;
}

export default function Rates(props: PageProps) {
  return <RateBrowser key={props.query.toString()} {...props} />;
}
