import { applySanMoves } from './rules';
import type { OpeningEntry } from './types';

function makeOpening(
  spec: Omit<OpeningEntry, 'fen'>,
): OpeningEntry {
  const { finalFen } = applySanMoves(spec.moves);
  return { ...spec, fen: finalFen };
}

export const STARTER_OPENINGS: readonly OpeningEntry[] = [
  makeOpening({
    eco: 'B90',
    name: 'Sicilian Defense: Najdorf Variation',
    side: 'Black',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    summary:
      'The flagship fighting defense against 1. e4. By playing 5...a6, Black denies White the b5 square, prepares queenside expansion with ...b5, and aims for dynamic counterplay around e5 or the half-open c-file.',
    keyPlans: [
      'Control d5 and challenge White\'s central space with ...e5 or ...e6.',
      'Expand on the queenside with ...b5, ...Bb7, and ...Rc8.',
      'Watch for sacrificial attacks on e6 and f5 if White plays Be3, f3, Qd2, and g4.',
    ],
    keyTrap:
      'After 6. Bg5 e6 7. f4 Qb6?! (Poisoned Pawn), grabbing b2 allows sharp sacrifices—calculate 8. Qd2 Qxb2 9. Rb1 Qa3 carefully!',
  }),
  makeOpening({
    eco: 'D30',
    name: "Queen's Gambit Declined",
    side: 'Black',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
    summary:
      'A rock-solid classical foundation against 1. d4. Black holds the d5 stronghold with ...e6, unpins with ...Be7, and prepares the freeing breaks ...c5 or ...e5 after castling.',
    keyPlans: [
      'Complete kingside development (...O-O, ...h6, ...Nbd7) before striking the center.',
      'Solve the light-squared c8 bishop via ...b6 + ...Bb7 or timely ...dxc4 and ...c5.',
      'Against the Exchange Variation (cxd5 exd5), meet White\'s minority attack with active kingside play.',
    ],
    keyTrap:
      'Elephant Trap: 1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Nbd7 5. cxd5 exd5 6. Nxd5?? Nxd5! 7. Bxd8 Bb4+ wins back the queen with an extra piece.',
  }),
  makeOpening({
    eco: 'C65',
    name: 'Ruy Lopez (Spanish Game)',
    side: 'White',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Be7'],
    summary:
      'The time-tested strategic battleground of World Champions. White applies lasting pressure on Black\'s e5 pawn and c6 defender while preparing c3 and d4 for a broad classical center.',
    keyPlans: [
      'Build a strong center with Re1, c3, and d4 while routing the b1 knight via Nbd2-f1-g3.',
      'Preserve the light-squared bishop along the a2-g8 diagonal when Black plays ...a6 and ...b5.',
      'Keep kingside attacking potential once the center stabilizes.',
    ],
    keyTrap:
      'Noah\'s Ark Trap: if White greedily captures on d5 without care against the Morphy Defense, ...c5 and ...c4 can trap White\'s bishop on b3.',
  }),
  makeOpening({
    eco: 'C02',
    name: 'French Defense: Advance Variation',
    side: 'Black',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
    summary:
      'A deeply structural pawn-chain battle. White claims kingside space with 3. e5 while Black immediately attacks the d4 base with ...c5, ...Nc6, and ...Qb6.',
    keyPlans: [
      'Pile pressure onto d4 with ...c5, ...Nc6, ...Qb6, and ...Nh6-f5.',
      'Undermine White\'s e5 spearhead later with ...f6 if White overextends.',
      'Keep the dark-squared bishop active or trade off the passive c8 bishop via ...Bd7-b5.',
    ],
    keyTrap:
      'Milner-Barry Gambit: 6. Bd3 cxd4 7. cxd4 Bd7 8. O-O Nxd4 9. Nxd4 Qxd4—White sacrifices the d4 pawn for rapid development and kingside initiative.',
  }),
  makeOpening({
    eco: 'E60',
    name: "King's Indian Defense",
    side: 'Black',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
    summary:
      'A hypermodern counterattacking masterpiece championed by Fischer and Kasparov. Black lets White build a broad pawn center, then strikes back with ...e5 and a ferocious kingside pawn storm.',
    keyPlans: [
      'Strike the center with ...e5 (or ...c5) once castled.',
      'When the center closes with d5, launch ...Nh5, ...f5, ...f4, and ...g5 against White\'s castled king.',
      'Activate the fianchettoed g7 bishop along the long diagonal.',
    ],
    keyTrap:
      'In the Mar del Plata closed center, neglecting White\'s c4-c5 queenside break too long lets White crash through on the c-file before Black\'s kingside mate arrives.',
  }),
];

interface EcoClassifierLine {
  readonly eco: string;
  readonly name: string;
  readonly moves: readonly string[];
}

const ECO_CLASSIFIER_BOOK: readonly EcoClassifierLine[] = [
  ...STARTER_OPENINGS.map((o) => ({ eco: o.eco, name: o.name, moves: o.moves })),
  { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'C41', name: 'Philidor Defense', moves: ['e4', 'e5', 'Nf3', 'd6'] },
  { eco: 'D92', name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { eco: 'D31', name: 'Semi-Slav / QGD Noteboom', moves: ['c4', 'e6', 'Nc3', 'd5', 'd4', 'c6'] },
  { eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'B12', name: 'Caro-Kann Defense', moves: ['e4', 'c6', 'd4', 'd5'] },
  { eco: 'B20', name: 'Sicilian Defense', moves: ['e4', 'c5'] },
  { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6'] },
  { eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'D06', name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'] },
  { eco: 'A10', name: 'English Opening', moves: ['c4'] },
  { eco: 'C20', name: "King's Pawn Game", moves: ['e4', 'e5'] },
  { eco: 'D00', name: "Queen's Pawn Game", moves: ['d4', 'd5'] },
  { eco: 'B00', name: "King's Pawn Opening", moves: ['e4'] },
  { eco: 'A40', name: "Queen's Pawn Opening", moves: ['d4'] },
];

export interface DetectedOpening {
  readonly eco: string;
  readonly name: string;
  readonly matchedPlies: number;
}

/**
 * Matches the longest known ECO opening prefix against the played SAN move sequence.
 */
export function detectOpeningFromMoves(
  sanMoves: readonly string[],
): DetectedOpening | null {
  if (sanMoves.length === 0) return null;
  let best: DetectedOpening | null = null;
  for (const line of ECO_CLASSIFIER_BOOK) {
    if (line.moves.length > sanMoves.length) continue;
    let matches = true;
    for (let i = 0; i < line.moves.length; i += 1) {
      if (sanMoves[i] !== line.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && (!best || line.moves.length > best.matchedPlies)) {
      best = {
        eco: line.eco,
        name: line.name,
        matchedPlies: line.moves.length,
      };
    }
  }
  return best;
}
