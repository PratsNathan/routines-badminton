// Stockage des routines dans le navigateur (IndexedDB) + sauvegarde/restauration en fichier JSON (SPEC §8).
import type { Routine } from '../domain/types';

const DB_NAME = 'routines-badminton';
const STORE = 'routines';
const LAST_BACKUP_KEY = 'routines-badminton:last-backup';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const listRoutines = async () =>
  (await tx<Routine[]>('readonly', (s) => s.getAll())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
export const saveRoutine = (r: Routine) => tx('readwrite', (s) => s.put(r));
export const deleteRoutine = (id: string) => tx('readwrite', (s) => s.delete(id));

interface Backup {
  app: 'routines-badminton';
  version: 1;
  exportedAt: string;
  routines: Routine[];
}

export async function exportBackup(): Promise<Blob> {
  const backup: Backup = {
    app: 'routines-badminton',
    version: 1,
    exportedAt: new Date().toISOString(),
    routines: await listRoutines(),
  };
  localStorage.setItem(LAST_BACKUP_KEY, backup.exportedAt);
  return new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
}

/** Restaure les routines d'un fichier de sauvegarde (celles qui existent déjà sont remplacées). */
export async function importBackup(file: File): Promise<number> {
  const data = JSON.parse(await file.text()) as Partial<Backup>;
  if (data.app !== 'routines-badminton' || !Array.isArray(data.routines)) throw new Error('invalid backup');
  for (const r of data.routines) await saveRoutine(r);
  return data.routines.length;
}

/** 'never' si jamais sauvegardé, 'old' si plus de 30 jours, null sinon. */
export function backupReminder(): 'never' | 'old' | null {
  const last = localStorage.getItem(LAST_BACKUP_KEY);
  if (!last) return 'never';
  return Date.now() - new Date(last).getTime() > 30 * 24 * 3600 * 1000 ? 'old' : null;
}
