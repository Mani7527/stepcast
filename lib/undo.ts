// Undo/redo for the editor. Quick edits to the same thing (typing in one field) become one step.

export interface History<T> {
  past: T[];
  future: T[];
  /** What the last change touched, and when: used to group typing. */
  key: string | null;
  at: number;
}

const MAX_STEPS = 100;
const GROUP_MS = 1200;

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], key: null, at: 0 });

/** Record that `before` was replaced. `key` names the field being edited; null never groups. */
export function record<T>(h: History<T>, before: T, key: string | null, now = Date.now()): History<T> {
  const grouped = key !== null && key === h.key && now - h.at < GROUP_MS && h.past.length > 0;
  return { past: grouped ? h.past : [...h.past, before].slice(-MAX_STEPS), future: [], key, at: now };
}

export function undo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  if (h.past.length === 0) return null;
  return {
    history: { past: h.past.slice(0, -1), future: [current, ...h.future], key: null, at: 0 },
    value: h.past[h.past.length - 1],
  };
}

export function redo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  if (h.future.length === 0) return null;
  return { history: { past: [...h.past, current], future: h.future.slice(1), key: null, at: 0 }, value: h.future[0] };
}

/** Move an item to another position. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}
