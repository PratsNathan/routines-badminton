// Dessin Canvas 2D d'une scène, en 1080 × 1920 (SPEC §7). Utilisé par l'aperçu ET l'export.
import { COURT, SHOTS, SHOT_ORDER, isService } from '../domain/catalog';
import type { Camp, PlayerId, PlayerStyle, Point, Routine, ShotType } from '../domain/types';
import { T } from '../strings';
import type { Rally } from '../timeline/rally';
import { bezier, curveControl, sceneAt, type SceneState, type Trail } from '../timeline/scene';

export const W = 1080;
export const H = 1920;

const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const BG = '#0b1220';
const SURROUND = '#16202c';
const COURT_FILL = '#2b3a4a';
const LINE = 'rgba(255,255,255,0.85)';

// Zone du terrain : de y=240 à y=1600, marge de 0,5 m autour des lignes.
const COURT_TOP = 240;
const COURT_BOTTOM = 1600;
const S = (COURT_BOTTOM - COURT_TOP) / (2 * COURT.halfLength + 1.0); // px par mètre
const CX = W / 2;
const CY = (COURT_TOP + COURT_BOTTOM) / 2;

export const toPx = (p: Point) => ({ x: CX + p.x * S, y: CY - p.y * S });
export const fromPx = (x: number, y: number): Point => ({ x: (x - CX) / S, y: (CY - y) / S });

const CAMP_STYLE: Record<Camp, { fill: string; text: string; ring: string }> = {
  bas: { fill: '#f8fafc', text: '#0b1220', ring: '#94a3b8' },
  haut: { fill: '#1e293b', text: '#f8fafc', ring: '#f8fafc' },
};

function drawCourt(ctx: CanvasRenderingContext2D) {
  const hl = COURT.halfLength;
  const hw = COURT.halfWidthDouble;
  const tl = toPx({ x: -hw - 0.5, y: hl + 0.5 });
  ctx.fillStyle = SURROUND;
  ctx.beginPath();
  ctx.roundRect(tl.x, tl.y, (2 * hw + 1) * S, (2 * hl + 1) * S, 24);
  ctx.fill();

  const c = toPx({ x: -hw, y: hl });
  ctx.fillStyle = COURT_FILL;
  ctx.fillRect(c.x, c.y, 2 * hw * S, 2 * hl * S);

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 4;
  const line = (a: Point, b: Point) => {
    const pa = toPx(a);
    const pb = toPx(b);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  };
  ctx.strokeRect(c.x, c.y, 2 * hw * S, 2 * hl * S);
  const sw = COURT.halfWidthSingle;
  line({ x: -sw, y: -hl }, { x: -sw, y: hl });
  line({ x: sw, y: -hl }, { x: sw, y: hl });
  for (const s of [-1, 1]) {
    line({ x: -hw, y: s * COURT.shortServiceLine }, { x: hw, y: s * COURT.shortServiceLine });
    line({ x: -hw, y: s * COURT.longServiceLineDouble }, { x: hw, y: s * COURT.longServiceLineDouble });
    line({ x: 0, y: s * COURT.shortServiceLine }, { x: 0, y: s * hl });
  }
  // Filet
  const n1 = toPx({ x: -hw - 0.25, y: 0 });
  const n2 = toPx({ x: hw + 0.25, y: 0 });
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(n1.x, n1.y);
  ctx.lineTo(n2.x, n2.y);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  for (const n of [n1, n2]) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrail(ctx: CanvasRenderingContext2D, tr: Trail, width = 10) {
  const a = toPx(tr.from);
  const c = toPx(tr.ctrl);
  const b = toPx(tr.to);
  ctx.save();
  ctx.globalAlpha = tr.alpha;
  ctx.strokeStyle = tr.color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.setLineDash(tr.high ? [26, 20] : []);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (tr.landed) {
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 18, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, id: PlayerId, camp: Camp, pos: Point, style: PlayerStyle) {
  const p = toPx(pos);
  const st = CAMP_STYLE[camp];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = st.fill;
  ctx.strokeStyle = st.ring;
  ctx.lineWidth = 5;
  if (style === 'rond') {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
    ctx.fillStyle = st.text;
    ctx.font = `800 42px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id, p.x, p.y + 2);
  } else {
    // Bonhomme stylisé : tête + corps arrondi, lettre sur le torse.
    ctx.beginPath();
    ctx.arc(p.x, p.y - 44, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(p.x - 30, p.y - 24, 60, 62, [22, 22, 12, 12]);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
    ctx.fillStyle = st.text;
    ctx.font = `800 36px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id, p.x, p.y + 8);
  }
  ctx.restore();
}

function drawShuttle(ctx: CanvasRenderingContext2D, pos: Point, height: number) {
  const p = toPx(pos);
  const r = 11 * (1 + 0.9 * height);
  ctx.save();
  // Ombre au sol, d'autant plus décalée que le volant est haut.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + height * 26, p.y + height * 26, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawLabel(ctx: CanvasRenderingContext2D, l: SceneState['labels'][number]) {
  const p = toPx(l.pos);
  // Au-dessus du joueur, sauf tout en haut du terrain où on le met dessous.
  const y = p.y < COURT_TOP + 160 ? p.y + 120 : p.y - 105;
  ctx.save();
  ctx.globalAlpha = l.alpha;
  ctx.font = `800 50px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(11,18,32,0.92)';
  const x = Math.max(200, Math.min(W - 200, p.x));
  ctx.strokeText(l.text, x, y);
  ctx.fillStyle = l.color;
  ctx.fillText(l.text, x, y);
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = 800) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (ctx.measureText(text).width > maxWidth && s > 28) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
}

function drawHeader(ctx: CanvasRenderingContext2D, title: string, rep: number, reps: number) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitText(ctx, title || ' ', W - 100, 68);
  ctx.fillText(title, W / 2, 78);
  if (reps > 0) {
    ctx.font = `600 38px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(T.video.repetition(rep, reps), W / 2, 142);
  }
  ctx.restore();
}

