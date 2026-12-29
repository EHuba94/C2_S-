import { useState, type ReactNode } from 'react';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Text that is not a number is passed on as NaN, so that saving explains the problem. */
export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  placeholder,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number | 'any';
  placeholder?: string;
}) {
  const [text, setText] = useState(Number.isNaN(value) ? '' : String(value));
  const typed = text.trim() === '' ? NaN : Number(text);
  // Show changes made elsewhere, such as dragging, but never rewrite what is being typed.
  const shown = Object.is(typed, value) ? text : Number.isNaN(value) ? '' : String(value);
  return (
    <Field label={label}>
      <input
        type="number"
        step={step}
        placeholder={placeholder}
        value={shown}
        onChange={(event) => {
          setText(event.target.value);
          onChange(event.target.value.trim() === '' ? NaN : Number(event.target.value));
        }}
      />
    </Field>
  );
}

/** A number that may be left empty, which is passed on as null. */
export function OptionalNumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <NumberField
      label={label}
      value={value ?? NaN}
      onChange={(typed) => onChange(Number.isNaN(typed) ? null : typed)}
      placeholder="Optional"
    />
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  startTyping = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Select the text when the field appears, so that typing replaces it. */
  startTyping?: boolean;
}) {
  return (
    <Field label={label}>
      <input
        value={value}
        placeholder={placeholder}
        autoFocus={startTyping}
        onFocus={(event) => startTyping && event.target.select()}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
