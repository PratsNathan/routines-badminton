# Spécification — Générateur de Shorts de routines de badminton

> Version 1.0 — 05/12/2026
> Issue de deux tours de questions (méthode « grill me ») avec le développeur, pour le compte du coach.

---

## 1. Objectif

Un coach de badminton crée en quelques clics une **routine d'entraînement** (une suite de coups entre 2 à 4 joueurs). L'outil génère une **vidéo verticale animée** (format YouTube Shorts) qui montre la routine vue du dessus : déplacements des joueurs et trajectoires du volant, colorées selon le type de coup.

Le coach publie la vidéo sur YouTube et partage le lien à ses élèves (groupe WhatsApp). Les élèves la regardent **chez eux avant la séance** et **au bord du terrain pendant la séance**. Elle doit donc se comprendre d'un coup d'œil, sur un petit écran, **sans le son**.

## 2. Utilisateurs et usage

| Élément | Valeur |
|---|---|
| Créateur | Le coach seul (un seul utilisateur) |
| Aisance informatique | 3/5 : l'outil doit être **guidé et très simple** |
| Volume | 1 à 3 vidéos par semaine |
| Création | Sur ordinateur (v1). Le téléphone sert à regarder et à envoyer |
| Publication | **Manuelle** : export MP4, puis upload par le coach via l'appli YouTube |
| Langue | Français uniquement (tous les textes regroupés dans un seul fichier) |

## 3. Périmètre

### V1 (dans le périmètre)
- Formats **1c1, 2c1, 1c2, 2c2**.
- Routines **fixes** : un début joué une fois, puis un cycle répété.
- Saisie guidée : choix du format, puis enchaînement des coups par boutons.
- **Placement automatique** du volant selon le type de coup, avec un bouton « croisé » par coup et un ajustement possible au clic.
- Choix **automatique** du frappeur dans un camp à deux joueurs, avec possibilité de le forcer.
- Rendu **2D vu du dessus**, terrain vertical.
- Prévisualisation animée dans l'éditeur.
- Export **MP4 1080 × 1920, 30 fps, H.264**, sans piste audio.
- Bibliothèque de routines : créer, modifier, dupliquer, supprimer, plus export/import d'un fichier de sauvegarde.

### Ajouté après les retours du coach (V1.1)
- **Choix du joueur qui commence** (A, B, C ou D) : il sert et ouvre la routine.
- **Routines avec choix** (« amorti OU dégagé »), voir §5.7.

### Hors V1 (prévu, à anticiper dans le modèle)
- **Rendu 3D**. L'architecture sépare le modèle et la timeline du rendu (§9).
- Création depuis le téléphone (l'app web est déjà responsive et installable, mais l'éditeur est pensé pour la souris).
- Nuances de couleur selon l'intention du coup (agressif / neutre / défensif).

### Exclu (décidé)
- Pas de son : ni musique ni voix off.
- Pas de logo de club.
- Pas de publication automatique sur YouTube (les vidéos envoyées par une appli Google non vérifiée sont bloquées en privé, sans compter OAuth et les quotas).
- Pas de pion « coach » ni d'exercices multi-volants.
- Pas de distinction coup droit / revers.
- Pas de comptes utilisateurs ni de serveur.

## 4. Modèle de domaine

