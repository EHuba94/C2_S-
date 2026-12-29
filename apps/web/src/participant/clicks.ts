import type { ParticipantAction } from '@c2/core';

type Click = Extract<ParticipantAction, { type: 'click' }>;

const BUTTONS = ['left', 'middle', 'right'] as const;

/**
 * Reports every press of a mouse button. It listens on the window before anything else does, so
 * no part of the page can hide a click from it. A drag is one press, and so counts once.
 */
export function captureClicks(
  zoneAt: (x: number, y: number) => string | null,
  report: (click: Click) => void,
): () => void {
  const onPress = (event: PointerEvent) => {
    const element = event.target instanceof Element ? event.target : null;
    const aircraftId = element?.closest<HTMLElement>('[data-track-id]')?.dataset.trackId;
    const area = element?.closest<HTMLElement>('[data-click]')?.dataset.click ?? 'other';
    const zoneId = !aircraftId && area === 'map' ? zoneAt(event.clientX, event.clientY) : null;
    const form = element?.closest<HTMLElement>('[data-form-of]')?.dataset.formOf;
    report({
      type: 'click',
      target: aircraftId ? 'aircraft' : zoneId ? 'zone' : area,
      x: Math.round(event.clientX),
      y: Math.round(event.clientY),
      windowSize: [window.innerWidth, window.innerHeight],
      button: BUTTONS[event.button] ?? 'other',
      aircraftId: aircraftId ?? (area.startsWith('aircraft_form') ? form : undefined),
      zoneId: zoneId ?? (area.startsWith('zone_form') ? form : undefined),
    });
  };
  // The browser's own menu would hide the clicks made in it, and links would leave the page.
  const prevent = (event: Event) => event.preventDefault();
  const preventLinks = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('a')) event.preventDefault();
  };
  window.addEventListener('pointerdown', onPress, true);
  window.addEventListener('contextmenu', prevent, true);
  window.addEventListener('click', preventLinks, true);
  window.addEventListener('auxclick', preventLinks, true);
  return () => {
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('contextmenu', prevent, true);
    window.removeEventListener('click', preventLinks, true);
    window.removeEventListener('auxclick', preventLinks, true);
  };
}
