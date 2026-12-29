/** A form lying on the map. Only one zone form is open at a time, because one zone is selected. */
export interface OpenForm {
  kind: 'aircraft' | 'zone';
  id: string;
  /** Place in the cascade, which decides where the form first appears. */
  slot: number;
  /** Forms with a higher number lie on top. */
  layer: number;
}

const topLayer = (forms: readonly OpenForm[]) => Math.max(0, ...forms.map(({ layer }) => layer));

export const raiseForm = (forms: readonly OpenForm[], id: string): OpenForm[] => {
  const top = topLayer(forms);
  return forms.map((form) =>
    form.id === id && form.layer < top ? { ...form, layer: top + 1 } : form,
  );
};

/** Opens a form in the first free place of the cascade, or raises it if it is already open. */
export function openForm(
  forms: readonly OpenForm[],
  kind: OpenForm['kind'],
  id: string,
): OpenForm[] {
  if (forms.some((form) => form.id === id)) return raiseForm(forms, id);
  const others = kind === 'zone' ? forms.filter((form) => form.kind !== 'zone') : forms;
  let slot = 0;
  while (others.some((form) => form.slot === slot)) slot++;
  return [...others, { kind, id, slot, layer: topLayer(forms) + 1 }];
}

export const closeForm = (forms: readonly OpenForm[], id: string): OpenForm[] =>
  forms.filter((form) => form.id !== id);
