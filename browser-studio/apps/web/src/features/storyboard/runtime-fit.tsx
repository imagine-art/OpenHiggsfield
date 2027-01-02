import type { Shot } from '@openhiggsfield/contracts';
import { Button, toast } from '@openhiggsfield/ui';
import { useMemo, useState } from 'react';
import { seconds } from './beat-cuts.tsx';
import {
  fitRuntime,
  MAX_SHOT_SEC,
  MIN_SHOT_SEC,
  parseRuntimeInput,
  RUNTIME_PRESETS,
} from './runtime.ts';

const MAX_BOARD_FRAMES = 8;

export interface RuntimeFitProps {
  shots: Shot[];
  apply: (lengths: number[]) => void;
}

function formatDelta(delta: number) {
  const change = seconds(delta);
  if (change === '0') return 'same';
  return (delta > 0 ? '+' : '') + change + 's';
}

export function RuntimeFit({ shots, apply }: RuntimeFitProps) {
  const [rawTarget, setRawTarget] = useState('30');
  const durations = useMemo(() => shots.map(shot => shot.durationSec), [shots]);
  const parsed = useMemo(() => parseRuntimeInput(rawTarget), [rawTarget]);
  const result = useMemo(
    () => fitRuntime(durations, parsed.valid ? parsed.value : Number.NaN),
    [durations, parsed],
  );

  if (!shots.length) return null;

  const activePreset = parsed.valid && (RUNTIME_PRESETS as readonly number[]).includes(parsed.value)
    ? parsed.value
    : null;

  let note = '';
  if (!parsed.valid) {
    note = parsed.reason === 'non-integer'
      ? 'Enter a whole number of seconds (for example, 15 or 30).'
      : 'Enter a target runtime of at least 1 second.';
  } else if (result.status === 'too-long') {
    const needed = result.shotDeltaNeeded;
    const totalNeeded = shots.length + needed;
    const hint = totalNeeded <= MAX_BOARD_FRAMES
      ? `Add ${needed} more ${needed === 1 ? 'frame' : 'frames'} to reach ${result.requestedTarget}s.`
      : `Storyboard supports up to ${MAX_BOARD_FRAMES} frames (${MAX_BOARD_FRAMES * MAX_SHOT_SEC}s max).`;
    note = `${shots.length} ${shots.length === 1 ? 'shot' : 'shots'} can run ${result.minTotal}s–${result.maxTotal}s (${MIN_SHOT_SEC}s–${MAX_SHOT_SEC}s each). Closest fit is ${result.effectiveTarget}s. ${hint}`;
  } else if (result.status === 'too-short') {
    const toRemove = -result.shotDeltaNeeded;
    const hint = toRemove > 0
      ? `Remove ${toRemove} ${toRemove === 1 ? 'frame' : 'frames'} to reach ${result.requestedTarget}s.`
      : `Each shot needs at least ${MIN_SHOT_SEC}s.`;
    note = `${shots.length} ${shots.length === 1 ? 'shot' : 'shots'} need at least ${result.minTotal}s (${MIN_SHOT_SEC}s each). Closest fit is ${result.effectiveTarget}s. ${hint}`;
  } else if (result.clampedCount > 0) {
    note = `Kept every shot within ${MIN_SHOT_SEC}s–${MAX_SHOT_SEC}s and redistributed the difference across the other shots.`;
  }

  const canApply = parsed.valid && result.status !== 'invalid' && result.status !== 'empty' && result.changed;

  function onApply() {
    if (!canApply) return;
    apply(result.lengths);
    toast(`Fitted ${shots.length} ${shots.length === 1 ? 'shot' : 'shots'} to ${result.effectiveTarget}s. Undo restores the previous timing.`);
  }

  return (
    <section className="story-runtime" aria-label="Fit storyboard to a target runtime">
      <div className="story-runtime-head">
        <div>
          <h3>Fit to runtime</h3>
          <p className="dim small">
            Scale shot lengths proportionally to hit a target length ({MIN_SHOT_SEC}s–{MAX_SHOT_SEC}s per shot).
          </p>
        </div>
        <div className="story-runtime-totals" aria-live="polite">
          <span>Current <strong>{seconds(result.currentTotal)}s</strong></span>
          <span className="dim" aria-hidden="true">→</span>
          <span>
            {result.reachable ? 'Target' : 'Closest'}{' '}
            <strong>{parsed.valid ? `${result.effectiveTarget}s` : '—'}</strong>
          </span>
        </div>
      </div>

      <div className="story-runtime-controls">
        <div className="row wrap" role="group" aria-label="Target runtime presets">
          {RUNTIME_PRESETS.map(sec => (
            <button
              key={sec}
              type="button"
              className="chip"
              aria-pressed={activePreset === sec}
              onClick={() => setRawTarget(String(sec))}
            >
              {sec}s
            </button>
          ))}
        </div>
        <label className="story-runtime-custom">
          <span className="dim small">Custom</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_BOARD_FRAMES * MAX_SHOT_SEC}
            step={1}
            className="input"
            aria-label="Custom target runtime in seconds"
            value={rawTarget}
            onChange={e => setRawTarget(e.target.value)}
          />
          <span className="dim small">s</span>
        </label>
        <Button tone="lime" size="small" disabled={!canApply} onClick={onApply}>
          {!parsed.valid
            ? 'Apply fit'
            : !result.changed
              ? `Already ${result.effectiveTarget}s`
              : result.reachable
                ? `Fit to ${result.effectiveTarget}s`
                : `Apply closest (${result.effectiveTarget}s)`}
        </Button>
      </div>

      {note && (
        <p
          className={parsed.valid && result.reachable ? 'dim small' : 'story-runtime-note'}
          role={parsed.valid && result.reachable ? 'status' : 'alert'}
        >
          {note}
        </p>
      )}

      {parsed.valid && (
        <ul className="story-runtime-preview" aria-label="Shot length preview">
          {result.shots.map(item => (
            <li key={shots[item.index]!.id} data-changed={item.delta !== 0 || undefined}>
              <span className="dim">#{item.index + 1}</span>
              <span>
                {item.previous}s → <strong>{item.next}s</strong>
              </span>
              <span className="dim">{formatDelta(item.delta)}</span>
              {item.clamped && <span className="story-runtime-cap">{item.clamped}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
