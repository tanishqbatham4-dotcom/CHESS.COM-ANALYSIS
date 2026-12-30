import { MoveAnalysis, PlayerStats } from "../types";
import { classificationDot, classificationLabel } from "../classificationUtils";
import { formatEval } from "../chessAnalysis";

export function EvalGraph({
  moves,
  currentPly,
  onSelect,
}: {
  moves: MoveAnalysis[];
  currentPly: number;
  onSelect: (ply: number) => void;
}) {
  const data = [
    { ply: 0, evalCp: 0 },
    ...moves.map((m, i) => ({ ply: i + 1, evalCp: m.evalAfter * 100 })),
  ];
  const max = Math.max(...data.map((d) => Math.abs(d.evalCp)), 300);
  const W = 1000;
  const H = 180;
  const xScale = (ply: number) => (ply / Math.max(1, data.length - 1)) * W;
  const yScale = (cp: number) => H / 2 - (Math.max(-max, Math.min(max, cp)) / max) * (H / 2);

  const points = data
    .map((d) => `${xScale(d.ply).toFixed(1)},${yScale(d.evalCp).toFixed(1)}`)
    .join(" ");
  const areaPath = `M0,${H / 2} L${points.replace(/ /g, " L")} L${W},${H / 2} Z`;

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    onSelect(Math.round(frac * (data.length - 1)));
  };

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-36 cursor-pointer rounded-lg bg-surface"
        onClick={handleClick}
        preserveAspectRatio="none"
      >
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#2a3440" strokeWidth="1" />
        <path d={areaPath} fill="#3d9a5033" />
        <polyline points={points} fill="none" stroke="#4ade80" strokeWidth="2.5" />
        {currentPly > 0 && currentPly < data.length && (
          <line
            x1={xScale(currentPly)}
            y1="0"
            x2={xScale(currentPly)}
            y2={H}
            stroke="#e7edf3"
            strokeWidth="1.5"
            opacity="0.7"
          />
        )}
      </svg>
    </div>
  );
}

export function PlayerSummary({
  name,
  stats,
  rating,
  result,
}: {
  name: string;
  stats: PlayerStats;
  rating?: string;
  result: string;
}) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4">
      <div className="flex items-baseline justify-between mb-3">
        <div className="font-semibold text-[15px]">
          {name} {rating && <span className="text-muted font-normal text-sm">({rating})</span>}
        </div>
        <div className="text-2xl font-bold text-accent-strong">{stats.accuracy}%</div>
      </div>
      <div className="text-xs text-muted mb-2">Accuracy &middot; {result}</div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {[
          "brilliant",
          "great",
          "best",
          "excellent",
          "good",
          "book",
          "inaccuracy",
          "mistake",
          "miss",
          "blunder",
          "forced",
        ].map((cls) => {
          const n = stats.counts[cls] ?? 0;
          if (n === 0 && cls !== "blunder" && cls !== "mistake") return null;
          return (
            <span key={cls} className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ background: classificationDot(cls) }}
              />
              <span className="text-muted">{classificationLabel(cls)}</span>
              <span className="font-semibold">{n}</span>
            </span>
          );
        })}
        <span className="flex items-center gap-1.5">
          <span className="text-muted">Avg. loss</span>
          <span className="font-semibold">{stats.avgCpl}</span>
        </span>
      </div>
    </div>
  );
}

export function MoveRow({
  move,
  active,
  onClick,
}: {
  move: MoveAnalysis;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm rounded-md transition-colors text-left ${
        active ? "bg-surface-2" : "hover:bg-surface"
      }`}
    >
      <span className="w-8 text-muted text-xs font-mono">
        {move.moveNumber}
        {move.color === "white" ? "." : "..."}
      </span>
      <span className="font-mono font-medium w-16">{move.san}</span>
      <span
        className="w-2 h-2 rounded-full"
        style={{ background: classificationDot(move.classification) }}
        title={classificationLabel(move.classification)}
      />
      <span className="text-xs text-muted flex-1">{classificationLabel(move.classification)}</span>
      <span className="text-xs font-mono text-muted">{formatEval(move.evalAfter * 100, null)}</span>
    </button>
  );
}
