> **Independent Nimi adaptation** of [franciscoBSalgueiro/en-croissant](https://github.com/franciscoBSalgueiro/en-croissant)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

<div align="center">
  <img width="96" height="96" src="./assets/icon.png" alt="En Croissant Logo" />
  <h3>En Croissant (Nimi App)</h3>
  <p>The Ultimate Local-First Chess Toolkit — adapted for Nimi (<code>managed-web</code> + <code>web</code>).</p>
</div>

Adapted from upstream [franciscoBSalgueiro/en-croissant](https://github.com/franciscoBSalgueiro/en-croissant) (baseline commit `1309e78`, licensed under GPL-3.0). Heavy Rust/Tauri native desktop boilerplate has been pruned for a fast, pure browser/local-first Vite + React + TypeScript Nimi carrier while preserving En Croissant's chess analysis UX, cburnett SVG pieces, PGN/FEN study workflows, and GPL-3.0 license.

## Features

- **Interactive SVG Chessboard & Full Rules Engine** powered by `chess.js` (castling, en passant, promotion, check/checkmate/stalemate/threefold/50-move draw, FEN import/export, board flip, click-to-move with legal move dots and last-move highlights, board themes).
- **Built-in Offline Minimax / Alpha-Beta Chess Engine** with quiescence search, adjustable Beginner / Club / Tactical strength, live vertical **Centipawn Evaluation Bar**, Principal Variation line, and SVG best-move arrow overlay.
- **PGN Game Library, ECO Openings Explorer & Repertoire** with 4 seeded grandmaster classics, 5 starter ECO openings, variation branching review, PGN import/export, and `localStorage` persistence.
- **Tactical Puzzles Mode** covering Mate in 1/2, Fork, Pin, Skewer, Back-Rank, Discovered Attack, and Smothered Mate with hints and Puzzle Elo rating tracking.
- **On-Demand Nimi AI Chess Coach (`chess_coach` slot)** for grounded position/game annotations (1-click Save Coach Note to Game) and opening study plans.
- **Cross-App Integration (`io.github.nimiplatform.en-croissant.chess.v1`)** providing `chess.list_games` and `chess.get_stats` via `integration.provide`.

## Development

```bash
pnpm install
pnpm run dev:web        # http://127.0.0.1:4463
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```

## License

This software is licensed under the [GNU General Public License v3.0](./LICENSE). Upstream copyright belongs to Francisco Salgueiro and En Croissant contributors.
