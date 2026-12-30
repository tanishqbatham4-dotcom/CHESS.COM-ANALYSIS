import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FlipHorizontal,
  Loader2,
  RotateCcw,
  Swords,
  Upload,
  User,
} from "lucide-react";
import { AnalyzedGame, CLASSIFICATION_META } from "./types";
import {
  ParsedGame,
  analyzeGame,
  fetchLatestGames,
  formatEval,
  OnlineGameMeta,
  parsePgn,
  evalToWhitePovCp,
} from "./chessAnalysis";
import { EvalGraph, MoveRow, PlayerSummary } from "./components/panels";
import { Engine, EvalResult } from "./engine";

type Screen = "import" | "loading" | "report";

interface PgnMeta extends OnlineGameMeta {
  parsed: ParsedGame;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("import");
  const [site, setSite] = useState<"chesscom" | "lichess" | "pgn">("chesscom");
  const [username, setUsername] = useState("");
  const [games, setGames] = useState<PgnMeta[]>([]);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [analyzed, setAnalyzed] = useState<AnalyzedGame | null>(null);

  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showBestMove, setShowBestMove] = useState(true);
  const [positionEval, setPositionEval] = useState<EvalResult | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);

  const boardFen = useMemo(() => {
    if (!analyzed) return new Chess().fen();
    if (ply === 0) return new Chess().fen();
    return analyzed.moves[ply - 1].fen;
  }, [analyzed, ply]);

  const currentMove = ply > 0 ? analyzed?.moves[ply - 1] : null;

  // live eval of the current position, engine at full strength
  useEffect(() => {
    if (!analyzed) return;
    let cancelled = false;
    setEvalLoading(true);
    const t = setTimeout(async () => {
      try {
        const engine = Engine.get();
        const res = await engine.analyzePosition(boardFen, 18);
        if (!cancelled) setPositionEval(res);
      } catch {
        if (!cancelled) setPositionEval(null);
      } finally {
        if (!cancelled) setEvalLoading(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [boardFen, analyzed]);

  const fetchGames = useCallback(async () => {
    setFetchError("");
    setFetching(true);
    setGames([]);
    try {
      const fetched = await fetchLatestGames(
        site === "lichess" ? "lichess" : "chesscom",
        username,
        15
      );
      const metas: PgnMeta[] = [];
      for (const g of fetched) {
        const parsed = parsePgn(g.pgn);
        if (parsed) metas.push({ ...g, parsed });
      }
      if (metas.length === 0) throw new Error("Could not read any games for this user");
      setGames(metas);
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setFetching(false);
    }
  }, [site, username]);

  const loadPgn = useCallback(() => {
    setFetchError("");
    const text = window.prompt("Paste your PGN below:");
    if (!text) return;
    const parsed = parsePgn(text);
    if (!parsed) {
      setFetchError("Could not read that PGN");
      return;
    }
    setGames([
      {
        parsed,
        url: "",
        pgn: text,
        white: parsed.info.white,
        black: parsed.info.black,
        result: parsed.info.result,
        endTime: parsed.info.date,
        timeControl: parsed.info.timeControl,
      },
    ]);
  }, []);

  const startAnalysis = useCallback(
    async (meta: PgnMeta) => {
      setScreen("loading");
      setProgress({ done: 0, total: 0 });
      try {
        const result = await analyzeGame(meta.parsed, 16, (done, total) =>
          setProgress({ done, total })
        );
        setAnalyzed(result);
        setPly(0);
        setScreen("report");
      } catch (e) {
        setFetchError(e instanceof Error ? e.message : "Analysis failed");
        setScreen("import");
      }
    },
    []
  );

  const backToImport = () => {
    setAnalyzed(null);
    setGames([]);
    setScreen("import");
    setFetchError("");
  };

  useEffect(() => {
    if (screen !== "report") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") setPly((p) => Math.max(0, p - 1));
      if (e.key === "ArrowRight") setPly((p) => Math.min(analyzed?.moves.length ?? 0, p + 1));
      if (e.key === "f") setFlipped((f) => !f);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, analyzed]);

  if (screen === "import" || screen === "loading") {
    return (
      <div className="min-h-full flex flex-col items-center px-4 py-12 fade-in">
        <div className="w-full max-w-2xl">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center">
              <Swords className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Chess Game Analysis</h1>
              <p className="text-sm text-muted">Full-strength Stockfish review of any game</p>
            </div>
          </div>

          {screen === "loading" ? (
            <div className="bg-surface border border-border rounded-2xl p-8 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-accent-strong" />
              <div className="font-semibold mb-1">Analyzing with Stockfish at full strength</div>
              <div className="text-sm text-muted mb-4">
                {progress.total > 0
                  ? `Position ${progress.done} of ${progress.total}`
                  : "Warming up the engine…"}
              </div>
              {progress.total > 0 && (
                <div className="w-full h-2 bg-surface-2 rounded-full overflow-hidden max-w-sm mx-auto">
                  <div
                    className="h-full bg-accent-strong rounded-full transition-all"
                    style={{ width: `${(progress.done / progress.total) * 100}%` }}
                  />
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="bg-surface border border-border rounded-2xl p-6 mb-4">
                <div className="flex gap-2 mb-4">
                  {(
                    [
                      { id: "chesscom", label: "Chess.com" },
                      { id: "lichess", label: "Lichess" },
                      { id: "pgn", label: "Paste PGN" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSite(t.id)}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                        site === t.id ? "bg-accent text-white" : "bg-surface-2 text-muted hover:text-text"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {site !== "pgn" ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      fetchGames();
                    }}
                    className="flex gap-2"
                  >
                    <div className="relative flex-1">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                      <input
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={
                          site === "chesscom" ? "Chess.com username" : "Lichess username"
                        }
                        className="w-full bg-surface-2 border border-border rounded-lg pl-9 pr-3 py-2.5 text-sm outline-none focus:border-accent transition-colors"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={fetching || !username.trim()}
                      className="px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-strong text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {fetching ? "Loading…" : "Find games"}
                    </button>
                  </form>
                ) : (
                  <button
                    onClick={loadPgn}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-strong text-white text-sm font-semibold transition-colors"
                  >
                    <Upload className="w-4 h-4" /> Paste a PGN
                  </button>
                )}

                {fetchError && <div className="mt-3 text-sm text-red-400">{fetchError}</div>}
              </div>

              {games.length > 0 && (
                <div className="bg-surface border border-border rounded-2xl overflow-hidden fade-in">
                  <div className="px-6 py-3 border-b border-border text-sm text-muted">
                    Recent games — pick one to review
                  </div>
                  <div className="divide-y divide-border">
                    {games.map((g, i) => (
                      <button
                        key={i}
                        onClick={() => startAnalysis(g)}
                        className="w-full px-6 py-3 flex items-center justify-between hover:bg-surface-2 transition-colors text-left"
                      >
                        <div>
                          <div className="text-sm font-medium">
                            {g.white} vs {g.black}
                          </div>
                          <div className="text-xs text-muted">
                            {g.endTime} &middot; {g.timeControl}
                            {g.parsed.info.opening ? ` · ${g.parsed.info.opening}` : ""}
                          </div>
                        </div>
                        <div className="text-sm font-semibold text-accent-strong">{g.result}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // ---- report screen ----
  const maxPly = analyzed?.moves.length ?? 0;
  const whiteName = analyzed?.info.white ?? "White";
  const blackName = analyzed?.info.black ?? "Black";
  const boardOrientation = flipped ? "black" : "white";

  const evalBarPct = (() => {
    if (positionEval) {
      const cp = evalToWhitePovCp(positionEval);
      return Math.max(2, Math.min(98, 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1)));
    }
    if (currentMove) {
      const cp = currentMove.evalAfter * 100;
      return Math.max(2, Math.min(98, 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1)));
    }
    return 50;
  })();

  const bestArrow =
    showBestMove && positionEval?.bestMoveUci && ply < maxPly
      ? [
          {
            startSquare: positionEval.bestMoveUci.slice(0, 2),
            endSquare: positionEval.bestMoveUci.slice(2, 4),
            color: "#4ade80",
          },
        ]
      : [];

  const lastMoveSquares = currentMove
    ? { from: currentMove.uci.slice(0, 2), to: currentMove.uci.slice(2, 4) }
    : undefined;

  const boardPosition = useMemo(() => {
    const chess = new Chess(boardFen);
    const out: Record<string, string> = {};
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq) out[sq.square] = sq.color === "w" ? sq.type.toUpperCase() : sq.type;
      }
    }
    return out;
  }, [boardFen]);

  return (
    <div className="min-h-full fade-in">
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={backToImport}
            className="flex items-center gap-2 text-sm text-muted hover:text-text transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> New analysis
          </button>
          <div className="text-sm text-muted">
            {whiteName} vs {blackName} &middot; {analyzed?.info.result} &middot;{" "}
            {analyzed?.info.date}
            {analyzed?.info.opening ? ` · ${analyzed.info.opening}` : ""}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 mb-6">
          <PlayerSummary
            name={whiteName}
            rating={analyzed?.info.whiteRating}
            stats={analyzed!.whiteStats}
            result={analyzed!.info.result}
          />
          <PlayerSummary
            name={blackName}
            rating={analyzed?.info.blackRating}
            stats={analyzed!.blackStats}
            result={analyzed!.info.result}
          />
        </div>

        <div className="mb-6">
          <EvalGraph moves={analyzed!.moves} currentPly={ply} onSelect={setPly} />
        </div>

        <div className="grid lg:grid-cols-[320px_1fr_280px] gap-6">
          <div className="bg-surface border border-border rounded-2xl overflow-hidden flex flex-col max-h-[560px]">
            <div className="px-4 py-3 border-b border-border text-sm text-muted">Moves</div>
            <div className="overflow-y-auto py-1">
              {analyzed!.moves.map((m, i) => (
                <MoveRow key={i} move={m} active={ply === i + 1} onClick={() => setPly(i + 1)} />
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center">
            <div className="flex items-center gap-3 mb-3 w-full max-w-[520px]">
              <div className="flex-1 flex items-center gap-2">
                <span className="text-xs text-muted">White</span>
                <div className="flex-1 h-3 rounded-sm bg-neutral-700 relative overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-white transition-all duration-300"
                    style={{ width: `${evalBarPct}%` }}
                  />
                </div>
                <span className="text-xs text-muted">Black</span>
              </div>
              <span className="text-xs font-mono font-semibold min-w-[46px] text-right">
                {evalLoading
                  ? "…"
                  : positionEval
                  ? formatEval(evalToWhitePovCp(positionEval), positionEval.mate)
                  : currentMove
                  ? formatEval(currentMove.evalAfter * 100, null)
                  : "0.0"}
              </span>
            </div>

            <div className="w-full max-w-[520px]">
              <Chessboard
                options={{
                  position: boardFen,
                  boardOrientation: boardOrientation,
                  arrows: bestArrow,
                  squareStyles: lastMoveSquares
                    ? {
                        [lastMoveSquares.from]: { backgroundColor: "rgba(74, 222, 128, 0.35)" },
                        [lastMoveSquares.to]: { backgroundColor: "rgba(74, 222, 128, 0.35)" },
                      }
                    : {},
                  animationDurationInMs: 200,
                  allowDragging: false,
                  boardStyle: { borderRadius: "12px", overflow: "hidden" },
                  darkSquareStyle: { backgroundColor: "#5d7a5d" },
                  lightSquareStyle: { backgroundColor: "#e8ecd8" },
                }}
              />
            </div>

            <div className="flex items-center gap-2 mt-4">
              <button
                onClick={() => setPly(0)}
                className="p-2 rounded-lg bg-surface hover:bg-surface-2 transition-colors"
                title="Start"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPly((p) => Math.max(0, p - 1))}
                className="p-2 rounded-lg bg-surface hover:bg-surface-2 transition-colors"
                title="Previous move (←)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPly((p) => Math.min(maxPly, p + 1))}
                className="p-2 rounded-lg bg-surface hover:bg-surface-2 transition-colors"
                title="Next move (→)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPly(maxPly)}
                className="p-2 rounded-lg bg-surface hover:bg-surface-2 transition-colors"
                title="End"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setFlipped((f) => !f)}
                className="p-2 rounded-lg bg-surface hover:bg-surface-2 transition-colors"
                title="Flip board (f)"
              >
                <FlipHorizontal className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowBestMove((s) => !s)}
                className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  showBestMove ? "bg-accent text-white" : "bg-surface text-muted hover:bg-surface-2"
                }`}
                title="Toggle best move arrow"
              >
                Best move
              </button>
            </div>

            <div className="mt-4 h-10 flex items-center">
              {currentMove && (
                <div className="flex items-center gap-2 text-sm fade-in" key={ply}>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: CLASSIFICATION_META[currentMove.classification]?.color }}
                  />
                  <span className="font-semibold">
                    {currentMove.moveNumber}
                    {currentMove.color === "white" ? "." : "..."} {currentMove.san}
                  </span>
                  <span className="text-muted">was a</span>
                  <span className="font-semibold">
                    {CLASSIFICATION_META[currentMove.classification]?.label}
                  </span>
                  {currentMove.classification !== "best" &&
                    currentMove.bestMoveSan !== currentMove.san && (
                      <span className="text-muted">
                        — best was{" "}
                        <span className="font-mono font-semibold text-text">
                          {currentMove.bestMoveSan}
                        </span>
                      </span>
                    )}
                </div>
              )}
            </div>
          </div>

          <div className="bg-surface border border-border rounded-2xl p-4 max-h-[560px] overflow-y-auto">
            <div className="flex items-center gap-2 text-sm font-semibold mb-3">
              Stockfish engine
              {evalLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted" />}
            </div>
            <div className="text-xs text-muted mb-1">
              Depth {positionEval?.depth ?? "–"} &middot; full strength
            </div>
            <div className="text-xs text-muted mb-4">
              {positionEval
                ? positionEval.mate !== null
                  ? `Mate in ${Math.abs(positionEval.mate)} for ${
                      positionEval.mate > 0 ? "white" : "black"
                    }`
                  : `Evaluation ${formatEval(positionEval.cp ?? 0, null)}`
                : "Calculating…"}
            </div>
            <div className="text-xs text-muted mb-1">Best line</div>
            <div className="font-mono text-sm leading-relaxed">
              {positionEval?.pvSan?.length
                ? positionEval.pvSan.join(" ")
                : currentMove
                ? currentMove.bestMoveSan
                : "–"}
            </div>
            {currentMove && (
              <div className="mt-4 pt-4 border-t border-border">
                <div className="text-xs text-muted mb-1">Centipawn loss</div>
                <div className="text-lg font-semibold">{currentMove.cpl}</div>
                <div className="text-xs text-muted mt-3 mb-1">Win chance before</div>
                <div className="text-sm font-semibold">
                  {currentMove.winChanceBefore.toFixed(1)}%
                </div>
                <div className="text-xs text-muted mt-3 mb-1">Win chance after</div>
                <div className="text-sm font-semibold">
                  {currentMove.winChanceAfter.toFixed(1)}%
                </div>
              </div>
            )}
            <button
              onClick={() => setPly(0)}
              className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-surface-2 hover:bg-border transition-colors text-xs font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Back to start
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
