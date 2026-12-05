import { useEffect, useMemo, useRef, useState } from 'react';
import { SHOTS, SHOT_ORDER, campOf, isService, playersOf } from '../domain/catalog';
import { makeShot } from '../domain/factory';
import { cycleSwapsRoles } from '../domain/rules';
import type { PlayerId, PlayerStyle, Point, Routine, Shot, ShotType, Speed } from '../domain/types';
import { canExport, downloadBlob, exportMp4, fileNameFor } from '../export/exportMp4';
import { saveRoutine } from '../storage/db';
import { T } from '../strings';
import { buildRally, startingPlayer } from '../timeline/rally';
import { Preview } from './Preview';

type Section = 'opening' | 'cycle';

export function Editor({ initial, onClose }: { initial: Routine; onClose: () => void }) {
  const [routine, setRoutine] = useState<Routine>(initial);
  const [section, setSection] = useState<Section>(
    initial.opening.length === 0 && initial.cycle.length === 0 ? 'opening' : 'cycle',
  );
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

  const updateShots = (sec: Section, fn: (shots: Shot[]) => Shot[]) =>
    update((r) => ({ ...r, [sec]: fn(r[sec]) }));

  const updateShot = (sec: Section, id: string, patch: Partial<Shot>) =>
    updateShots(sec, (shots) => shots.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const addShot = (type: ShotType) => {
    const shot = makeShot(type);
    updateShots(section, (shots) => [...shots, shot]);
    setSelected(shot.id);
    // Parcours guidé : après le service du début, on passe directement au cycle.
    if (section === 'opening' && isService(type)) setSection('cycle');
  };

  const move = (sec: Section, index: number, delta: number) =>
    updateShots(sec, (shots) => {
      const j = index + delta;
      if (j < 0 || j >= shots.length) return shots;
      const copy = [...shots];
      [copy[index], copy[j]] = [copy[j], copy[index]];
      return copy;
    });

  const removeShot = (sec: Section, id: string) => {
    updateShots(sec, (shots) => shots.filter((s) => s.id !== id));
    if (selected === id) setSelected(undefined);
  };

  const onCourtClick = (p: Point) => {
    if (!selected) return;
    const sec: Section = routine.opening.some((s) => s.id === selected) ? 'opening' : 'cycle';
    updateShot(sec, selected, { landingOverride: p });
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

  const renderSection = (sec: Section, label: string, hint: string, numberOffset: number) => {
    const shots = routine[sec];
    return (
      <div
        className={`section ${section === sec ? 'active' : ''}`}
        onClick={() => setSection(sec)}
        role="group"
        aria-label={label}
      >
        <div className="section-title">
          <strong>{label}</strong> <span className="muted">({hint})</span>
        </div>
        {shots.length === 0 && <p className="muted small">{T.emptySection}</p>}
        <ol className="shot-list">
          {shots.map((s, i) => {
            const info = SHOTS[s.type];
            const pass = firstPass(s.id);
            const hitterCamp = pass ? campOf(pass.hitter) : 'bas';
            const campPlayers = players[hitterCamp];
            return (
              <li
                key={s.id}
                className={`shot-row ${selected === s.id ? 'selected' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSection(sec);
                  setSelected(s.id);
                  setView('plan');
                }}
              >
                <span className="shot-num">{numberOffset + i + 1}</span>
                <span className="shot-dot" style={{ background: info.color }} />
                <span className="shot-name">
                  {pass && <span className="hitter">{pass.hitter} →</span>} {info.label}
                </span>
                {!isService(s.type) && (
                  <label className="cross" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={s.cross}
                      onChange={(e) => updateShot(sec, s.id, { cross: e.target.checked })}
                    />
                    {T.cross}
                  </label>
                )}
                {campPlayers.length === 2 && pass?.index !== 0 && (
                  <select
                    value={s.hitterOverride ?? ''}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      updateShot(sec, s.id, { hitterOverride: (e.target.value || undefined) as PlayerId | undefined })
                    }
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
                  <button
                    className="btn tiny"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateShot(sec, s.id, { landingOverride: undefined });
                    }}
                  >
                    {T.resetLanding}
                  </button>
                )}
                <span className="row-actions">
                  <button className="btn icon" title={T.moveUp} aria-label={T.moveUp} onClick={(e) => { e.stopPropagation(); move(sec, i, -1); }}>↑</button>
                  <button className="btn icon" title={T.moveDown} aria-label={T.moveDown} onClick={(e) => { e.stopPropagation(); move(sec, i, 1); }}>↓</button>
                  <button className="btn icon danger" title={T.remove} aria-label={T.remove} onClick={(e) => { e.stopPropagation(); removeShot(sec, s.id); }}>✕</button>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    );
  };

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

        <p className="step-hint">{T.addTo(section === 'opening' ? T.opening : T.cycle)}</p>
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
          {exportState.kind === 'running' && (
            <progress value={exportState.p} max={1} />
          )}
          {exportState.kind === 'done' && <p className="ok">{T.exportDone}</p>}
          {exportState.kind === 'error' && <p className="notice">{T.exportError} {exportState.msg}</p>}
        </div>
      </div>
    </div>
  );
}
