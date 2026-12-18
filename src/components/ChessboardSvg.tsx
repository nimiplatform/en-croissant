import { useEffect, useMemo, useState } from 'react';
import { ChessPieceGlyph, StandalonePieceIcon } from '../chess/pieces';
import {
  BOARD_THEMES,
  createChessFromFen,
  getCheckedKingSquare,
  getLegalDestinations,
  isPromotionMove,
} from '../chess/rules';
import type {
  BoardArrow,
  BoardThemeId,
  PieceColor,
  PromotionPiece,
} from '../chess/types';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

interface ChessboardSvgProps {
  readonly fen: string;
  readonly orientation?: PieceColor;
  readonly themeId?: BoardThemeId;
  readonly lastMove?: { readonly from: string; readonly to: string } | null;
  readonly arrows?: readonly BoardArrow[];
  readonly hintSquare?: string | null;
  readonly interactive?: boolean;
  readonly allowedColor?: PieceColor | 'both';
  readonly testId?: string;
  readonly onMove?: (move: {
    readonly from: string;
    readonly to: string;
    readonly promotion?: PromotionPiece;
  }) => void;
}

function squareToCoords(
  square: string,
  orientation: PieceColor,
): { readonly x: number; readonly y: number } {
  const fileIdx = square.charCodeAt(0) - 97; // 'a' = 0
  const rankIdx = 8 - Number.parseInt(square[1], 10); // '8' = 0
  const visualCol = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const visualRow = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return {
    x: visualCol * 100,
    y: visualRow * 100,
  };
}