### 4.1 Terrain
- Dimensions réelles : 13,40 m × 6,10 m (double), couloirs de simple à 0,46 m de chaque bord, ligne de service court à 1,98 m du filet, ligne de service long en double à 0,76 m du fond.
- Les coordonnées métier sont en **mètres**, origine au centre du filet : `x` ∈ [-3,05 ; 3,05] (gauche/droite vu depuis le bas de l'écran), `y` ∈ [-6,70 ; 6,70] (négatif = camp du bas, positif = camp du haut).
- On affiche toujours le **terrain complet**, avec les lignes de simple et de double.

### 4.2 Camps et joueurs
- **Camp du bas** et **camp du haut**. Le format s'écrit « camp du bas c camp du haut » (2c1 = 2 joueurs en bas, 1 en haut).
- Joueurs nommés par lettre : camp du bas **A** (et **C**), camp du haut **B** (et **D**). Le premier coup est joué par le joueur choisi par le coach (« Qui commence ? », A par défaut).
- Une couleur par camp.

### 4.3 Coups

| Coup | Identifiant | Zone de chute par défaut | Trajectoire |
|---|---|---|---|
| Service court | `service_court` | Juste derrière la ligne de service court | plein |
| Service long | `service_long` | Fond du terrain | pointillés |
| Dégagé | `degage` | Fond du terrain | pointillés |
| Lob | `lob` | Fond du terrain | pointillés |
| Amorti | `amorti` | Près du filet | plein |
| Contre-amorti | `contre_amorti` | Près du filet | plein |
| Smash | `smash` | Mi-terrain | plein |
| Drive | `drive` | Mi-terrain (à plat) | plein |
| Rush | `rush` | Mi-terrain avant *(hypothèse, §11)* | plein |
| Block | `block` | Près du filet *(hypothèse, §11)* | plein |

Règle du style de trait : **pointillés = trajectoire haute** (dégagé, lob, service long), **trait plein = à plat ou descendante**.

### 4.4 Routine

```ts
type Format = '1c1' | '2c1' | '1c2' | '2c2';
type PlayerId = 'A' | 'B' | 'C' | 'D';
type ShotType = 'service_court' | 'service_long' | 'degage' | 'lob' | 'amorti'
              | 'contre_amorti' | 'smash' | 'drive' | 'rush' | 'block';

interface Shot {
  type: ShotType;
  cross: boolean;                         // false = parallèle (défaut), true = croisé
  hitterOverride?: PlayerId;              // force le frappeur (camps à 2 joueurs)
  landingOverride?: { x: number; y: number }; // ajustement manuel du point de chute (m)
  alternatives?: Branch[];                // routines avec choix (§5.7), cycle uniquement, 2 au plus
}

interface Branch {
  shots: Shot[];                          // ex. [dégagé, redégagé], puis on revient sur la suite principale
}

interface Routine {
  id: string;
  title: string;                          // affiché en haut de la vidéo
  format: Format;
  opening: Shot[];                        // joué une seule fois (ex. le service)
  cycle: Shot[];                          // répété
  settings: {
    speed: 'lent' | 'normal' | 'rapide';  // défaut : normal (déjà ralenti)
    playerStyle: 'rond' | 'bonhomme';     // défaut : rond
  };
  createdAt: string;
  updatedAt: string;
}
```

## 5. Règles métier

### 5.1 Alternance des camps
Le coup *n* (en comptant début et cycle à la suite, de 0) est frappé par le camp du bas si *n* est pair, par le camp du haut sinon. Le volant atterrit toujours dans le camp opposé au frappeur.

### 5.2 Inversion des rôles
Il n'y a **pas de règle explicite d'inversion**. Si le cycle compte un nombre impair de coups, le camp qui commence le cycle change à chaque tour, et les rôles s'inversent d'eux-mêmes. C'est le « ça tourne » voulu par le coach (cf. routine de référence §10).

### 5.3 Placement du point de chute
1. La **profondeur** vient du type de coup (tableau §4.3), dans le camp adverse.
2. Le **côté** : en **parallèle** (défaut), le volant reste dans le même couloir gauche/droite que le point de frappe. En **croisé**, il passe dans le couloir opposé.
3. Le premier service part du **demi-terrain droit** du serveur et va en diagonale, comme dans un vrai service. L'option « croisé » ne s'applique pas au service.
4. Si `landingOverride` est renseigné, il remplace le calcul.
5. Les points de chute restent dans le terrain de simple en 1c1, dans le terrain de double sinon.

### 5.4 Choix du frappeur (camp à deux joueurs)
Par défaut, c'est le joueur **le plus proche du point de chute** au moment où le volant arrive. `hitterOverride` le force.

### 5.5 Déplacements des joueurs
- **Position de base** : centre du demi-terrain en simple. En double : après un coup haut (on subit l'attaque), la paire se place **côte à côte** ; après un coup à plat ou descendant (on attaque), elle se place **avant/arrière**. Pendant que le volant arrive, le partenaire du frappeur couvre le filet si le frappeur est au fond, le fond si le frappeur est au filet, le côté opposé à mi-terrain.
- Le frappeur va au point de chute **pendant le vol** du volant et arrive juste avant l'impact.
- Après sa frappe, il **revient vers sa position de base** pendant le vol du coup suivant.

### 5.6 Rythme
- Durée de vol de référence par coup (à vitesse réelle, ajustable dans un fichier de constantes) : smash 0,5 s ; rush 0,4 s ; drive 0,6 s ; block 0,7 s ; contre-amorti 0,8 s ; service court 0,9 s ; amorti 1,0 s ; lob 1,3 s ; dégagé 1,4 s ; service long 1,4 s.
- Facteur de ralenti : **lent ×2,0 ; normal ×1,5 (défaut) ; rapide ×1,0**.
- Pas de pause entre deux répétitions : l'échange est continu, seul le compteur « Répétition k/N » change *(écart assumé : une pause figerait le volant en plein vol)*.
- Les trajectoires sont légèrement courbées vers la droite du sens de vol, pour qu'un aller et un retour dans le même couloir ne se superposent pas.

### 5.7 Routines avec choix (décisions C1–C4)
- **C1 — Règle unique :** une variante **remplace** le coup choisi, puis le cycle reprend au coup suivant. Exemple R-2 : « Amorti **OU** [Dégagé → Dégagé → Amorti] », puis contre-amorti dans les deux cas.
- **C2 — Vidéo :** chaque répétition joue une option à tour de rôle (répétition 1 = coup principal, 2 = 1ʳᵉ variante, …). Un bandeau « Au choix : Amorti OU Dégagé » apparaît 0,8 s avant le coup et reste jusqu'à la fin de l'option, l'option jouée en couleur et soulignée.
- **C3 — Nombre d'options :** le coup principal + 2 variantes au plus. Le nombre de répétitions monte si besoin pour montrer chaque option (3 au plus, quitte à dépasser 60 s).
- **C4 — Où :** dans le **cycle** uniquement. Avertissement dans l'éditeur si une variante a un nombre pair de coups (la suite reprendrait avec l'autre joueur).
- **Éditeur :** bouton « + Choix » sur chaque coup du cycle, qui ouvre une sous-liste « OU » remplie avec la palette. Les lignes d'une variante n'affichent pas de frappeur (elle est jouée à une autre répétition, rôles inversés). En vue Plan, sélectionner un coup d'une variante montre la répétition où elle est jouée.

## 6. Éditeur (parcours guidé)

1. **Accueil / bibliothèque** : liste des routines (titre, format, date), avec les boutons Nouvelle, Ouvrir, Dupliquer, Supprimer, Exporter / Importer la sauvegarde.
2. **Nouvelle routine, étape 1 : format.** Quatre grosses tuiles (1c1, 2c1, 1c2, 2c2) avec un mini-schéma.
3. **Étape 2 : les coups.**
   - À gauche, le terrain avec l'aperçu. À droite, une palette de boutons, un par coup, dans sa couleur.
   - Deux sections : **« Début (joué une fois) »** et **« Cycle (répété) »**. Le coach clique sur les coups dans l'ordre et ils s'ajoutent à la section active.
   - Chaque coup de la liste porte : le nom (en couleur), le frappeur calculé (« A → »), une case **Croisé**, le choix du frappeur (Auto / joueur) dans un camp à deux, des flèches ↑ ↓ pour réordonner et un bouton supprimer.
   - Après l'ajout d'un service dans le début, l'éditeur passe automatiquement au cycle.
   - Un clic sur un point de chute du terrain permet de le déplacer (`landingOverride`). Un bouton « Réinitialiser » rend le placement automatique.
   - Une indication en direct : « Le cycle a 5 coups : les rôles s'inversent à chaque tour ✓ » (ou « ne s'inversent pas » si le nombre est pair).
