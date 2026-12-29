import { expect, it } from 'vitest';
import { closeForm, openForm, raiseForm } from './openForms';

it('cascades forms, reuses free places and raises open ones', () => {
  let forms = openForm([], 'aircraft', 'a');
  forms = openForm(forms, 'aircraft', 'b');
  forms = openForm(forms, 'aircraft', 'c');
  expect(forms.map(({ slot }) => slot)).toEqual([0, 1, 2]);
  forms = openForm(closeForm(forms, 'b'), 'aircraft', 'd');
  expect(forms.at(-1)).toMatchObject({ id: 'd', slot: 1 });
  const raised = openForm(forms, 'aircraft', 'a');
  expect(raised).toHaveLength(3);
  expect(raised.toSorted((x, y) => y.layer - x.layer)[0]!.id).toBe('a');
  expect(raiseForm(raised, 'a')).toEqual(raised);
});

it('shows one zone form at a time', () => {
  const forms = openForm(openForm([], 'aircraft', 'a'), 'zone', 'z1');
  expect(openForm(forms, 'zone', 'z2').map(({ id }) => id)).toEqual(['a', 'z2']);
});
