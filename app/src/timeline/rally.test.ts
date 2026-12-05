import { describe, expect, it } from 'vitest';
import { exampleR1, makeShot, newRoutine } from '../domain/factory';
import { buildRally, computeReps } from './rally';
import { sceneAt } from './scene';

describe('R-1 : amorti / contre-amorti en 1c1', () => {
  const rally = buildRally(exampleR1());

  it('déroule le début puis le cycle avec les bons frappeurs', () => {
    const seq = rally.shots.slice(0, 11).map((s) => `${s.hitter}:${s.shot.type}`);
    expect(seq).toEqual([
      'A:service_long',
      'B:degage', 'A:degage', 'B:amorti', 'A:contre_amorti', 'B:lob',
      // Cycle 2 : les rôles se sont inversés, c'est A qui amortit.
      'A:degage', 'B:degage', 'A:amorti', 'B:contre_amorti', 'A:lob',
    ]);
  });

  it('enchaîne 3 répétitions sans dépasser 60 s', () => {
    expect(rally.reps).toBe(3);
    expect(rally.duration).toBeLessThanOrEqual(60);
  });

  it('place les coups selon leur type, dans le camp adverse', () => {
    const [service, degage, , amorti] = rally.shots;
    expect(service.from.y).toBeLessThan(0);
    expect(service.to.y).toBeGreaterThan(5); // service long au fond du camp du haut
    expect(Math.sign(service.to.x)).toBe(-Math.sign(service.from.x)); // en diagonale
    expect(degage.to.y).toBeLessThan(-5); // dégagé au fond du camp du bas
    expect(Math.abs(amorti.to.y)).toBeLessThan(2); // amorti près du filet
  });

  it('parallèle garde le couloir, croisé change de couloir', () => {
    const r = { ...newRoutine('1c1'), cycle: [makeShot('degage'), makeShot('degage', true)] };
    const [a, b] = buildRally(r, 1).shots;
    expect(Math.sign(b.from.x)).toBe(Math.sign(a.to.x));
    expect(Math.sign(b.to.x)).toBe(-Math.sign(b.from.x));
  });

  it('le volant arrive au point de chute et le receveur aussi', () => {
    const s = rally.shots[1];
    const scene = sceneAt(rally, s.t1);
    const b = scene.players.find((p) => p.id === 'A')!;
    expect(Math.hypot(b.pos.x - s.to.x, b.pos.y - s.to.y)).toBeLessThan(0.5);
  });
});

describe('formats à 2 joueurs', () => {
  it('2c1 : dans la paire, frappe le joueur le plus proche du volant', () => {
    const r = {
      ...newRoutine('2c1'),
      cycle: [makeShot('degage'), makeShot('amorti'), makeShot('lob'), makeShot('smash')],
    };
    const rally = buildRally(r, 2);
    rally.shots.forEach((s) => {
      expect(['A', 'C'].includes(s.hitter)).toBe(s.index % 2 === 0);
    });
  });

  it('le frappeur forcé est respecté', () => {
    const r = { ...newRoutine('2c2'), cycle: [makeShot('degage'), { ...makeShot('degage'), hitterOverride: 'D' as const }] };
    expect(buildRally(r, 1).shots[1].hitter).toBe('D');
  });
});

describe('joueur qui commence', () => {
  it('B peut servir depuis le camp du haut, en diagonale', () => {
    const r = { ...exampleR1(), starter: 'B' as const };
    const rally = buildRally(r);
    const [service, next] = rally.shots;
    expect(service.hitter).toBe('B');
    expect(service.from.y).toBeGreaterThan(0);
    expect(service.to.y).toBeLessThan(-5);
    expect(Math.sign(service.to.x)).toBe(-Math.sign(service.from.x));
    expect(next.hitter).toBe('A');
  });

  it('en 2c1, C peut servir', () => {
    const r = { ...newRoutine('2c1'), starter: 'C' as const, opening: [makeShot('service_court')], cycle: [makeShot('lob')] };
    expect(buildRally(r, 1).shots[0].hitter).toBe('C');
  });

  it('un joueur absent du format retombe sur A', () => {
    const r = { ...exampleR1(), starter: 'D' as const };
    expect(buildRally(r).shots[0].hitter).toBe('A');
  });
});

describe('coups à choix (R-2)', () => {
  // R-2 : à la place de l'amorti, le joueur peut dégager ; l'autre redégage, puis il amortit.
  const r1 = exampleR1();
  const r2 = {
    ...r1,
    cycle: r1.cycle.map((s) =>
      s.type === 'amorti'
        ? { ...s, alternatives: [{ shots: ['degage', 'degage', 'amorti'].map((t) => makeShot(t as 'degage')) }] }
        : s,
    ),
  };
  const rally = buildRally(r2);
  const seq = (rep: number) => rally.shots.filter((s) => s.section === 'cycle' && s.rep === rep).map((s) => s.shot.type);

  it('répétition 1 : coup principal ; répétition 2 : la variante, puis la suite reprend', () => {
    expect(rally.reps).toBe(3);
    expect(seq(1)).toEqual(['degage', 'degage', 'amorti', 'contre_amorti', 'lob']);
    expect(seq(2)).toEqual(['degage', 'degage', 'degage', 'degage', 'amorti', 'contre_amorti', 'lob']);
    expect(seq(3)).toEqual(seq(1));
  });

  it('une variante impaire garde le bon joueur pour la suite', () => {
    const contre = rally.shots.filter((s) => s.shot.type === 'contre_amorti');
    const amorti = rally.shots.filter((s) => s.shot.type === 'amorti');
    contre.forEach((c, i) => expect(c.hitter).not.toBe(amorti[i].hitter));
  });

  it('le bandeau « Au choix » apparaît pendant l’option jouée', () => {
    const choiceShot = rally.shots.find((s) => s.choice && s.rep === 2)!;
    expect(choiceShot.choice!.labels).toEqual(['Amorti', 'Dégagé']);
    expect(choiceShot.choice!.chosen).toBe(1);
    const scene = sceneAt(rally, choiceShot.t0 + 0.1);
    expect(scene.choice?.chosen).toBe(1);
    expect(sceneAt(rally, rally.shots[1].t0 + 0.1).choice).toBeNull();
  });

  it('assez de répétitions pour montrer chaque option, même avec un cycle long', () => {
    const long = { ...r2, cycle: [...r2.cycle, ...Array.from({ length: 30 }, () => makeShot('degage'))] };
    expect(buildRally(long).reps).toBeGreaterThanOrEqual(2);
  });
});

describe('répétitions', () => {
  it('1 à 3 répétitions selon la longueur du cycle', () => {
    expect(computeReps(2, 9)).toBe(3);
    expect(computeReps(2, 25)).toBe(2);
    expect(computeReps(2, 80)).toBe(1);
    expect(computeReps(2, 0)).toBe(0);
  });
});
