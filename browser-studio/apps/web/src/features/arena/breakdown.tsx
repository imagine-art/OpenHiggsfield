import { LinkButton, Segments } from '@openhiggsfield/ui';
import { useState } from 'react';
import { criteria, type Pick, type Round, type Track } from './ledger.ts';

type Model = { key: string; name: string; rating: number };
type Tally = { wins: number; games: number };
type Metric = 'waitMs' | 'estimateMicros';

const median = (samples: number[]) => {
  const sorted = samples.toSorted((a,b) => a-b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};
const cost = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });

function Performance({ models, samples }: {
  models: Model[]; samples: Map<string, Record<Metric, number[]>>;
}) {
  const [metric, select] = useState<Metric>('waitMs');
  const [scale, setScale] = useState<'linear' | 'log'>('linear');
  const priced = models.some(m => samples.get(m.key)?.estimateMicros.length);
  const mode = priced ? metric : 'waitMs';
  const rows = models.flatMap(m => {
    const values = samples.get(m.key)?.[mode];
    return values?.length ? [{ ...m, value: median(values) }] : [];
  });
  if (!rows.length) return null;
  const size = (value: number) => scale === 'linear' ? value : Math.log1p(value);
  const max = Math.max(...rows.map(m => size(m.value)));
  return <section className="stack arena-breakdown">
    <div className="row between wrap">
      <h3>Score and {mode === 'waitMs' ? 'wait time' : 'estimated cost'}</h3>
      <div className="row wrap">
        {priced && <Segments label="Model measure" value={mode} options={[[ 'waitMs', 'Time' ], [ 'estimateMicros', 'Cost' ]]} onChange={select}/>}
        <Segments label="Bar scale" value={scale} options={[[ 'linear', 'Linear' ], [ 'log', 'Log' ]]} onChange={setScale}/>
      </div>
    </div>
    <p className="small dim">{mode === 'waitMs' ?
      'Median time from request to saving a result here. Includes queues and rendering.' :
      'Median of your price estimates when you sent the requests. Actual charges may differ.'}</p>
    {rows.map(m => {
      const label = mode === 'waitMs' ? (m.value / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' s' : cost.format(m.value / 1e6);
      return <div className="arena-measure" key={m.key}>
        <span>{m.name} · {Math.round(m.rating)}</span>
        <meter aria-label={m.name + ' ' + label} min={0} max={max || 1} value={size(m.value)}/>
        <strong>{label}</strong>
      </div>;
    })}
    {!priced && <div><LinkButton size="small" href="#/gpu">Set price estimates for future requests</LinkButton></div>}
  </section>;
}

// Only completed votes in the active ranking contribute to these comparisons.
// Each table uses one row per model so a long list never creates more columns.
export function Breakdown({ track, rounds, models }: { track: Track; rounds: Round[]; models: Model[] }) {
  const [against, choose] = useState('');
  const matchups = new Map<string, Map<string, Tally>>();
  const details = new Map<string, Map<string, Tally>>();
  const samples = new Map<string, Record<Metric, number[]>>();
  function count(group: Map<string, Map<string, Tally>>, row: string, column: string, i: number, pick: Pick) {
    const record = group.get(row) ?? new Map<string, Tally>();
    const score = record.get(column) ?? { wins: 0, games: 0 };
    record.set(column, { wins: score.wins + Number(i === pick), games: score.games + 1 });
    group.set(row, record);
  }
  for (const round of rounds) {
    const ballot = round.ballot;
    if (!ballot) continue;
    round.sides.forEach((side, i) => {
      count(matchups, side.key, round.sides[i ? 0 : 1].key, i, ballot.pick);
      for (const criterion of criteria[track]) {
        const pick = ballot.judgments?.[criterion];
        if (pick !== undefined) count(details, side.key, criterion, i, pick);
      }
      const values: Record<Metric, number[]> = samples.get(side.key) ?? { waitMs: [], estimateMicros: [] };
      if (side.waitMs !== undefined) values.waitMs.push(side.waitMs);
      if (side.estimateMicros !== undefined) values.estimateMicros.push(side.estimateMicros);
      samples.set(side.key, values);
    });
  }
  const opponents = models.filter(m => matchups.has(m.key));
  const selected = opponents.find(m => m.key === against) ?? opponents[0];
  if (!selected) return null;
  const judged = criteria[track].filter(key => models.some(m => details.get(m.key)?.has(key)));
  const percent = ({ wins, games }: Tally) => Math.round(100 * wins / games) + '%';
  return <>
    {judged.length > 0 && <section className="stack arena-breakdown">
      <h3>What each model did well</h3>
      <p className="small dim">Win rates from your optional ratings. A dash means you haven’t rated that detail.</p>
      <div className="arena-matrix" tabIndex={0} role="region" aria-label="Win rates by detail">
        <table><thead><tr><th scope="col">Model</th>{judged.map(key => <th scope="col" key={key}>{key}</th>)}</tr></thead>
          <tbody>{models.filter(m => details.has(m.key)).map(m => <tr key={m.key}>
            <th scope="row">{m.name}</th>
            {judged.map(key => {
              const score = details.get(m.key)?.get(key);
              return <td key={key}>{score ? percent(score) : '—'}</td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
    </section>}
    <section className="stack arena-breakdown">
      <div className="row wrap between">
        <h3>Head to head</h3>
        <select className="input" aria-label="Show wins against" value={selected.key} onChange={e => choose(e.target.value)}>
          {opponents.map(m => <option value={m.key} key={m.key}>Against {m.name}</option>)}
        </select>
      </div>
      {opponents.map(model => {
        const tally = matchups.get(model.key)?.get(selected.key);
        return tally && <div className="arena-measure" key={model.key}>
          <span>{model.name}</span>
          <meter aria-label={'Wins for ' + model.name + ' against ' + selected.name} min={0} max={tally.games} value={tally.wins}/>
          <strong>{tally.wins} of {tally.games} · {percent(tally)}</strong>
        </div>;
      })}
    </section>
    <Performance samples={samples} models={models}/>
  </>;
}
