// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useTimelineHistory } from '../../kit/timeline-history.tsx';
import { first, makeLayer } from './paint.ts';
import type { Scene } from './project.ts';
import { Stage } from './stage.tsx';

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Harness({ scene }: { scene: Scene }) {
  const changes = useTimelineHistory(scene, true);
  const layer = changes.current.layers![0]!;
  return <>
    <Stage scene={changes.current} frame={0} count={120} time={0} width={1280} height={720} pick={() => {}}
      change={(layers, fresh) => { changes.separate(); changes.set({ ...changes.current, layers }, fresh); }}/>
    <output data-testid="x">{layer.x}</output>
    <button disabled={!changes.canUndo} onClick={changes.undo}>Undo</button>
    <button disabled={!changes.canRedo} onClick={changes.redo}>Redo</button>
  </>;
}
function open(patch = {}) {
  render(<Harness scene={{ ...first, id: 'scene', layers: [{ ...makeLayer('title', 'Headline'), ...patch }] }}/>);
  const box = screen.getByRole('button', { name: 'Headline' });
  return {
    box,
    press: (key: string, more = {}) => fireEvent.keyDown(box, { key, ...more }),
    x: () => Number(screen.getByTestId('x').textContent),
    button: (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement,
  };
}

test('keys pressed in a row share one undo step', () => {
  const { press, x, button } = open();
  press('ArrowRight'); press('ArrowRight');
  fireEvent.click(button('Undo'));
  expect(x()).toBe(0);
  expect(button('Undo').disabled).toBe(true);
});
test('a move made straight after Undo can be undone', () => {
  const { press, x, button } = open();
  press('ArrowRight');
  press('z', { ctrlKey: true });
  expect(x()).toBe(0);
  press('ArrowRight');
  expect(x()).toBe(1);
  expect(button('Undo').disabled).toBe(false);
  fireEvent.click(button('Undo'));
  expect(x()).toBe(0);
});
test.each([['0', {}], ['ArrowRight', { x: 75 }]])('%s with nothing to change keeps Redo', (key, patch) => {
  const { press, button } = open(patch);
  press('+');
  fireEvent.click(button('Undo'));
  press(key);
  expect(button('Redo').disabled).toBe(false);
  expect(button('Undo').disabled).toBe(true);
});
