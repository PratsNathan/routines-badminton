// Export MP4 1080 × 1920, 30 fps, H.264, sans audio (SPEC §7.1, §9).
// Rendu image par image hors temps réel → résultat déterministe, indépendant de la vitesse de la machine.
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo } from 'mediabunny';
import type { Routine } from '../domain/types';
import { H, W, renderFrame } from '../render2d/render';
import { buildRally } from '../timeline/rally';

export const FPS = 30;

export async function canExport(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    return await canEncodeVideo('avc', { width: W, height: H, quality: QUALITY_HIGH });
  } catch {
    return false;
  }
}

export async function exportMp4(routine: Routine, onProgress: (p: number) => void): Promise<Blob> {
  const rally = buildRally(routine);
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY_HIGH, keyFrameInterval: 1 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();

  const frames = Math.ceil(rally.duration * FPS);
  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    renderFrame(ctx, routine, rally, t);
    await source.add(t, 1 / FPS);
    if (i % 10 === 0) onProgress(i / frames);
  }
  source.close();
  await output.finalize();
  onProgress(1);
  return new Blob([target.buffer!], { type: 'video/mp4' });
}

/** Nom de fichier lisible : « routine-amorti-contre-amorti.mp4 ». */
export function fileNameFor(routine: Routine): string {
  const slug = routine.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `routine-${slug || 'sans-titre'}.mp4`;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
