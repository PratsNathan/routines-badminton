// Routine → Rally : la suite datée des coups et des déplacements (SPEC §9, couche timeline).
// Fonction pure : la même entrée donne toujours la même vidéo.
import { SHOTS, SPEED_FACTOR, campOf, isService, otherCamp, playersOf } from '../domain/catalog';
import {
  chooseHitter,
  initialPositions,
  interceptPoint,
  landingFor,
  partnerWhileReceiving,
  recoveryAfterHit,
} from '../domain/rules';
import type { Camp, PlayerId, Point, Routine, Shot } from '../domain/types';

export const LEAD_IN = 1.0; // s avant le premier coup (on voit le terrain et le titre)
export const TAIL = 1.5; // s après le dernier coup
export const MAX_DURATION = 60;
export const MAX_REPS = 3;

export interface ResolvedShot {
  index: number;
  shot: Shot;
  section: 'opening' | 'cycle';
  /** Répétition (1..reps) ; le début compte comme la répétition 1. */
  rep: number;
  /** Position du coup dans sa section (0..n-1), utile pour l'éditeur. */
  sectionIndex: number;
  hitter: PlayerId;
  from: Point;
  to: Point;
  t0: number;
  t1: number;
}

export interface Segment {
  t0: number;
  t1: number;
  p0: Point;
  p1: Point;
}

export interface Rally {
  players: Record<Camp, PlayerId[]>;
  initial: Record<string, Point>;
  moves: Record<string, Segment[]>;
  shots: ResolvedShot[];
  reps: number;
  duration: number;
}

const flightOf = (shot: Shot, factor: number) => SHOTS[shot.type].flight * factor;

/** Joueur qui joue le premier coup : celui choisi par le coach s'il existe dans le format, sinon A. */
export function startingPlayer(routine: Routine): PlayerId {
  const players = playersOf(routine.format);
  const all = [...players.bas, ...players.haut];
  return routine.starter && all.includes(routine.starter) ? routine.starter : 'A';
}

/** Nombre de répétitions du cycle : 1 à 3, sans dépasser 60 s (SPEC §7.5). */
export function computeReps(openingDur: number, cycleDur: number): number {
  if (cycleDur <= 0) return 0;
  const n = Math.floor((MAX_DURATION - LEAD_IN - TAIL - openingDur) / cycleDur);
  return Math.max(1, Math.min(MAX_REPS, n));
}

export function buildRally(routine: Routine, repsOverride?: number): Rally {
  const players = playersOf(routine.format);
  const factor = SPEED_FACTOR[routine.settings.speed];
  const openingDur = routine.opening.reduce((a, s) => a + flightOf(s, factor), 0);
  const cycleDur = routine.cycle.reduce((a, s) => a + flightOf(s, factor), 0);
  const reps = repsOverride ?? computeReps(openingDur, cycleDur);

  const seq: { shot: Shot; section: 'opening' | 'cycle'; rep: number; sectionIndex: number }[] = [];
  routine.opening.forEach((shot, i) => seq.push({ shot, section: 'opening', rep: 1, sectionIndex: i }));
  for (let r = 1; r <= reps; r++) {
    routine.cycle.forEach((shot, i) => seq.push({ shot, section: 'cycle', rep: r, sectionIndex: i }));
  }

  const firstIsService = seq.length > 0 && isService(seq[0].shot.type);
  const starter = startingPlayer(routine);
  const pos = initialPositions(players, firstIsService, starter);
  const initial = Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, { ...v }]));
  const moves: Record<string, Segment[]> = {};
  Object.keys(pos).forEach((p) => (moves[p] = []));

  const shots: ResolvedShot[] = [];
  let t = LEAD_IN;
  let hitter: PlayerId = starter;
  let prevLanding: Point | null = null;

  seq.forEach((item, i) => {
    const camp = campOf(hitter);
    const target = otherCamp(camp);
    const from: Point = prevLanding ?? { ...pos[hitter] };
    const to = landingFor(item.shot, from, target, routine.format);
    const d = flightOf(item.shot, factor);

    const nextOverride = seq[i + 1]?.shot.hitterOverride;
    const nextHitter = chooseHitter(players[target], pos, to, nextOverride);

    const targets: Record<string, Point> = {
      ...recoveryAfterHit(players[camp], camp, hitter, pos, SHOTS[item.shot.type].high),
    };
    targets[nextHitter] = interceptPoint(to, target);
    players[target]
      .filter((p) => p !== nextHitter)
      .forEach((p) => (targets[p] = partnerWhileReceiving(to, target)));

    Object.entries(targets).forEach(([p, p1]) => {
      // Le receveur arrive avec le volant ; les autres se replacent un peu plus vite.
      const dur = p === nextHitter ? d : d * 0.85;
      moves[p].push({ t0: t, t1: t + dur, p0: { ...pos[p] }, p1 });
      pos[p] = p1;
    });

    shots.push({ index: i, ...item, hitter, from, to, t0: t, t1: t + d });
    t += d;
    hitter = nextHitter;
    prevLanding = to;
  });

  return { players, initial, moves, shots, reps, duration: t + TAIL };
}
