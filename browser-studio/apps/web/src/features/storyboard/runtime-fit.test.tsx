// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newShot } from '@openhiggsfield/studio-core';
import { useTimelineHistory } from '../../kit/timeline-history.tsx';
import { RuntimeFit } from './runtime-fit.tsx';

afterEach(cleanup);

function makeShots(durations: number[]) {
  return durations.map((durationSec, i) =>
    newShot({ title: `Frame ${i + 1}`, action: `Action ${i + 1}`, durationSec }),
  );
}

describe('RuntimeFit UI', () => {
  it('shows current vs target total, old vs new shot lengths, and applies preset fits', () => {
    const shots = makeShots([2, 4, 3, 3]);
    const apply = vi.fn();
    render(<RuntimeFit shots={shots} apply={apply} />);

    expect(screen.getByText('12s')).toBeTruthy();
    expect(screen.getByText('30s', { selector: 'strong' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '15s' }));
    const applyBtn = screen.getByRole('button', { name: 'Fit to 15s' });
    fireEvent.click(applyBtn);

    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith([2, 5, 4, 4]);
  });

  it('warns on impossible targets and offers closest achievable fit', () => {
    const shots = makeShots([3, 3, 3, 3]);
    const apply = vi.fn();
    render(<RuntimeFit shots={shots} apply={apply} />);

    fireEvent.click(screen.getByRole('button', { name: '60s' }));
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('48s');
    expect(alert.textContent).toContain('Add 1 more frame');

    const applyBtn = screen.getByRole('button', { name: 'Apply closest (48s)' });
    fireEvent.click(applyBtn);
    expect(apply).toHaveBeenCalledWith([12, 12, 12, 12]);
  });

  it('rounds totals and changes of shots cut on the beat', () => {
    render(<RuntimeFit shots={makeShots([2.6, 2.4, 4.8, 2.4, 2.4])} apply={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '15s' }));
    expect(screen.getByText('14.6s')).toBeTruthy();
    expect(screen.getAllByRole('listitem').map(item => item.lastElementChild!.textContent)).toEqual(['+0.4s', '+0.6s', '+0.2s', '-0.4s', '-0.4s']);
  });

  it('blocks zero, negative, and fractional custom targets with a clear message', () => {
    const shots = makeShots([3, 3, 3, 3]);
    const apply = vi.fn();
    render(<RuntimeFit shots={shots} apply={apply} />);

    const input = screen.getByLabelText('Custom target runtime in seconds');
    for (const bad of ['0', '-4', '15.5']) {
      fireEvent.change(input, { target: { value: bad } });
      expect(screen.getByRole('alert')).toBeTruthy();
      expect((screen.getByRole('button', { name: 'Apply fit' }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it('handles a single shot cleanly', () => {
    const shots = makeShots([4]);
    const apply = vi.fn();
    render(<RuntimeFit shots={shots} apply={apply} />);

    const input = screen.getByLabelText('Custom target runtime in seconds');
    fireEvent.change(input, { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fit to 9s' }));
    expect(apply).toHaveBeenCalledWith([9]);
  });

  it('applies and undoes cleanly in one history step without touching other shot fields', () => {
    function Harness() {
      const history = useTimelineHistory({ shots: makeShots([2, 4, 3, 3]) }, true);
      const { shots } = history.current;
      return (
        <div>
          <output data-testid="lengths">{shots.map(s => s.durationSec).join(',')}</output>
          <output data-testid="actions">{shots.map(s => s.action).join('|')}</output>
          <button type="button" onClick={history.undo} disabled={!history.canUndo}>Undo</button>
          <button type="button" onClick={history.redo} disabled={!history.canRedo}>Redo</button>
          <RuntimeFit
            shots={shots}
            apply={lengths => history.update({ shots: shots.map((s, i) => ({ ...s, durationSec: lengths[i]! })) })}
          />
        </div>
      );
    }

    render(<Harness />);
    expect(screen.getByTestId('lengths').textContent).toBe('2,4,3,3');

    fireEvent.click(screen.getByRole('button', { name: 'Fit to 30s' }));
    expect(screen.getByTestId('lengths').textContent).toBe('5,10,8,7');
    expect(screen.getByTestId('actions').textContent).toBe('Action 1|Action 2|Action 3|Action 4');

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByTestId('lengths').textContent).toBe('2,4,3,3');

    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByTestId('lengths').textContent).toBe('5,10,8,7');
  });
});
