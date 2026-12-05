# Routines Badminton – générateur de Shorts

Application web (PWA) qui transforme une routine de badminton en vidéo verticale 1080 × 1920 (MP4).
Spécification : [../SPEC.md](../SPEC.md).

## Commandes

```powershell
npm install
npm run dev      # http://localhost:5173
npm test         # tests des règles métier (routine de référence R-1, double, répétitions)
npm run build    # build statique dans dist/ (hébergeable n'importe où : Netlify, GitHub Pages…)
```

L'export vidéo utilise WebCodecs : Chrome ou Edge à jour.

## Architecture (SPEC §9)

| Dossier | Rôle |
|---|---|
| `src/domain/` | Modèle (`types.ts`), catalogue des coups et couleurs (`catalog.ts`), règles pures (`rules.ts`) |
| `src/timeline/` | `rally.ts` : routine → coups datés + déplacements ; `scene.ts` : état de la scène à l'instant t |
| `src/render2d/` | Dessin Canvas 2D d'une scène (aperçu **et** export) |
| `src/export/` | Rendu image par image → MP4 H.264 (Mediabunny) |
| `src/storage/` | IndexedDB + sauvegarde / restauration JSON |
| `src/ui/` | Bibliothèque, choix du format, éditeur |
| `src/strings.ts` | Tous les textes (français) |

Réglages à caler avec le coach : durées de vol et zones de chute dans `src/domain/catalog.ts`,
formations de double dans `src/domain/rules.ts`.
