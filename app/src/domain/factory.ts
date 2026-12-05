import type { Format, Routine, Shot, ShotType } from './types';

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const makeShot = (type: ShotType, cross = false): Shot => ({ id: newId(), type, cross });

export function newRoutine(format: Format, title = 'Nouvelle routine'): Routine {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title,
    format,
    opening: [],
    cycle: [],
    settings: { speed: 'normal', playerStyle: 'rond' },
    createdAt: now,
    updatedAt: now,
  };
}

/** Routine de référence R-1 (SPEC §10) : amorti / contre-amorti en 1c1. */
export function exampleR1(): Routine {
  return {
    ...newRoutine('1c1', 'Amorti / Contre-amorti'),
    opening: [makeShot('service_long')],
    cycle: ['degage', 'degage', 'amorti', 'contre_amorti', 'lob'].map((t) => makeShot(t as ShotType)),
  };
}