/** Bandeau « Au choix : Amorti OU Dégagé », l'option jouée en évidence (SPEC §5.7). */
function drawChoice(ctx: CanvasRenderingContext2D, c: NonNullable<SceneState['choice']>) {
  const parts: { text: string; color: string; alpha: number; underline?: boolean }[] = [
    { text: T.video.choicePrefix, color: '#f8fafc', alpha: 1 },
  ];
  c.labels.forEach((l, i) => {
    if (i > 0) parts.push({ text: T.video.choiceOr, color: '#94a3b8', alpha: 1 });
    const on = i === c.chosen;
    parts.push({ text: l, color: c.colors[i], alpha: on ? 1 : 0.45, underline: on });
  });
  let size = 42;
  const measure = () => {
    ctx.font = `800 ${size}px ${FONT}`;
    return parts.reduce((a, p) => a + ctx.measureText(p.text).width, 0);
  };
  let total = measure();
  while (total > W - 140 && size > 26) {
    size -= 2;
    total = measure();
  }
  const y = 204;
  ctx.save();
  ctx.globalAlpha = c.alpha;
  ctx.fillStyle = 'rgba(30,41,59,0.95)';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(W / 2 - total / 2 - 30, y - size * 0.8, total + 60, size * 1.6, size * 0.8);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let x = W / 2 - total / 2;
  for (const p of parts) {
    const w = ctx.measureText(p.text).width;
    ctx.globalAlpha = c.alpha * p.alpha;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, x, y + 2);
    if (p.underline) ctx.fillRect(x, y + size * 0.55, w, 5);
    x += w;
  }
  ctx.restore();
}

interface LegendItem {
  label: string;
  color: string;
  dashed: boolean;
}

/** Légende : uniquement les coups présents, regroupés par couleur (SPEC §7.4, §11). */
export function legendItems(types: ShotType[]): LegendItem[] {
  const used = SHOT_ORDER.filter((t) => types.includes(t));
  const groups = new Map<string, ShotType[]>();
  used.forEach((t) => {
    const c = SHOTS[t].color;
    groups.set(c, [...(groups.get(c) ?? []), t]);
  });
  return [...groups.entries()].map(([color, ts]) => ({
    color,
    label: ts.every(isService) ? T.video.service : ts.map((t) => SHOTS[t].label).join(' / '),
    dashed: ts.every((t) => SHOTS[t].high),
  }));
}