4. **Aperçu et réglages** (sur le même écran que l'étape 2) : titre, vitesse (lent / normal / rapide), style des joueurs. L'aperçu a deux vues : **Lecture** (l'animation, identique à la vidéo) et **Plan** (toutes les trajectoires numérotées, où l'on clique pour déplacer un point de chute).
5. **Exporter la vidéo.** Barre de progression, puis téléchargement du MP4 avec un nom lisible (`routine-amorti-contre-amorti.mp4`).

Sauvegarde automatique à chaque modification.

## 7. Rendu vidéo

### 7.1 Format
1080 × 1920 px, 30 fps, MP4 / H.264, sans audio.

### 7.2 Mise en page (de haut en bas)
| Zone | Hauteur approx. | Contenu |
|---|---|---|
| En-tête | ~200 px | Titre de la routine, compteur « Répétition 1/3 » |
| Terrain | ~1450 px | Terrain vertical (ratio 13,4 / 6,1 ≈ 2,2), camp du bas = camp de A |
| Légende | ~270 px | Pastille et nom de chaque coup **présent dans la routine**, avec le rappel « pointillés = volant haut » |

Fond sombre et terrain **gris-bleu ardoise** *(écart : un terrain vert rendait illisible la trajectoire verte du dégagé)*.

### 7.3 Éléments animés
- **Joueurs** : ronds de la couleur du camp avec leur lettre (ou bonhommes selon le réglage), qui se déplacent selon §5.5.
- **Volant** : un point qui suit la trajectoire.
- **Trajectoire** : un trait de la couleur du coup (pointillés ou plein, §4.3), qui reste visible puis **s'estompe** sur environ 2 coups.
- **Nom du coup** : il s'affiche brièvement près du frappeur au moment de la frappe, dans la couleur du coup (environ 0,8 s, en fondu).
- Marqueur discret au point de chute.

### 7.4 Code couleur

| Coup | Couleur |
|---|---|
| Smash | 🔴 Rouge |
| Amorti | 🔵 Bleu |
| Dégagé | 🟢 Vert |
| Contre-amorti | 🟣 Violet |
| Lob | 🟠 Orange |
| Drive | 🟡 Jaune |
| Service (court et long) | ⚪ Blanc |
| Rush, Block | *voir §11* |

Contrainte : 7 couleurs au maximum, toutes bien distinctes sur fond vert.

### 7.5 Durée et répétitions
- Objectif : 15 à 30 s, avec 2 à 3 répétitions du cycle.
- Calcul : `répétitions = clamp(floor((60 s − durée du début) / durée d'un cycle), 1, 3)`. On ne dépasse jamais 60 s, sauf si une seule répétition dépasse déjà cette durée (cas limite, on l'accepte).

## 8. Stockage
- Routines stockées dans le navigateur (**IndexedDB**).
- Export / import d'un fichier `.json` de sauvegarde (toutes les routines), avec un rappel discret de sauvegarder si la dernière sauvegarde date de plus de 30 jours.

## 9. Architecture technique

| Choix | Décision |
|---|---|
| Type d'app | Application web installable (**PWA**), 100 % côté navigateur, hébergement statique |
| Langage / UI | **TypeScript + React** |
| Rendu | **Canvas 2D** |
| Export vidéo | **WebCodecs** (`VideoEncoder`, H.264) et un muxer MP4 JavaScript (ex. Mediabunny). Rendu image par image hors temps réel, donc déterministe |
| Stockage | IndexedDB |

Découpage en couches (pour pouvoir ajouter la 3D plus tard sans tout refaire) :

```
domain/     Routine, Shot, règles (§5) : fonctions pures, sans dépendance UI
timeline/   Routine → Timeline : liste d'événements datés
            (positions des joueurs, trajectoire du volant, textes affichés à l'instant t)
            fonction pure : timeline.at(t) → état de la scène
render2d/   état de la scène → dessin Canvas 2D (utilisé par l'aperçu ET l'export)
export/     boucle sur t = 0..durée à 30 fps → render2d → VideoEncoder → MP4
ui/         éditeur React, bibliothèque
storage/    IndexedDB, export/import JSON
```

Un futur `render3d/` consommera la même `timeline`.

Compatibilité : Chrome et Edge sur PC (cible principale). Prévoir un message clair si WebCodecs n'est pas disponible.

## 10. Routines de référence (tests d'acceptation)

### R-1 : Amorti / contre-amorti en 1c1 (V1)
```
Format : 1c1
Début : [service_long]
Cycle : [degage, degage, amorti, contre_amorti, lob]
```
Déroulé attendu :
- **Début** : A service long.
- **Cycle 1** : B dégagé → A dégagé → B amorti → A contre-amorti → B lob.
- **Cycle 2** : A dégagé → B dégagé → **A amorti** → B contre-amorti → A lob (les rôles se sont inversés).

### R-2 : Variante avec choix en 1c1 (V1.1, testée)
Comme R-1, mais le joueur qui doit amortir peut choisir un dégagé : l'adversaire redégage, puis il amortit.
Saisie : sur l'amorti, « + Choix » puis [Dégagé, Dégagé, Amorti].

### R-3 : Variante amorti ou smash en 1c1 (à écrire avec le coach : que se passe-t-il après le smash ?)
Le joueur qui doit amortir peut choisir entre amorti et smash (il « baisse le volant »).

### R-4 : 2c1 attaque / défense (V1)
Le joueur seul attaque, la paire défend. La routine exacte reste à écrire avec le coach : c'est un bon test pour §5.4 (choix du frappeur dans la paire).

### Critères d'acceptation V1
- [ ] Le coach crée R-1 **en moins de 2 minutes** sans aide, depuis l'écran d'accueil.
- [ ] La vidéo de R-1 montre bien l'inversion des rôles au cycle 2.
- [ ] Le MP4 exporté fait 1080 × 1920 à 30 fps, se lit dans WhatsApp (Android et iPhone) et est reconnu comme un Short par YouTube.
- [ ] Le nom de chaque coup et la légende sont lisibles sur un écran de téléphone de 6 pouces, tenu à bout de bras.
- [ ] La légende n'affiche que les coups présents dans la routine.
- [ ] Les routines survivent à la fermeture du navigateur, et l'export puis l'import JSON les restaure à l'identique.
- [ ] Changer la vitesse ou le style des joueurs ne nécessite pas de ressaisir la routine.

## 11. Hypothèses à confirmer

| Point | Hypothèse retenue | Qui confirme |
|---|---|---|
| Couleurs de **rush** et **block** (absentes du code couleur validé, qui compte déjà 7 couleurs) | Rush = rouge (même famille que le smash), block = violet (même famille que le contre-amorti). La légende les regroupe (« Smash / Rush ») si les deux apparaissent | Dev, puis coach |
| Zone de chute du **rush** et du **block** | Rush : mi-terrain avant, trajectoire plongeante. Block : près du filet | Coach |
| Positionnement en double (§5.5) | Côte à côte en défense, avant/arrière en attaque, règles simplifiées | Coach, après une première vidéo |
| Durées de vol (§5.6) | Valeurs indicatives, à caler en regardant les premiers rendus | Coach |
