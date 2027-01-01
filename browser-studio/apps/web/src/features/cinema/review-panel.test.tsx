// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newProject, newShot } from '@openhiggsfield/studio-core';
import { useState } from 'react';
import { ReviewPanel } from './review-panel.tsx';
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true; } });
});
afterEach(cleanup);
it('reviews a shot, filters approvals and jumps without changing the current take',()=>{
  const original=newProject({shots:[newShot({id:'one',title:'Opening',imageId:'image'}),newShot({id:'two',title:'Closing'})]});
  const select=vi.fn(),close=vi.fn();
  function Host(){
    const [project,change]=useState(original);
    return <ReviewPanel project={project} change={change} select={select} close={close}/>;
  }
  render(<Host/>);
  fireEvent.change(screen.getByLabelText('Decision'),{target:{value:'approved'}});
  fireEvent.change(screen.getByLabelText('Review note'),{target:{value:'Looks good'}});
  fireEvent.click(screen.getByRole('button',{name:'Save review'}));
  expect(screen.getByRole('status').textContent).toContain('1 approved / 2 shots');
  fireEvent.change(screen.getByLabelText('Show'),{target:{value:'approved'}});
  const rows=within(screen.getByRole('list',{name:'Shot reviews'})).getAllByRole('listitem');
  expect(rows).toHaveLength(1);
  fireEvent.click(within(rows[0]!).getByRole('button',{name:'Go to shot'}));
  expect(select).toHaveBeenCalledWith('one');
  expect(close).toHaveBeenCalled();
  expect(original.shots[0]?.imageId).toBe('image');
});