export function ChessboardSvg({
  fen,
  orientation = 'w',
  themeId = 'brown',
  lastMove = null,
  arrows = [],
  hintSquare = null,
  interactive = true,
  allowedColor = 'both',
  testId = 'chess-board',
  onMove,
}: ChessboardSvgProps) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    readonly from: string;
    readonly to: string;
    readonly color: PieceColor;
  } | null>(null);

  // Clear selection whenever the FEN changes (move made, stepped ply, or puzzle switched).
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
  }, [fen]);

  const theme = BOARD_THEMES[themeId] ?? BOARD_THEMES.brown;

  const { boardMatrix, turn, checkedKingSquare } = useMemo(() => {
    const chess = createChessFromFen(fen);
    return {
      boardMatrix: chess.board(),
      turn: chess.turn() as PieceColor,
      checkedKingSquare: getCheckedKingSquare(chess),
    };
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !interactive) return new Map<string, boolean>();
    const moves = getLegalDestinations(fen, selectedSquare);
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [fen, selectedSquare, interactive]);

  const canSelectColor = (color: PieceColor): boolean => {
    if (!interactive) return false;
    if (color !== turn) return false;
    if (allowedColor !== 'both' && color !== allowedColor) return false;
    return true;
  };

  const handleSquareClick = (square: string) => {
    if (!interactive || pendingPromotion) return;

    // 1. If a square is already selected and clicked square is a legal destination -> execute move!
    if (selectedSquare && legalTargets.has(square)) {
      if (isPromotionMove(fen, selectedSquare, square)) {
        setPendingPromotion({ from: selectedSquare, to: square, color: turn });
        return;
      }
      const from = selectedSquare;
      setSelectedSquare(null);
      onMove?.({ from, to: square });
      return;
    }

    // 2. Clicking the already selected square deselects it.
    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    // 3. Otherwise, check if there is a selectable piece of the side to move on the clicked square.
    const fileIdx = square.charCodeAt(0) - 97;
    const rankIdx = 8 - Number.parseInt(square[1], 10);
    const piece = boardMatrix[rankIdx]?.[fileIdx];
    if (piece && canSelectColor(piece.color)) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleChoosePromotion = (promotion: PromotionPiece) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    setSelectedSquare(null);
    onMove?.({ from, to, promotion });
  };

  const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  return (
    <div className="relative aspect-square w-full select-none overflow-hidden rounded-lg shadow-lg ring-1 ring-black/15 dark:ring-white/10">
      <svg
        viewBox="0 0 800 800"
        className="block h-full w-full"
        role="grid"
        aria-label="Interactive chessboard"
        data-testid={testId}
        data-orientation={orientation}
        data-fen={fen}
      >
        <defs>
          <radialGradient id="ec-check-glow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#dc2626" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#991b1b" stopOpacity="0" />
          </radialGradient>
        </defs>

        {orderedRanks.map((rankChar, visualRow) =>
          orderedFiles.map((fileChar, visualCol) => {
            const square = `${fileChar}${rankChar}`;
            const fileIdx = fileChar.charCodeAt(0) - 97;
            const rankIdx = 8 - Number.parseInt(rankChar, 10);
            const isLight = (fileIdx + rankIdx) % 2 === 0;
            const piece = boardMatrix[rankIdx]?.[fileIdx] ?? null;

            const isSelected = selectedSquare === square;
            const isLastMove =
              lastMove !== null && (lastMove.from === square || lastMove.to === square);
            const isLegalDest = legalTargets.has(square);
            const isLegalCapture = legalTargets.get(square) === true;
            const isCheckedKing = checkedKingSquare === square;
            const isHinted = hintSquare === square;

            const x = visualCol * 100;
            const y = visualRow * 100;

            const baseFill = isLastMove
              ? isLight
                ? theme.highlightLight
                : theme.highlightDark
              : isLight
                ? theme.light
                : theme.dark;

            const coordColor = isLight ? theme.coordLight : theme.coordDark;

            return (
              <g
                key={square}
                data-square={square}
                data-piece={piece ? `${piece.color}${piece.type}` : ''}
                role="button"
                tabIndex={-1}
                aria-label={
                  piece
                    ? `Square ${square}, ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}`
                    : `Square ${square}`
                }
                onClick={() => handleSquareClick(square)}
                style={{ cursor: interactive ? 'pointer' : 'default' }}
              >
                <rect x={x} y={y} width={100} height={100} fill={baseFill} />

                {isSelected ? (
                  <rect x={x} y={y} width={100} height={100} fill={theme.selected} />
                ) : null}

                {isHinted ? (
                  <rect
                    x={x + 4}
                    y={y + 4}
                    width={92}
                    height={92}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={7}
                    rx={6}
                  />
                ) : null}

                {isCheckedKing ? (
                  <rect x={x} y={y} width={100} height={100} fill="url(#ec-check-glow)" />
                ) : null}

                {/* Rank coordinate on left column */}
                {visualCol === 0 ? (
                  <text
                    x={x + 7}
                    y={y + 21}
                    fontSize={16}
                    fontWeight={700}
                    fill={coordColor}
                    pointerEvents="none"
                  >
                    {rankChar}
                  </text>
                ) : null}

                {/* File coordinate on bottom row */}
                {visualRow === 7 ? (
                  <text
                    x={x + 83}
                    y={y + 92}
                    fontSize={16}
                    fontWeight={700}
                    fill={coordColor}
                    pointerEvents="none"
                  >
                    {fileChar}
                  </text>
                ) : null}

                {/* Legal destination indicator */}
                {isLegalDest && !isLegalCapture ? (
                  <circle
                    cx={x + 50}
                    cy={y + 50}
                    r={16}
                    fill="rgba(15, 23, 42, 0.26)"
                    pointerEvents="none"
                  />
                ) : null}

                {isLegalDest && isLegalCapture ? (
                  <circle
                    cx={x + 50}
                    cy={y + 50}
                    r={43}
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.34)"
                    strokeWidth={9}
                    pointerEvents="none"
                  />
                ) : null}

                {/* Crisp cburnett SVG Piece */}
                {piece ? (
                  <g
                    transform={`translate(${x + 4}, ${y + 4}) scale(${92 / 45})`}
                    pointerEvents="none"
                  >
                    <ChessPieceGlyph color={piece.color} type={piece.type} />
                  </g>
                ) : null}
              </g>
            );
          }),
        )}

        {/* Engine Best-Move / Hint SVG Arrow Overlay */}
        {arrows.map((arrow, idx) => {
          const fromPos = squareToCoords(arrow.from, orientation);
          const toPos = squareToCoords(arrow.to, orientation);
          const x1 = fromPos.x + 50;
          const y1 = fromPos.y + 50;
          const x2 = toPos.x + 50;
          const y2 = toPos.y + 50;
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len = Math.hypot(dx, dy);
          if (len < 10) return null;

          const ux = dx / len;
          const uy = dy / len;
          const px = -uy;
          const py = ux;

          const startOffset = 20;
          const headLength = 34;
          const headHalfWidth = 22;
          const shaftHalfWidth = 9;

          const sx = x1 + ux * startOffset;
          const sy = y1 + uy * startOffset;
          const bx = x2 - ux * headLength;
          const by = y2 - uy * headLength;

          const points = [
            `${sx + px * shaftHalfWidth},${sy + py * shaftHalfWidth}`,
            `${bx + px * shaftHalfWidth},${by + py * shaftHalfWidth}`,
            `${bx + px * headHalfWidth},${by + py * headHalfWidth}`,
            `${x2},${y2}`,
            `${bx - px * headHalfWidth},${by - py * headHalfWidth}`,
            `${bx - px * shaftHalfWidth},${by - py * shaftHalfWidth}`,
            `${sx - px * shaftHalfWidth},${sy - py * shaftHalfWidth}`,
          ].join(' ');

          return (
            <polygon
              key={`${arrow.from}-${arrow.to}-${idx}`}
              points={points}
              fill={arrow.color ?? 'rgba(14, 165, 233, 0.74)'}
              stroke="rgba(15, 23, 42, 0.25)"
              strokeWidth={1.5}
              pointerEvents="none"
              data-arrow={`${arrow.from}${arrow.to}`}
            />
          );
        })}
      </svg>

      {/* Pawn Promotion Picker Overlay */}
      {pendingPromotion ? (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-[1px]"
          role="dialog"
          aria-label="Choose promotion piece"
          data-testid="chess-promotion-picker"
        >
          <div className="ec-card flex flex-col items-center gap-3 p-4 shadow-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Promote Pawn to
            </div>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  data-testid={`promote-${pt}`}
                  onClick={() => handleChoosePromotion(pt)}
                  aria-label={`Promote to ${pt}`}
                  className="flex h-14 w-14 items-center justify-center rounded-lg border bg-[var(--bg-elevated)] transition hover:scale-105 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <StandalonePieceIcon color={pendingPromotion.color} type={pt} size={40} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
