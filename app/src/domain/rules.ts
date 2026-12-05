// Règles métier pures (SPEC §5) : placement du volant, choix du frappeur, positions des joueurs.
import { COURT, SHOTS, isService, campSign } from './catalog';
import type { Camp, Format, PlayerId, Point, Shot } from './types';

const sgn = (v: number) => (v < 0 ? -1 : 1);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const isSingles = (format: Format) => format === '1c1';

/** Distance latérale par défaut d'un point de chute par rapport à l'axe central (m). */
const lateral = (format: Format) => (isSingles(format) ? 1.7 : 2.0);

/** Garde un point dans la moitié de terrain d'un camp (et dans les limites simple/double). */
export function clampToHalf(p: Point, camp: Camp, format: Format): Point {
  const s = campSign(camp);
  const halfW = isSingles(format) ? COURT.halfWidthSingle : COURT.halfWidthDouble;
  const depth = clamp(Math.abs(p.y), 0.3, COURT.halfLength - 0.2);
  return { x: clamp(p.x, -halfW + 0.15, halfW - 0.15), y: s * depth };
}

/**
 * Point de chute d'un coup (SPEC §5.3).
 * - profondeur selon le type de coup, dans le camp adverse ;
 * - parallèle : même couloir que le point de frappe ; croisé : couloir opposé ;
 * - service : toujours en diagonale ;
 * - landingOverride remplace le calcul.
 */
export function landingFor(shot: Shot, from: Point, targetCamp: Camp, format: Format): Point {
  if (shot.landingOverride) return clampToHalf(shot.landingOverride, targetCamp, format);
  const s = campSign(targetCamp);
  const info = SHOTS[shot.type];
  let depth = info.depth;
  if (shot.type === 'service_long' && isSingles(format)) depth = 6.2;
  if (isService(shot.type)) {
    return { x: -sgn(from.x) * 1.2, y: s * depth };
  }
  const side = shot.cross ? -sgn(from.x) : sgn(from.x);
  return { x: side * lateral(format), y: s * depth };
}

/** Position de base d'un joueur seul dans son camp. */
export const singleBase = (camp: Camp): Point => ({ x: 0, y: campSign(camp) * 3.4 });

/**
 * Positions de départ (avant le premier coup), qui est joué par `starter`.
 * S'il s'agit d'un service, le serveur sert depuis son demi-terrain droit, le receveur est en diagonale
 * et les partenaires se tiennent derrière.
 */
export function initialPositions(
  players: Record<Camp, PlayerId[]>,
  firstIsService: boolean,
  starter: PlayerId = 'A',
): Record<string, Point> {
  const pos: Record<string, Point> = {};
  (['bas', 'haut'] as Camp[]).forEach((camp) => {
    const s = campSign(camp);
    // Le serveur (ou, en face, le premier joueur du camp) se place en premier.
    const ps = players[camp].includes(starter)
      ? [starter, ...players[camp].filter((p) => p !== starter)]
      : players[camp];
    if (firstIsService) {
      // Bas : demi-terrain droit = x positif. Haut (regarde vers le bas) : sa droite = x négatif.
      pos[ps[0]] = { x: camp === 'bas' ? 1.0 : -1.0, y: s * 2.6 };
      if (ps[1]) pos[ps[1]] = { x: 0, y: s * 4.5 };
    } else if (ps.length === 1) {
      pos[ps[0]] = singleBase(camp);
    } else {
      pos[ps[0]] = { x: 1.3, y: s * 3.6 };
      pos[ps[1]] = { x: -1.3, y: s * 3.6 };
    }
  });
  return pos;
}

/**
 * Choix du frappeur dans le camp qui reçoit (SPEC §5.4) :
 * le joueur le plus proche du point de chute, sauf si le coup force un frappeur de ce camp.
 */
export function chooseHitter(
  campPlayers: PlayerId[],
  positions: Record<string, Point>,
  landing: Point,
  override?: PlayerId,
): PlayerId {
  if (override && campPlayers.includes(override)) return override;
  let best = campPlayers[0];
  let bestD = Infinity;
  for (const p of campPlayers) {
    const d = Math.hypot(positions[p].x - landing.x, positions[p].y - landing.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Où se place le frappeur pour jouer un volant qui tombe en `landing` (un peu derrière le volant). */
export function interceptPoint(landing: Point, camp: Camp): Point {
  return { x: landing.x, y: landing.y + campSign(camp) * 0.35 };
}

/** Placement du partenaire du frappeur pendant que le volant arrive dans son camp (SPEC §5.5). */
export function partnerWhileReceiving(landing: Point, camp: Camp): Point {
  const s = campSign(camp);
  const depth = Math.abs(landing.y);
  if (depth > 4.3) return { x: -sgn(landing.x) * 0.3, y: s * 2.1 }; // le frappeur est au fond : partenaire devant
  if (depth < 2.6) return { x: 0, y: s * 4.4 }; // le frappeur est au filet : partenaire couvre le fond
  return { x: -sgn(landing.x) * 1.3, y: s * depth }; // mi-terrain : côte à côte
}

/**
 * Replacement d'un camp juste après sa frappe (SPEC §5.5).
 * - un joueur : retour à la position de base ;
 * - deux joueurs : côte à côte (défense) si le coup est haut, avant/arrière (attaque) sinon.
 */
export function recoveryAfterHit(
  campPlayers: PlayerId[],
  camp: Camp,
  hitter: PlayerId,
  positions: Record<string, Point>,
  shotIsHigh: boolean,
): Record<string, Point> {
  const s = campSign(camp);
  if (campPlayers.length === 1) return { [hitter]: singleBase(camp) };
  const [p1, p2] = campPlayers;
  if (shotIsHigh) {
    const left = positions[p1].x <= positions[p2].x ? p1 : p2;
    const right = left === p1 ? p2 : p1;
    return { [left]: { x: -1.3, y: s * 3.6 }, [right]: { x: 1.3, y: s * 3.6 } };
  }
  const partner = hitter === p1 ? p2 : p1;
  const hitterDeep = Math.abs(positions[hitter].y) > 3.3;
  return hitterDeep
    ? { [hitter]: { x: 0, y: s * 4.3 }, [partner]: { x: 0, y: s * 2.0 } }
    : { [hitter]: { x: 0, y: s * 2.0 }, [partner]: { x: 0, y: s * 4.3 } };
}

/** Le cycle inverse-t-il les rôles à chaque tour ? Oui si son nombre de coups est impair (SPEC §5.2). */
export const cycleSwapsRoles = (cycleLength: number) => cycleLength % 2 === 1;
