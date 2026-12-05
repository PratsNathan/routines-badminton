import { useEffect, useMemo, useRef, useState } from 'react';
import { SHOTS, SHOT_ORDER, campOf, isService, playersOf } from '../domain/catalog';
import { makeShot } from '../domain/factory';
import { cycleSwapsRoles } from '../domain/rules';
import type { PlayerId, PlayerStyle, Point, Routine, Shot, ShotType, Speed } from '../domain/types';
import { canExport, downloadBlob, exportMp4, fileNameFor } from '../export/exportMp4';
import { saveRoutine } from '../storage/db';
import { T } from '../strings';
import { MAX_ALTERNATIVES, buildRally, startingPlayer } from '../timeline/rally';
import { Preview } from './Preview';

type Section = 'opening' | 'cycle';

/** Liste où la palette ajoute les coups : le début, le cycle, ou une variante d'un coup du cycle. */
interface Target {
  sec: Section;
  parentId?: string;
  alt?: number;
}

const sameTarget = (a: Target, b: Target) => a.sec === b.sec && a.parentId === b.parentId && a.alt === b.alt;

/** Applique `fn` à chaque coup de la routine, variantes comprises. */
function mapAllShots(r: Routine, fn: (s: Shot) => Shot): Routine {
  const deep = (s: Shot): Shot => {
    const m = fn(s);
    return m.alternatives ? { ...m, alternatives: m.alternatives.map((b) => ({ shots: b.shots.map(deep) })) } : m;
  };
  return { ...r, opening: r.opening.map(deep), cycle: r.cycle.map(deep) };
}

