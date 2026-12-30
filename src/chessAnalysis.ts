import { Chess } from "chess.js";
import { Engine, EvalResult } from "./engine";
import { AnalyzedGame, GameInfo, MoveAnalysis, PlayerStats } from "./types";

export interface ParsedGame {
  chess: Chess;
  info: GameInfo;
}

// ---------- PGN parsing ----------

export function parsePgn(pgn: string): ParsedGame | null {
  try {
    const chess = new Chess();
    chess.loadPgn(pgn.trim());
    const headers = chess.header();
    return {
      chess,
      info: {
        white: (headers.White ?? "White") as string,
        black: (headers.Black ?? "Black") as string,
        result: headers.Result ?? "*",
        date: headers.UTCDate ?? headers.Date ?? "",
        timeControl: headers.TimeControl ?? "-",
        opening: headers.Opening ?? headers.ECO ?? "",
        whiteRating: (headers.WhiteElo ?? undefined) as string | undefined,
        blackRating: (headers.BlackElo ?? undefined) as string | undefined,
        source: "PGN",
      },
    };
  } catch {
    return null;
  }
}

// ---------- Chess.com / Lichess fetching ----------

export interface OnlineGameMeta {
  url: string;
  pgn: string;
  white: string;
  black: string;
  result: string;
  endTime: string;
  timeControl: string;
  whiteRating?: number;
  blackRating?: number;
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.text();
}

function resultFromChessCom(val: string, white: string, black: string): string {
  if (val === "win") return `${white} won`;
  if (val === "0-1") return `${black} won`;
  if (val === "1-0") return `${white} won`;
  return "Draw";
}

export async function fetchLatestGames(
  site: "chesscom" | "lichess",
  username: string,
  count: number
): Promise<OnlineGameMeta[]> {
  const user = username.trim().toLowerCase();
  if (!user) throw new Error("Enter a username");

  if (site === "chesscom") {
    const archivesUrl = `https://api.chess.com/pub/player/${user}/games/archives`;
    const archives = (await fetchJson(archivesUrl)) as { archives?: string[] };
    if (!archives.archives || archives.archives.length === 0)
      throw new Error("No games found for this user");
    const games: OnlineGameMeta[] = [];
    for (let i = archives.archives.length - 1; i >= 0 && games.length < count; i--) {
      const monthly = (await fetchJson(archives.archives[i])) as {
        games?: Array<Record<string, unknown>>;
      };
      const monthlyGames = monthly.games ?? [];
      for (let j = monthlyGames.length - 1; j >= 0 && games.length < count; j--) {
        const g = monthlyGames[j];
        if (typeof g.pgn !== "string") continue;
        const white = String(g.white ? (g.white as Record<string, unknown>).username : "White");
        const black = String(g.black ? (g.black as Record<string, unknown>).username : "Black");
        games.push({
          url: String(g.url ?? ""),
          pgn: g.pgn,
          white,
          black,
          result: resultFromChessCom(
            String((g.white as Record<string, unknown>)?.result ?? ""),
            white,
            black
          ),
          endTime: new Date(Number(g.end_time ?? 0) * 1000).toLocaleDateString(),
          timeControl: String(g.time_class ?? "-"),
          whiteRating: (g.white as Record<string, number>)?.rating,
          blackRating: (g.black as Record<string, number>)?.rating,
        });
      }
    }
    if (games.length === 0) throw new Error("No games found for this user");
    return games;
  }

  // Lichess
  const text = await fetchText(
    `https://lichess.org/api/games/user/${user}?max=${count}&pgnInJson=true&clocks=false&evals=false&opening=true`
  );
  const ndjson = text.trim().split("\n").filter(Boolean);
  if (ndjson.length === 0) throw new Error("No games found for this user");
  const games: OnlineGameMeta[] = [];
  for (const line of ndjson) {
    try {
      const g = JSON.parse(line) as Record<string, unknown>;
      const players = g.players as Record<string, Record<string, unknown>> | undefined;
      const whiteP = players?.white ?? {};
      const blackP = players?.black ?? {};
      const whiteUser = (whiteP.user as { name?: string } | undefined)?.name;
      const blackUser = (blackP.user as { name?: string } | undefined)?.name;
      const white = whiteUser ?? (whiteP.name as string | undefined) ?? "White";
      const black = blackUser ?? (blackP.name as string | undefined) ?? "Black";
      const winner = g.winner as string | undefined;
      const result = winner ? (winner === "white" ? `${white} won` : `${black} won`) : "Draw";
      const perf = (g.perf as string) || "-";
      const opening = (g.opening as Record<string, unknown>)?.name;
      const pgn = String(g.pgn ?? "");
      const pgnWithOpening = opening
        ? pgn.replace(/\[White "/, `[Opening "${opening}"]\n[White "`)
        : pgn;
      games.push({
        url: `https://lichess.org/${g.id}`,
        pgn: pgnWithOpening,
        white,
        black,
        result,
        endTime: new Date(Number(g.lastMoveAt ?? 0)).toLocaleDateString(),
        timeControl: perf,
        whiteRating: whiteP.rating as number | undefined,
        blackRating: blackP.rating as number | undefined,
      });
    } catch {
      // skip malformed lines
    }
  }
  if (games.length === 0) throw new Error("No games found for this user");
  return games;
}

// ---------- Eval / win chance helpers ----------

