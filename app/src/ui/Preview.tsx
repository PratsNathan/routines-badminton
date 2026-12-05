import { useEffect, useRef } from 'react';
import type { Point, Routine } from '../domain/types';
import { H, W, fromPx, renderFrame, renderPlan } from '../render2d/render';
import type { Rally } from '../timeline/rally';

interface Props {
  routine: Routine;
  rally: Rally;
  mode: 'play' | 'plan';
  selectedShotId?: string;
  onCourtClick?: (p: Point) => void;
}

/** Aperçu : exactement le même rendu que la vidéo exportée, mis à l'échelle de l'écran. */
export function Preview({ routine, rally, mode, selectedShotId, onCourtClick }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    if (mode === 'plan') {
      renderPlan(ctx, routine, rally, selectedShotId);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = ((now - start) / 1000) % Math.max(rally.duration, 0.1);
      renderFrame(ctx, routine, rally, t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [routine, rally, mode, selectedShotId]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== 'plan' || !onCourtClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    onCourtClick(fromPx(x, y));
  };

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className={`preview-canvas ${mode === 'plan' && selectedShotId ? 'clickable' : ''}`}
      onClick={handleClick}
    />
  );
}
