// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { parse } from '../../kit/router.ts';
import { fromCreation } from '../../kit/media.ts';
import Apps from './index.tsx';

vi.mock('../../kit/media.ts', async original => ({
  ...await original<typeof import('../../kit/media.ts')>(), fromCreation: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each(['outfit-swap', 'commercial-faces', 'character-sheet'])('opens the selected local portrait in %s', async id => {
  vi.mocked(fromCreation).mockResolvedValue({
    kind: 'image', name: 'Chosen portrait', url: 'blob:portrait', assetId: 'first', blob: new Blob(['first']),
  });
  const target = parse('apps/' + id + '?portrait=first');
  const view = render(<Apps query={target.query} path={target.path.slice(1)} />);
  expect(await view.findByAltText('Chosen portrait')).toBeTruthy();
  expect(fromCreation).toHaveBeenCalledWith('first');
  expect(view.getByText(/· Ready/).textContent).toContain(id === 'character-sheet' ? 'Your character' : id === 'commercial-faces' ? 'Subject photo' : 'Your photo');
});