export function winPercentWhite(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function evalToWhitePovCp(res: EvalResult): number {
  if (res.mate !== null && res.mate !== 0) {
    return res.mate > 0 ? 10000 - Math.abs(res.mate) * 100 : -10000 + Math.abs(res.mate) * 100;
  }
  return res.cp ?? 0;
}

export function formatEval(cp: number, mate: number | null): string {
  if (mate !== null && mate !== 0) return `M${Math.abs(mate)}`;
  const v = cp / 100;
  return (v > 0 ? "+" : "") + v.toFixed(1);
}

// ---------- Analysis ----------

function classifyMove(
  playedCp: number,
  isBestMove: boolean,
  isBook: boolean,
  winBefore: number,
  winAfter: number,
  legalMoveCount: number
): { classification: string; cpl: number } {
  const winLoss = winBefore - winAfter;

  if (isBook) return { classification: "book", cpl: 0 };
  if (legalMoveCount === 1) return { classification: "forced", cpl: 0 };
  if (isBestMove) return { classification: "best", cpl: 0 };

  if (winLoss >= 30 && winBefore >= 80) return { classification: "blunder", cpl: winLoss };
  if (winLoss >= 20) return { classification: "mistake", cpl: winLoss };
  if (winLoss >= 10) return { classification: "inaccuracy", cpl: winLoss };
  if (winLoss <= 2) return { classification: "excellent", cpl: winLoss };
  if (winLoss <= 6) return { classification: "good", cpl: winLoss };
  return { classification: "inaccuracy", cpl: winLoss };
}

function accuracyFromWinLoss(losses: number[]): number {
  const percents = losses.map((l) => Math.max(0, 103.1668 * Math.exp(-0.04354 * l) - 3.1669));
  const clamped = percents.map((p) => Math.min(100, Math.max(0, p)));
  const nonzero = clamped.filter((p) => p > 0);
  if (nonzero.length === 0) return 100;
  const harmonic = nonzero.length / nonzero.reduce((s, p) => s + 1 / p, 0);
  return Math.round(harmonic * 10) / 10;
}

function isBookMove(_fen: string): boolean {
  return false;
}

export async function analyzeGame(
  parsed: ParsedGame,
  depth: number,
  onProgress: (done: number, total: number) => void
): Promise<AnalyzedGame> {
  const engine = Engine.get();
  await engine.isReady();

  const chess = new Chess();
  const history = parsed.chess.history({ verbose: true });
  const total = history.length;
  const moves: MoveAnalysis[] = [];

  const fensBefore: string[] = [chess.fen()];
  for (const m of history) {
    chess.move(m);
    fensBefore.push(chess.fen());
  }

  // Evaluate every position at the requested depth with the engine at full strength.
  const evals: (EvalResult | null)[] = new Array(fensBefore.length).fill(null);
  for (let i = 0; i < fensBefore.length; i++) {
    const res = await engine.analyzePosition(fensBefore[i], depth);
    evals[i] = res;
    onProgress(i + 1, fensBefore.length);
  }

  for (let i = 0; i < total; i++) {
    const m = history[i];
    const moverColor = m.color === "w" ? "white" : "black";
    const evalBeforeRes = evals[i]!;
    const evalAfterRes = evals[i + 1]!;

    const cpBefore = evalToWhitePovCp(evalBeforeRes);
    const cpAfter = evalToWhitePovCp(evalAfterRes);

    const winBeforeWhite = winPercentWhite(cpBefore);
    const winAfterWhite = winPercentWhite(cpAfter);

    const winBefore = moverColor === "white" ? winBeforeWhite : 100 - winBeforeWhite;
    const winAfter = moverColor === "white" ? winAfterWhite : 100 - winAfterWhite;

    const bestUci = evalBeforeRes.bestMoveUci;
    const playedUci = m.from + m.to + (m.promotion ?? "");
    const isBest = bestUci === playedUci || evalBeforeRes.pvSan[0] === m.san;

    const bestSan = (() => {
      try {
        const tmp = new Chess(fensBefore[i]);
        const mv = tmp.move({
          from: bestUci.slice(0, 2),
          to: bestUci.slice(2, 4),
          promotion: bestUci.length > 4 ? bestUci[4] : undefined,
        } as { from: string; to: string; promotion?: string });
        return mv?.san ?? bestUci;
      } catch {
        return bestUci;
      }
    })();

    const legalCount = (() => {
      const tmp = new Chess(fensBefore[i]);
      return tmp.moves().length;
    })();

    const { classification, cpl } = classifyMove(
      cpAfter,
      isBest,
      isBookMove(fensBefore[i]),
      winBefore,
      winAfter,
      legalCount
    );

    moves.push({
      san: m.san,
      uci: playedUci,
      fen: fensBefore[i],
      evalBefore: cpBefore / 100,
      evalAfter: cpAfter / 100,
      bestMoveUci: bestUci,
      bestMoveSan: bestSan,
      classification,
      cpl,
      winChanceBefore: winBefore,
      winChanceAfter: winAfter,
      color: moverColor,
      moveNumber: Math.floor(i / 2) + 1,
      isBook: classification === "book",
    });
  }

  const buildStats = (color: "white" | "black"): PlayerStats => {
    const myMoves = moves.filter(
      (mv) => mv.color === color && !mv.isBook && mv.classification !== "forced"
    );
    const counts: Record<string, number> = {};
    for (const mv of myMoves) counts[mv.classification] = (counts[mv.classification] ?? 0) + 1;
    const winLosses = myMoves.map((mv) => Math.max(0, mv.winChanceBefore - mv.winChanceAfter));
    return {
      accuracy: accuracyFromWinLoss(winLosses),
      counts,
      avgCpl:
        myMoves.length > 0
          ? Math.round(myMoves.reduce((s, mv) => s + mv.cpl, 0) / myMoves.length)
          : 0,
    };
  };

  return {
    info: parsed.info,
    moves,
    whiteStats: buildStats("white"),
    blackStats: buildStats("black"),
  };
}