function drawLegend(ctx: CanvasRenderingContext2D, types: ShotType[]) {
  const items = legendItems(types);
  if (!items.length) return;
  const colW = W / 2;
  const top = 1652;
  const rowH = 58;
  ctx.save();
  ctx.textBaseline = 'middle';
  items.forEach((it, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 60 + col * colW;
    const y = top + row * rowH;
    ctx.strokeStyle = it.color;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.setLineDash(it.dashed ? [16, 12] : []);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 70, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e2e8f0';
    fitText(ctx, it.label, colW - 130, 38, 600);
    ctx.textAlign = 'left';
    ctx.fillText(it.label, x + 92, y);
  });
  if (types.some((t) => SHOTS[t].high)) {
    ctx.font = `500 30px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    const rows = Math.ceil(items.length / 2);
    ctx.fillText(T.video.highNote, W / 2, Math.min(H - 26, top + rows * rowH + 4));
  }
  ctx.restore();
}

/** Tous les coups de la routine, variantes comprises (pour la légende). */
const usedTypes = (r: Routine) =>
  [...r.opening, ...r.cycle].flatMap((s) => [s.type, ...(s.alternatives ?? []).flatMap((b) => b.shots.map((x) => x.type))]);

/** Image de la vidéo à l'instant t. */
export function renderFrame(ctx: CanvasRenderingContext2D, routine: Routine, rally: Rally, t: number) {
  const scene = sceneAt(rally, t);
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  drawHeader(ctx, routine.title, scene.rep, scene.reps);
  drawCourt(ctx);
  scene.trails.forEach((tr) => drawTrail(ctx, tr));
  scene.players.forEach((p) => drawPlayer(ctx, p.id, p.camp, p.pos, routine.settings.playerStyle));
  if (scene.shuttle) drawShuttle(ctx, scene.shuttle.pos, scene.shuttle.height);
  scene.labels.forEach((l) => drawLabel(ctx, l));
  if (scene.choice) drawChoice(ctx, scene.choice);
  drawLegend(ctx, usedTypes(routine));
}

/**
 * Vue « Plan » de l'éditeur : toutes les trajectoires du début et du premier cycle, numérotées.
 * Le coup sélectionné est mis en avant.
 */
export function renderPlan(ctx: CanvasRenderingContext2D, routine: Routine, rally: Rally, selectedShotId?: string) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  // Si le coup sélectionné appartient à une variante, on montre la répétition où elle est jouée.
  const rep = rally.shots.find((s) => s.shot.id === selectedShotId)?.rep ?? 1;
  drawHeader(ctx, routine.title, rep, rep > 1 ? rally.reps : 0);
  drawCourt(ctx);
  const shots = rally.shots.filter((s) => s.rep === rep && (rep === 1 || s.section === 'cycle'));
  const hasSel = shots.some((s) => s.shot.id === selectedShotId);
  shots.forEach((s) => {
    const info = SHOTS[s.shot.type];
    const sel = s.shot.id === selectedShotId;
    drawTrail(
      ctx,
      {
        from: s.from,
        ctrl: curveControl(s.from, s.to),
        to: s.to,
        color: info.color,
        high: info.high,
        alpha: hasSel && !sel ? 0.3 : 1,
        landed: true,
      },
      sel ? 16 : 10,
    );
  });
  if (rep === 1) {
    Object.entries(rally.initial).forEach(([id, pos]) => {
      const pid = id as PlayerId;
      drawPlayer(ctx, pid, pid === 'A' || pid === 'C' ? 'bas' : 'haut', pos, routine.settings.playerStyle);
    });
  }
  // Numéros des coups, au milieu des trajectoires.
  shots.forEach((s, i) => {
    const sel = s.shot.id === selectedShotId;
    const m = toPx(bezier(s.from, curveControl(s.from, s.to), s.to, 0.55));
    ctx.save();
    ctx.globalAlpha = hasSel && !sel ? 0.4 : 1;
    ctx.fillStyle = SHOTS[s.shot.type].color;
    ctx.beginPath();
    ctx.arc(m.x, m.y, sel ? 34 : 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b1220';
    ctx.font = `800 ${sel ? 36 : 30}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), m.x, m.y + 1);
    ctx.restore();
  });
  drawLegend(ctx, usedTypes(routine));
}
