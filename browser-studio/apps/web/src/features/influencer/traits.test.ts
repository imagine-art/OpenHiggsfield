import { expect, it } from 'vitest';
import { chooseTraits, promptFor, shuffleTraits } from './traits.ts';

it('honours locks in shuffle and examples and changes each unlocked field', () => {
  const first = chooseTraits('human', { hair: 'silver bob', place: 'plant shop' });
  const locked = { ...first, locked: ['hair', 'place'] };
  const next = shuffleTraits(locked);
  for (const [key,value] of Object.entries(first.values)) {
    expect(next.values[key] === value).toBe(locked.locked.includes(key));
  }
  expect(chooseTraits('human', { hair: 'shaved head' }, next).values.hair).toBe('silver bob');
});

it('drops incompatible attributes and locks on subject switches', () => {
  const first = chooseTraits('human', { place: 'plant shop' });
  const animal = chooseTraits('animal', {}, { ...first, locked: ['age', 'place'] });
  expect(animal.locked).toEqual(['place']);
  expect(animal.values.age).toBeUndefined();
  expect(animal.values.place).toBe('plant shop');
  expect(promptFor(animal, 'yellow flowers', true)).toContain('yellow flowers');
  expect(promptFor(animal, '', true)).not.toContain('clothes');
  expect(promptFor(animal, '', true)).toContain('supplied portrait');
  expect(promptFor(animal, '', false)).not.toContain('supplied portrait');
});
