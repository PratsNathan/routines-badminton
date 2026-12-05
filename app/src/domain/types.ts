// Modèle de domaine (SPEC §4). Coordonnées en mètres, origine au centre du filet.
// x : négatif = gauche de l'écran ; y : négatif = camp du bas, positif = camp du haut.

export type Format = '1c1' | '2c1' | '1c2' | '2c2';
export type PlayerId = 'A' | 'B' | 'C' | 'D';
export type Camp = 'bas' | 'haut';

export type ShotType =
  | 'service_court'
  | 'service_long'
  | 'degage'
  | 'lob'
  | 'amorti'
  | 'contre_amorti'
  | 'smash'
  | 'drive'
  | 'rush'
  | 'block';

export interface Point {
  x: number;
  y: number;
}

export interface Shot {
  id: string;
  type: ShotType;
  /** false = parallèle (défaut), true = croisé. Ignoré pour les services (toujours en diagonale). */
  cross: boolean;
  /** Force le frappeur (utile dans un camp à 2 joueurs). */
  hitterOverride?: PlayerId;
  /** Ajustement manuel du point de chute, en mètres. */
  landingOverride?: Point;
  /** V2 : routines avec choix. Prévu dans le modèle, non exposé dans l'interface V1. */
  alternatives?: Branch[];
}

export interface Branch {
  shots: Shot[];
}

export type Speed = 'lent' | 'normal' | 'rapide';
export type PlayerStyle = 'rond' | 'bonhomme';

export interface Routine {
  id: string;
  title: string;
  format: Format;
  /** Joueur qui joue le premier coup (le serveur). Absent = A (routines créées avant ce réglage). */
  starter?: PlayerId;
  /** Joué une seule fois (ex. le service). */
  opening: Shot[];
  /** Répété. */
  cycle: Shot[];
  settings: {
    speed: Speed;
    playerStyle: PlayerStyle;
  };
  createdAt: string;
  updatedAt: string;
}