export function Editor({ initial, onClose }: { initial: Routine; onClose: () => void }) {
  const [routine, setRoutine] = useState<Routine>(initial);
  const [target, setTarget] = useState<Target>({
    sec: initial.opening.length === 0 && initial.cycle.length === 0 ? 'opening' : 'cycle',
  });
  const [selected, setSelected] = useState<string | undefined>();
  const [view, setView] = useState<'play' | 'plan'>('play');
  const [exportState, setExportState] = useState<
    { kind: 'idle' } | { kind: 'running'; p: number } | { kind: 'done' } | { kind: 'error'; msg: string }
  >({ kind: 'idle' });
  const [exportSupported, setExportSupported] = useState<boolean | null>(null);

  useEffect(() => {
    canExport().then(setExportSupported);
  }, []);

  // Sauvegarde automatique (SPEC §6), légèrement différée pour ne pas écrire à chaque frappe de clavier.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => saveRoutine(routine), 300);
    return () => clearTimeout(id);
  }, [routine]);

  const rally = useMemo(() => buildRally(routine), [routine]);
  const players = playersOf(routine.format);

  const update = (fn: (r: Routine) => Routine) =>
    setRoutine((r) => ({ ...fn(r), updatedAt: new Date().toISOString() }));

  /** Modifie la liste désignée par `tg` (début, cycle ou variante). */
  const updateList = (tg: Target, fn: (shots: Shot[]) => Shot[]) =>
    update((r) => {
      if (!tg.parentId) return { ...r, [tg.sec]: fn(r[tg.sec]) };
      return {
        ...r,
        cycle: r.cycle.map((s) =>
          s.id === tg.parentId
            ? { ...s, alternatives: (s.alternatives ?? []).map((b, k) => (k === tg.alt ? { shots: fn(b.shots) } : b)) }
            : s,
        ),
      };
    });

  const updateShot = (id: string, patch: Partial<Shot>) =>
    update((r) => mapAllShots(r, (s) => (s.id === id ? { ...s, ...patch } : s)));

  const addShot = (type: ShotType) => {
    const shot = makeShot(type);
    updateList(target, (shots) => [...shots, shot]);
    setSelected(shot.id);
    // Parcours guidé : après le service du début, on passe directement au cycle.
    if (target.sec === 'opening' && isService(type)) setTarget({ sec: 'cycle' });
  };

  const move = (tg: Target, index: number, delta: number) =>
    updateList(tg, (shots) => {
      const j = index + delta;
      if (j < 0 || j >= shots.length) return shots;
      const copy = [...shots];
      [copy[index], copy[j]] = [copy[j], copy[index]];
      return copy;
    });

  const removeShot = (tg: Target, id: string) => {
    updateList(tg, (shots) => shots.filter((s) => s.id !== id));
    if (selected === id) setSelected(undefined);
    if (target.parentId === id) setTarget({ sec: 'cycle' });
  };

  const addChoice = (parent: Shot) => {
    const alt = parent.alternatives?.length ?? 0;
    updateShot(parent.id, { alternatives: [...(parent.alternatives ?? []), { shots: [] }] });
    setTarget({ sec: 'cycle', parentId: parent.id, alt });
  };

  const removeChoice = (parent: Shot, alt: number) => {
    updateShot(parent.id, { alternatives: (parent.alternatives ?? []).filter((_, k) => k !== alt) });
    setTarget({ sec: 'cycle' });
  };

  const onCourtClick = (p: Point) => {
    if (selected) updateShot(selected, { landingOverride: p });
  };

  const doExport = async () => {
    setExportState({ kind: 'running', p: 0 });
    try {
      const blob = await exportMp4(routine, (p) => setExportState({ kind: 'running', p }));
      downloadBlob(blob, fileNameFor(routine));
      setExportState({ kind: 'done' });
    } catch (e) {
      setExportState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) });
    }
  };

  /** Premier passage de chaque coup dans le rally : frappeur calculé. */
  const firstPass = (id: string) => rally.shots.find((s) => s.shot.id === id);
  const hasShots = routine.opening.length + routine.cycle.length > 0;

  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  const renderRow = (s: Shot, i: number, tg: Target, num: string, allowChoice: boolean) => {
    const info = SHOTS[s.type];
    const pass = firstPass(s.id);
    const campPlayers = players[pass ? campOf(pass.hitter) : 'bas'];
    const alts = s.alternatives ?? [];
    return (
      <li key={s.id} className="shot-item">
        <div
          className={`shot-row ${selected === s.id ? 'selected' : ''}`}
          onClick={stop(() => {
            setTarget(tg);
            setSelected(s.id);
            setView('plan');
          })}
        >
          <span className="shot-num">{num}</span>
          <span className="shot-dot" style={{ background: info.color }} />
          <span className="shot-name">
            {/* Pas de frappeur sur les variantes : elles sont jouées à une autre répétition, rôles inversés. */}
            {pass && !tg.parentId && <span className="hitter">{pass.hitter} →</span>} {info.label}
          </span>
          {!isService(s.type) && (
            <label className="cross" onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" checked={s.cross} onChange={(e) => updateShot(s.id, { cross: e.target.checked })} />
              {T.cross}
            </label>
          )}
          {!tg.parentId && campPlayers.length === 2 && pass?.index !== 0 && (
            <select
              value={s.hitterOverride ?? ''}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => updateShot(s.id, { hitterOverride: (e.target.value || undefined) as PlayerId | undefined })}
            >
              <option value="">{T.auto}</option>
              {campPlayers.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}
          {s.landingOverride && (
            <button className="btn tiny" onClick={stop(() => updateShot(s.id, { landingOverride: undefined }))}>
              {T.resetLanding}
            </button>
          )}
          {allowChoice && alts.length < MAX_ALTERNATIVES && (
            <button className="btn tiny choice-btn" title={T.addChoiceTitle} onClick={stop(() => addChoice(s))}>
              {T.addChoice}
            </button>
          )}
          <span className="row-actions">
            <button className="btn icon" title={T.moveUp} aria-label={T.moveUp} onClick={stop(() => move(tg, i, -1))}>↑</button>
            <button className="btn icon" title={T.moveDown} aria-label={T.moveDown} onClick={stop(() => move(tg, i, 1))}>↓</button>
            <button className="btn icon danger" title={T.remove} aria-label={T.remove} onClick={stop(() => removeShot(tg, s.id))}>✕</button>
          </span>
        </div>
        {alts.map((b, k) => {
          const altTarget: Target = { sec: 'cycle', parentId: s.id, alt: k };
          return (
            <div
              key={k}
              className={`choice-box ${sameTarget(target, altTarget) ? 'active' : ''}`}
              onClick={stop(() => setTarget(altTarget))}
            >
              <div className="choice-title">
                <strong>{T.choiceOr}</strong> <span className="muted small">({T.choiceHint})</span>
                <button className="btn tiny danger" onClick={stop(() => removeChoice(s, k))}>
                  {T.removeChoice}
                </button>
              </div>
              {b.shots.length === 0 && <p className="muted small">{T.choiceEmpty}</p>}
              <ol className="shot-list">
                {b.shots.map((x, j) => renderRow(x, j, altTarget, `${num}.${j + 1}`, false))}
              </ol>
              {b.shots.length > 0 && b.shots.length % 2 === 0 && (
                <p className="roles warn small">{T.choiceEven(b.shots.length)}</p>
              )}
            </div>
          );
        })}
      </li>
    );
  };

  const renderSection = (sec: Section, label: string, hint: string, numberOffset: number) => {
    const shots = routine[sec];
    const tg: Target = { sec };
    return (
      <div
        className={`section ${sameTarget(target, tg) ? 'active' : ''}`}
        onClick={() => setTarget(tg)}
        role="group"
        aria-label={label}
      >
        <div className="section-title">
          <strong>{label}</strong> <span className="muted">({hint})</span>
        </div>
        {shots.length === 0 && <p className="muted small">{T.emptySection}</p>}
        <ol className="shot-list">
          {shots.map((s, i) => renderRow(s, i, tg, String(numberOffset + i + 1), sec === 'cycle'))}
        </ol>
      </div>
    );
  };

  const targetParent = target.parentId ? routine.cycle.find((s) => s.id === target.parentId) : undefined;
  const paletteHint = targetParent
    ? T.addToChoice(SHOTS[targetParent.type].label)
    : T.addTo(target.sec === 'opening' ? T.opening : T.cycle);

  const n = routine.cycle.length;

  return (
    <div className="editor">
      <div className="editor-preview">
        <div className="view-toggle">
          <button className={`btn ${view === 'play' ? 'primary' : ''}`} onClick={() => setView('play')}>{T.viewPlay}</button>
          <button className={`btn ${view === 'plan' ? 'primary' : ''}`} onClick={() => setView('plan')}>{T.viewPlan}</button>
        </div>
        <Preview routine={routine} rally={rally} mode={view} selectedShotId={selected} onCourtClick={onCourtClick} />
        <p className="muted small center">{T.durationInfo(rally.duration, rally.reps)}</p>
      </div>

      <div className="editor-panel">
        <button className="btn link" onClick={onClose}>{T.library}</button>
        <label className="field">
          <span>{T.titleLabel}</span>
          <input value={routine.title} onChange={(e) => update((r) => ({ ...r, title: e.target.value }))} />
        </label>
        <div className="muted small">{T.formatLabel[routine.format]}</div>
        <div className="field">
          <span>{T.starter}</span>
          <div className="starter-choice">
            {[...players.bas, ...players.haut].map((p) => (
              <button
                key={p}
                className={`btn ${startingPlayer(routine) === p ? 'primary' : ''}`}
                onClick={() => update((r) => ({ ...r, starter: p }))}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <p className="step-hint">{paletteHint}</p>
        <div className="palette">
          {SHOT_ORDER.map((t) => (
            <button key={t} className="shot-btn" style={{ borderColor: SHOTS[t].color }} onClick={() => addShot(t)}>
              <span className="shot-dot" style={{ background: SHOTS[t].color }} />
              {SHOTS[t].label}
            </button>
          ))}
        </div>

        {renderSection('opening', T.opening, T.openingHint, 0)}
        {renderSection('cycle', T.cycle, T.cycleHint, routine.opening.length)}

        <p className={`roles ${n === 0 ? 'warn' : cycleSwapsRoles(n) ? 'ok' : 'warn'}`}>
          {n === 0 ? T.cycleEmpty : cycleSwapsRoles(n) ? T.rolesSwap(n) : T.rolesKeep(n)}
        </p>
        <p className="muted small">{T.adjustHint}</p>

        <div className="settings">
          <label className="field inline">
            <span>{T.speed}</span>
            <select
              value={routine.settings.speed}
              onChange={(e) => update((r) => ({ ...r, settings: { ...r.settings, speed: e.target.value as Speed } }))}
            >
              {(['lent', 'normal', 'rapide'] as Speed[]).map((s) => (
                <option key={s} value={s}>{T.speedLabels[s]}</option>
              ))}
            </select>
          </label>
          <label className="field inline">
            <span>{T.playerStyle}</span>
            <select
              value={routine.settings.playerStyle}
              onChange={(e) =>
                update((r) => ({ ...r, settings: { ...r.settings, playerStyle: e.target.value as PlayerStyle } }))
              }
            >
              {(['rond', 'bonhomme'] as PlayerStyle[]).map((s) => (
                <option key={s} value={s}>{T.styleLabels[s]}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="export">
          {exportSupported === false ? (
            <p className="notice">{T.exportUnsupported}</p>
          ) : (
            <button
              className="btn primary big"
              disabled={!hasShots || exportState.kind === 'running' || exportSupported === null}
              onClick={doExport}
            >
              {exportState.kind === 'running' ? T.exporting(exportState.p) : T.exportVideo}
            </button>
          )}
          {!hasShots && <p className="muted small">{T.exportNeedsShots}</p>}
          {exportState.kind === 'running' && <progress value={exportState.p} max={1} />}
          {exportState.kind === 'done' && <p className="ok">{T.exportDone}</p>}
          {exportState.kind === 'error' && <p className="notice">{T.exportError} {exportState.msg}</p>}
        </div>
      </div>
    </div>
  );
}
