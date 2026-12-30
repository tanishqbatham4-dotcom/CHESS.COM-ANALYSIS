const ENGINE_JS = "/engine/stockfish-19-single.js";

export interface EvalResult {
  fen: string;
  cp: number | null;
  mate: number | null;
  bestMoveUci: string;
  pvSan: string[];
  depth: number;
}

export class Engine {
  private worker: Worker | null = null;
  private state: "idle" | "busy" = "idle";
  private ready: Promise<void> | null = null;

  static instance: Engine | null = null;

  static get(): Engine {
    if (!Engine.instance) Engine.instance = new Engine();
    return Engine.instance;
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    this.worker = new Worker(ENGINE_JS);
    return this.worker;
  }

  isReady(): Promise<void> {
    if (!this.ready) {
      this.ready = new Promise((resolve, reject) => {
        const w = this.ensureWorker();
        let buffer = "";
        const onMsg = (e: MessageEvent) => {
          buffer += typeof e.data === "string" ? e.data : "";
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.includes("uciok")) {
              w.postMessage("setoption name Threads value 1");
              w.postMessage("setoption name Hash value 128");
              w.postMessage("isready");
            } else if (line.includes("readyok")) {
              w.removeEventListener("message", onMsg);
              resolve();
            }
          }
        };
        w.addEventListener("message", onMsg);
        w.addEventListener("error", (err) => reject(err));
        w.postMessage("uci");
      });
    }
    return this.ready;
  }

  private send(cmd: string) {
    this.ensureWorker().postMessage(cmd);
  }

  // Every analysis call runs the engine at its full, unmodified strength.
  async analyzePosition(fen: string, depth: number): Promise<EvalResult> {
    await this.isReady();
    while (this.state === "busy") {
      await new Promise((r) => setTimeout(r, 20));
    }
    this.state = "busy";
    try {
      return await this._analyze(fen, depth);
    } finally {
      this.state = "idle";
    }
  }

  private _analyze(fen: string, depth: number): Promise<EvalResult> {
    return new Promise((resolve, reject) => {
      const w = this.ensureWorker();
      let lastInfo: Partial<EvalResult> = {};
      let stopped = false;
      const onMsg = (e: MessageEvent) => {
        const line = typeof e.data === "string" ? e.data : "";
        if (line.startsWith("info")) {
          const depthMatch = line.match(/ depth (\d+)/);
          const scoreMatch = line.match(/score (cp|mate) (-?\d+)/);
          const pvMatch = line.match(/ pv (.+)$/);
          if (depthMatch) lastInfo.depth = parseInt(depthMatch[1], 10);
          if (scoreMatch) {
            if (scoreMatch[1] === "cp") {
              lastInfo.cp = parseInt(scoreMatch[2], 10);
              lastInfo.mate = null;
            } else {
              lastInfo.mate = parseInt(scoreMatch[2], 10);
              lastInfo.cp = null;
            }
          }
          if (pvMatch) {
            lastInfo.bestMoveUci = pvMatch[1].trim().split(/\s+/)[0];
            lastInfo.pvSan = pvMatch[1].trim().split(/\s+/).slice(0, 6);
          }
        } else if (line.startsWith("bestmove")) {
          cleanup();
          const bm = line.split(/\s+/)[1];
          resolve({
            fen,
            cp: lastInfo.cp ?? null,
            mate: lastInfo.mate ?? null,
            bestMoveUci: bm === "(none)" ? (lastInfo.bestMoveUci ?? "") : bm,
            pvSan: lastInfo.pvSan ?? [],
            depth: lastInfo.depth ?? depth,
          });
        }
      };
      const onError = (err: unknown) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        if (stopped) return;
        stopped = true;
        w.removeEventListener("message", onMsg);
        w.removeEventListener("error", onError);
      };
      w.addEventListener("message", onMsg);
      w.addEventListener("error", onError);
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }
}
