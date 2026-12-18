# En Croissant

Play, analyze, study openings, and solve tactical chess puzzles in a crisp, local-first chess GUI adapted from En Croissant—ready to use offline with zero account wall.

## What you can do today

- **Play & Analyze on an Interactive SVG Chessboard**: Make legal moves by clicking squares with legal destination dots, capture rings, last-move highlights, check alerts, pawn promotion picker, castling, en passant, board flip, FEN copy/load, board themes (Classic Brown, Tournament Green, Walnut Wood, Slate Blue), and captured material balance.
- **Evaluate Offline with the Built-in Chess Engine**: Turn on the built-in local Alpha-Beta chess engine for a live vertical **Centipawn Evaluation Bar**, Principal Variation (PV) best-move line, and SVG best-move arrow overlay—or switch to **Play vs Engine** at Beginner (~900), Club (~1450), or Tactical (~1900) strength as White or Black.
- **Explore Classic Games, PGN Library & ECO Openings**: Step forward, backward, or explore side variation branches through seeded grandmaster classics (Kasparov's Immortal, Morphy's Opera Game, Fischer's Game of the Century, Carlsen's 2013 World Championship Endgame), import or export full PGN files, bookmark starter ECO openings (Sicilian Najdorf, Queen's Gambit Declined, Ruy Lopez, French Defense, King's Indian Defense), and save your own annotated games locally.
- **Train with Tactical Puzzles**: Practice curated local puzzles across Mate in 1, Mate in 2, Fork, Pin, Skewer, Back-Rank, Discovered Attack, and Smothered Mate motifs with instant legal move validation, multi-level hints, solutions, and a persistent Puzzle Elo rating tracker.
- **Use Nimi AI on demand**:
  - **AI Chess Coach**: Open the on-demand AI Chess Coach drawer to get a grounded **Position & Game Annotation** (strategic plans, tactical threats, blunders/inaccuracies, and candidate moves derived from the current FEN, PGN, and local engine evaluation) and save the coach note directly onto the active game in one click, or generate an **Opening & Study Plan** with key traps and repertoire drills.
- **Connect across local Nimi Apps**:
  - **Provide Chess Studio data (`io.github.nimiplatform.en-croissant.chess.v1`)**: When permitted in Nimi Home Integrations, other local Nimi apps can read your saved PGN game library (`chess.list_games`) and chess study/puzzle statistics (`chess.get_stats`).

## Setup and sign-in

- No sign-in or Nimi PC connection is required to play chess, run the built-in local engine, browse or import/export PGN games, explore ECO openings, or solve tactical puzzles.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI Chess Coach** (`chess_coach` text generation slot). Models are configured in Nimi Center, and cross-app integration permissions are managed under Nimi Home Integrations.

## Data and storage

- Saved PGN games, coach notes, variation reviews, bookmarked openings, puzzle rating progress, and board preferences are stored locally in your browser's `localStorage` so your chess workspace stays private and works offline.
- No third-party cloud database, telemetry, or external chess server login is required.
- When you invoke the AI Chess Coach, only the current board FEN, game PGN moves, local engine evaluation, and your prompt are sent to your selected Nimi Runtime model.

## Limits and help

- The built-in offline engine runs locally in JavaScript for instant, zero-install analysis and club-level play; external native UCI binaries (such as Stockfish executables) are not spawned in the browser carrier.
- AI Chess Coach commentary is informational study guidance and may occasionally misjudge deep tactical lines—verify concrete tactics with the local engine evaluation.
- Adapted from the GPL-3.0-licensed [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant) project by Francisco Salgueiro and contributors. Report Nimi adaptation issues at [nimiplatform/en-croissant](https://github.com/nimiplatform/en-croissant/issues).
