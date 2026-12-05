import { FORMATS, playersOf } from '../domain/catalog';
import type { Format } from '../domain/types';
import { T } from '../strings';

/** Mini-schéma du terrain avec les joueurs de chaque camp. */
function FormatDiagram({ format }: { format: Format }) {
  const p = playersOf(format);
  const dots = (n: number, y: number, fill: string, stroke: string) =>
    (n === 1 ? [30] : [18, 42]).map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={7} fill={fill} stroke={stroke} strokeWidth={2} />);
  return (
    <svg viewBox="0 0 60 110" width={72} height={132} aria-hidden>
      <rect x={2} y={2} width={56} height={106} rx={3} fill="#2b3a4a" stroke="#fff" strokeWidth={2} />
      <line x1={0} y1={55} x2={60} y2={55} stroke="#fff" strokeWidth={3} />
      {dots(p.haut.length, 28, '#1e293b', '#fff')}
      {dots(p.bas.length, 82, '#f8fafc', '#94a3b8')}
    </svg>
  );
}

export function FormatPicker({ onPick, onBack }: { onPick: (f: Format) => void; onBack: () => void }) {
  return (
    <div className="page">
      <button className="btn link" onClick={onBack}>{T.back}</button>
      <h1>{T.chooseFormat}</h1>
      <p className="muted">{T.chooseFormatHint}</p>
      <div className="format-grid">
        {FORMATS.map((f) => (
          <button key={f} className="format-tile" onClick={() => onPick(f)}>
            <FormatDiagram format={f} />
            <span>{T.formatLabel[f]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
