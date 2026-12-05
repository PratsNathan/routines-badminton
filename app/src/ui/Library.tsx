import { useEffect, useRef, useState } from 'react';
import { newId } from '../domain/factory';
import type { Routine } from '../domain/types';
import { downloadBlob } from '../export/exportMp4';
import {
  backupReminder,
  deleteRoutine,
  exportBackup,
  importBackup,
  listRoutines,
  saveRoutine,
} from '../storage/db';
import { T } from '../strings';

export function Library({ onNew, onOpen }: { onNew: () => void; onOpen: (r: Routine) => void }) {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [reminder, setReminder] = useState(backupReminder());
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = async () => setRoutines(await listRoutines());
  useEffect(() => {
    refresh();
  }, []);

  const duplicate = async (r: Routine) => {
    const now = new Date().toISOString();
    await saveRoutine({ ...structuredClone(r), id: newId(), title: r.title + T.copySuffix, createdAt: now, updatedAt: now });
    refresh();
  };

  const remove = async (r: Routine) => {
    if (!confirm(T.confirmDelete(r.title))) return;
    await deleteRoutine(r.id);
    refresh();
  };

  const backup = async () => {
    downloadBlob(await exportBackup(), `sauvegarde-routines-${new Date().toISOString().slice(0, 10)}.json`);
    setReminder(backupReminder());
  };

  const restore = async (file: File) => {
    try {
      setMessage(T.importDone(await importBackup(file)));
      refresh();
    } catch {
      setMessage(T.importError);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>🏸 {T.appTitle}</h1>
          <p className="muted">{T.appSubtitle}</p>
        </div>
        <button className="btn primary big" onClick={onNew}>
          {T.newRoutine}
        </button>
      </header>

      {reminder && routines.length > 0 && (
        <div className="notice">{reminder === 'never' ? T.backupNever : T.backupReminder}</div>
      )}
      {message && <div className="notice">{message}</div>}

      {routines.length === 0 ? (
        <p className="muted empty">{T.emptyLibrary}</p>
      ) : (
        <ul className="routine-list">
          {routines.map((r) => (
            <li key={r.id} className="routine-card">
              <button className="routine-main" onClick={() => onOpen(r)}>
                <span className="format-badge">{T.formatLabel[r.format]}</span>
                <strong>{r.title}</strong>
                <span className="muted small">{T.updatedOn(new Date(r.updatedAt).toLocaleDateString('fr-FR'))}</span>
              </button>
              <div className="routine-actions">
                <button className="btn" onClick={() => onOpen(r)}>{T.open}</button>
                <button className="btn" onClick={() => duplicate(r)}>{T.duplicate}</button>
                <button className="btn danger" onClick={() => remove(r)}>{T.delete}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <footer className="backup">
        <button className="btn" onClick={backup}>{T.backupExport}</button>
        <button className="btn" onClick={() => fileInput.current?.click()}>{T.backupImport}</button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) restore(f);
            e.target.value = '';
          }}
        />
      </footer>
    </div>
  );
}
