import { useEffect, useState } from 'react';
import { exampleR1, newRoutine } from '../domain/factory';
import type { Format, Routine } from '../domain/types';
import { listRoutines, saveRoutine } from '../storage/db';
import { Editor } from './Editor';
import { FormatPicker } from './FormatPicker';
import { Library } from './Library';

type Screen = { kind: 'library' } | { kind: 'format' } | { kind: 'editor'; routine: Routine };

const SEEDED_KEY = 'routines-badminton:seeded';

// Au tout premier lancement, on ajoute la routine d'exemple R-1 pour montrer le fonctionnement.
// Promesse unique au niveau du module : l'ajout ne peut pas se faire deux fois.
let seeding: Promise<void> | null = null;
function seedOnce() {
  seeding ??= (async () => {
    if (localStorage.getItem(SEEDED_KEY)) return;
    localStorage.setItem(SEEDED_KEY, '1');
    if ((await listRoutines()).length === 0) await saveRoutine(exampleR1());
  })();
  return seeding;
}

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'library' });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    seedOnce().then(() => setReady(true));
  }, []);

  if (!ready) return null;

  switch (screen.kind) {
    case 'library':
      return (
        <Library
          onNew={() => setScreen({ kind: 'format' })}
          onOpen={(routine) => setScreen({ kind: 'editor', routine })}
        />
      );
    case 'format':
      return (
        <FormatPicker
          onBack={() => setScreen({ kind: 'library' })}
          onPick={async (format: Format) => {
            const routine = newRoutine(format);
            await saveRoutine(routine);
            setScreen({ kind: 'editor', routine });
          }}
        />
      );
    case 'editor':
      return <Editor initial={screen.routine} onClose={() => setScreen({ kind: 'library' })} />;
  }
}
