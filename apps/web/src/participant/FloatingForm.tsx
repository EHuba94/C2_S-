import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { OpenForm } from './openForms';

const MARGIN = 12;
const CASCADE_STEP = 32;

interface Position {
  x: number;
  y: number;
}

/** Keeps the whole form inside the map area. */
const clamp = (element: HTMLElement, { x, y }: Position): Position => {
  const area = element.offsetParent!;
  return {
    x: Math.max(0, Math.min(x, area.clientWidth - element.offsetWidth)),
    y: Math.max(0, Math.min(y, area.clientHeight - element.offsetHeight)),
  };
};

/** Diagonal steps from the top left. At the bottom of the map, a new diagonal starts beside it. */
const cascadePosition = (element: HTMLElement, slot: number): Position => {
  const room = element.offsetParent!.clientHeight - element.offsetHeight - 2 * MARGIN;
  const perColumn = Math.max(1, Math.floor(room / CASCADE_STEP) + 1);
  const row = slot % perColumn;
  const column = Math.floor(slot / perColumn);
  return clamp(element, {
    x: MARGIN + (row + column * 2) * CASCADE_STEP,
    y: MARGIN + row * CASCADE_STEP,
  });
};

/** A form on the map that can be dragged by its title bar and closed. */
export function FloatingForm({
  form: { kind, id, slot, layer },
  title,
  onRaise,
  onClose,
  onSave,
  children,
}: {
  form: OpenForm;
  title: string;
  onRaise: () => void;
  onClose: () => void;
  onSave: () => void;
  children: ReactNode;
}) {
  const element = useRef<HTMLFormElement>(null);
  const [position, setPosition] = useState<Position>({ x: MARGIN, y: MARGIN });
  const grabbedAt = useRef<Position | null>(null);

  useLayoutEffect(() => setPosition(cascadePosition(element.current!, slot)), [slot]);

  // A smaller window must not leave a form out of reach.
  useLayoutEffect(() => {
    const keepInside = () => setPosition((current) => clamp(element.current!, current));
    const observer = new ResizeObserver(keepInside);
    observer.observe(element.current!.offsetParent!);
    return () => observer.disconnect();
  }, []);

  const grab = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grabbedAt.current = { x: event.clientX - position.x, y: event.clientY - position.y };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const grabbed = grabbedAt.current;
    if (!grabbed) return;
    setPosition(
      clamp(element.current!, { x: event.clientX - grabbed.x, y: event.clientY - grabbed.y }),
    );
  };
  const release = () => (grabbedAt.current = null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave();
  };

  return (
    <form
      ref={element}
      className="floating-form"
      aria-label={title}
      data-click={`${kind}_form`}
      data-form-of={id}
      style={{ transform: `translate(${position.x}px, ${position.y}px)`, zIndex: layer }}
      onPointerDown={onRaise}
      onSubmit={submit}
      autoComplete="off"
      noValidate
    >
      <header
        data-click={`${kind}_form_title`}
        onPointerDown={grab}
        onPointerMove={move}
        onPointerUp={release}
        onLostPointerCapture={release}
      >
        <h2>{title}</h2>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          data-click={`${kind}_form_close`}
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {children}
    </form>
  );
}
