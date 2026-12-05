// Rally + instant t → état de la scène à dessiner. Fonction pure, partagée par l'aperçu et l'export.
import { SHOTS, campOf } from '../domain/catalog';
import type { Camp, PlayerId, Point } from '../domain/types';
import type { Rally } from './rally';

export const TRAIL_FADE = 2.4; // s : la trace s'estompe sur environ deux coups
export const LABEL_DURATION = 1.1; // s : le nom du coup reste affiché brièvement

export interface Trail {
  from: Point;
  /** Point de contrôle de la courbe (Bézier quadratique). */
  ctrl: Point;
  to: Point;
  color: string;
  high: boolean;
  alpha: number;
  landed: boolean;
}

export interface SceneState {
  players: { id: PlayerId; camp: Camp; pos: Point }[];
  shuttle: { pos: Point; height: number } | null;
  trails: Trail[];
  labels: { text: string; color: string; pos: Point; alpha: number }[];
  rep: number;
  reps: number;
}

const lerp = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function playerPos(rally: Rally, id: string, t: number): Point {
  const segs = rally.moves[id];
  let p = rally.initial[id];
  for (const s of segs) {
    if (t < s.t0) break;
    if (t >= s.t1) {
      p = s.p1;
      continue;
    }
    return lerp(s.p0, s.p1, easeInOut((t - s.t0) / (s.t1 - s.t0)));
  }
  return p;
}

/**
 * Les trajectoires sont légèrement courbées vers la droite du sens de vol : un aller et un retour
 * dans le même couloir ne se superposent donc pas.
 */
export function curveControl(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bulge = Math.min(0.6, 0.06 * len);
  // Normale à droite du sens de déplacement.
  return { x: (from.x + to.x) / 2 + (dy / len) * bulge, y: (from.y + to.y) / 2 - (dx / len) * bulge };
}

/** Point de la courbe au paramètre u. */
export function bezier(a: Point, c: Point, b: Point, u: number): Point {
  const v = 1 - u;
  return { x: v * v * a.x + 2 * v * u * c.x + u * u * b.x, y: v * v * a.y + 2 * v * u * c.y + u * u * b.y };
}

/** Progression le long de la trajectoire : le volant part vite et ralentit (frein de l'air). */
function shuttleProgress(k: number, high: boolean) {
  return 1 - Math.pow(1 - k, high ? 1.6 : 1.3);
}

export function sceneAt(rally: Rally, t: number): SceneState {
  const ids = Object.keys(rally.initial) as PlayerId[];
  const players = ids.map((id) => ({ id, camp: campOf(id), pos: playerPos(rally, id, t) }));

  const trails: SceneState['trails'] = [];
  const labels: SceneState['labels'] = [];
  let shuttle: SceneState['shuttle'] = null;
  let rep = 1;

  for (const s of rally.shots) {
    if (t < s.t0) break;
    rep = s.rep;
    const info = SHOTS[s.shot.type];
    const flying = t < s.t1;
    const c = curveControl(s.from, s.to);
    let end = s.to;
    let ctrl = c;
    if (flying) {
      const k = clamp01((t - s.t0) / (s.t1 - s.t0));
      const u = shuttleProgress(k, info.high);
      end = bezier(s.from, c, s.to, u);
      ctrl = lerp(s.from, c, u); // sous-courbe de 0 à u (de Casteljau)
      shuttle = { pos: end, height: Math.sin(Math.PI * k) * (info.high ? 1 : 0.3) };
    }
    const alpha = flying ? 1 : clamp01(1 - (t - s.t1) / TRAIL_FADE);
    if (alpha > 0) trails.push({ from: s.from, ctrl, to: end, color: info.color, high: info.high, alpha, landed: !flying });

    const age = t - s.t0;
    if (age < LABEL_DURATION) {
      const fadeIn = clamp01(age / 0.15);
      const fadeOut = clamp01((LABEL_DURATION - age) / 0.3);
      labels.push({ text: info.label, color: info.color, pos: s.from, alpha: Math.min(fadeIn, fadeOut) });
    }
  }

  const first = rally.shots[0];
  const last = rally.shots[rally.shots.length - 1];
  if (!shuttle && first) {
    if (t < first.t0) shuttle = { pos: first.from, height: 0 };
    else if (last && t >= last.t1) shuttle = { pos: last.to, height: 0 };
  }

  return { players, shuttle, trails, labels, rep, reps: rally.reps };
}
