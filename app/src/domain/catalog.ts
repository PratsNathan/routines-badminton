import type { ShotType, Speed, Format, Camp, PlayerId } from './types';

/** Dimensions officielles du terrain (m). */
export const COURT = {
  halfLength: 6.7,
  halfWidthDouble: 3.05,
  halfWidthSingle: 2.59,
  shortServiceLine: 1.98,
  longServiceLineDouble: 5.94,
};

export interface ShotInfo {
  label: string;
  color: string;
  /** Distance au filet du point de chute par défaut (m), dans le camp adverse. */
  depth: number;
  /** Trajectoire haute → dessinée en pointillés. */
  high: boolean;
  /** Durée de vol à vitesse réelle (s) — SPEC §5.6, à caler sur les premiers rendus. */
  flight: number;
}

export const SHOT_COLORS = {
  rouge: '#ef4444',
  bleu: '#60a5fa',
  vert: '#22c55e',
  violet: '#c084fc',
  orange: '#fb923c',
  jaune: '#facc15',
  blanc: '#f8fafc',
};

export const SHOTS: Record<ShotType, ShotInfo> = {
  service_court: { label: 'Service court', color: SHOT_COLORS.blanc, depth: 2.4, high: false, flight: 0.9 },
  service_long: { label: 'Service long', color: SHOT_COLORS.blanc, depth: 5.9, high: true, flight: 1.4 },
  degage: { label: 'Dégagé', color: SHOT_COLORS.vert, depth: 5.9, high: true, flight: 1.4 },
  lob: { label: 'Lob', color: SHOT_COLORS.orange, depth: 5.9, high: true, flight: 1.3 },
  amorti: { label: 'Amorti', color: SHOT_COLORS.bleu, depth: 1.3, high: false, flight: 1.0 },
  contre_amorti: { label: 'Contre-amorti', color: SHOT_COLORS.violet, depth: 0.8, high: false, flight: 0.8 },
  smash: { label: 'Smash', color: SHOT_COLORS.rouge, depth: 4.0, high: false, flight: 0.5 },
  drive: { label: 'Drive', color: SHOT_COLORS.jaune, depth: 3.8, high: false, flight: 0.6 },
  // Hypothèses SPEC §11 : rush = famille smash (rouge), block = famille contre-amorti (violet).
  rush: { label: 'Rush', color: SHOT_COLORS.rouge, depth: 2.8, high: false, flight: 0.4 },
  block: { label: 'Block', color: SHOT_COLORS.violet, depth: 1.0, high: false, flight: 0.7 },
};

/** Ordre d'affichage dans la palette de l'éditeur. */
export const SHOT_ORDER: ShotType[] = [
  'service_court',
  'service_long',
  'degage',
  'lob',
  'amorti',
  'contre_amorti',
  'smash',
  'drive',
  'rush',
  'block',
];

export const isService = (t: ShotType) => t === 'service_court' || t === 'service_long';

/** Facteur de ralenti appliqué aux durées réelles (SPEC §5.6). */
export const SPEED_FACTOR: Record<Speed, number> = { lent: 2.0, normal: 1.5, rapide: 1.0 };

/** Joueurs de chaque camp selon le format (« camp du bas c camp du haut »). */
export function playersOf(format: Format): Record<Camp, PlayerId[]> {
  const [bas, haut] = format.split('c').map(Number);
  return {
    bas: bas === 2 ? ['A', 'C'] : ['A'],
    haut: haut === 2 ? ['B', 'D'] : ['B'],
  };
}

export const campOf = (p: PlayerId): Camp => (p === 'A' || p === 'C' ? 'bas' : 'haut');
export const otherCamp = (c: Camp): Camp => (c === 'bas' ? 'haut' : 'bas');
/** Signe de y pour un camp : bas = -1, haut = +1. */
export const campSign = (c: Camp) => (c === 'bas' ? -1 : 1);

export const FORMATS: Format[] = ['1c1', '2c1', '1c2', '2c2'];
