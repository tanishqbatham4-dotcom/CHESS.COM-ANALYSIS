# Project memory

## Product intent & audience

- Chess analysis app ("CHESS.COM-ANALYSIS"): import chess games and get a detailed per-move analysis report.
- Target users: players who import games from Chess.com or Lichess, or paste PGN directly.
- Explicit user constraint (from `.bolt/prompt`): analysis must use full Stockfish strength — no Elo/strength limiting options; this was enforced by fully removing such UI and code.

## Brand personality & voice

- Technical, analytical, focused; chess-tool aesthetic rather than playful/marketing.

## Visual design & UX direction

- App flow: import screen (username or PGN) → game list → analysis report view.
- Report components:
  - Per-player accuracy score and move-quality counts (Brilliant → Blunder).
  - Interactive evaluation graph; clicking jumps to that move.
  - Move list with quality badges.
  - Chess board with playback controls, best-move arrow, flip, keyboard shortcuts.
  - Live engine panel: depth, evaluation, best line (PV), centipawn loss, win chances.
- Architecture: Stockfish engine runs async inside a worker-like wrapper (Web Worker / UCI loop).
- Tech notes: TypeScript with `chessAnalysis.ts` and `panels.tsx` modules; full build must pass cleanly.

## Decisions, constraints & rationale

- User expects edits to existing projects, not rebuilds; preserve design and features when a project exists.
- Remove features by deleting all code used only by them, not just hiding UI (e.g., "move by Elo" removal).
- Engine always runs at full strength — no strength configuration surface.
- Workspace arrived essentially empty this turn; app was reconstructed from the README title. User was told the original design was not recoverable and to use Version History or describe the design.

## Open questions & assumptions

- Original design (colors, layout, branding) unknown — rebuilt version may not match; awaiting user confirmation or design description.
- Version History snapshot availability unconfirmed.
- Exact accuracy-score formula and move-quality thresholds not yet specified by user — assumed standard classification (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Blunder).