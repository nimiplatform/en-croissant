import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { WORKSPACE_STORAGE_KEY } from '../chess/storage';
import { setRequireRuntimeOverride } from '../nimi/runtime';

describe('En Croissant Nimi App — UI, AI Coach Drawer & Transient Disconnect Retention', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setRequireRuntimeOverride(null);
    document.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  afterEach(() => {
    cleanup();
    setRequireRuntimeOverride(null);
    document.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  it('renders cleanly without Nimi wall and mounts <nimi-model-pill> ONLY inside AI Coach drawer', () => {
    render(<App />);

    expect(screen.getByTestId('chess-board')).toBeInTheDocument();
    expect(screen.getByTestId('chess-eval-bar')).toBeInTheDocument();
    expect(screen.getByTestId('chess-move-count')).toHaveTextContent('0 / 0 plies');
    expect(screen.getByTestId('chess-tab-play')).toBeInTheDocument();
    expect(screen.getByTestId('chess-tab-library')).toBeInTheDocument();
    expect(screen.getByTestId('chess-tab-puzzles')).toBeInTheDocument();

    // <nimi-model-pill> MUST NOT be mounted until the AI Coach drawer is opened.
    expect(document.querySelector('nimi-model-pill')).toBeNull();
    expect(screen.queryByTestId('chess-ai-drawer')).toBeNull();

    // Open AI Chess Coach drawer on demand
    fireEvent.click(screen.getByTestId('chess-open-ai-btn'));
    const drawer = screen.getByTestId('chess-ai-drawer');
    expect(drawer).toBeInTheDocument();

    const pill = drawer.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('chess_coach');
  });

  it('plays legal click-to-move chess moves and retains active game on transient nimi:scope-change disconnect', async () => {
    // Attach a mock sibling <nimi-shell> before mounting App so passive observer binds to it.
    const shell = document.createElement('nimi-shell');
    shell.setAttribute('app-id', 'io.github.nimiplatform.en-croissant');
    document.body.appendChild(shell);

    render(<App />);

    // Play 1. e4 e5 by clicking SVG board squares
    const board = screen.getByTestId('chess-board');
    const e2 = board.querySelector('[data-square="e2"]')!;
    const e4 = board.querySelector('[data-square="e4"]')!;
    fireEvent.click(e2);
    fireEvent.click(e4);

    expect(screen.getByTestId('chess-move-count')).toHaveTextContent('1 / 1 plies');

    const e7 = board.querySelector('[data-square="e7"]')!;
    const e5 = board.querySelector('[data-square="e5"]')!;
    fireEvent.click(e7);
    fireEvent.click(e5);

    expect(screen.getByTestId('chess-move-count')).toHaveTextContent('2 / 2 plies');

    // Simulate transient Nimi PC disconnect (`retained: true`, `scope: null`)
    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: {
          scope: null,
          retained: true,
          reason: 'transient-disconnect',
        },
      }),
    );

    // Active chess game moves, board FEN, and library MUST stay completely intact!
    await waitFor(() => {
      expect(screen.getByTestId('chess-move-count')).toHaveTextContent('2 / 2 plies');
      expect(screen.getByTestId('chess-board').getAttribute('data-fen')).toContain('4p3/4P3');
    });

    // Switch to Library tab and verify seeded grandmaster games remain intact
    fireEvent.click(screen.getByTestId('chess-tab-library'));
    expect(screen.getByText("Kasparov's Immortal")).toBeInTheDocument();
    expect(screen.getByText('The Opera Game')).toBeInTheDocument();

    // Switch to Puzzles tab and verify puzzle board & Elo tracker render
    fireEvent.click(screen.getByTestId('chess-tab-puzzles'));
    expect(screen.getByTestId('puzzle-elo-rating')).toHaveTextContent('1200');
  });

  it('streams AI Chess Coach analysis and saves coach note onto the active game in 1 click', async () => {
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: new AbortController().signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => undefined,
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'delta',
                    text: JSON.stringify({
                      headline: 'Open Game Classical Center',
                      summary: 'Both sides fight directly for central squares d4 and d5.',
                      evaluationVerdict: 'Equal tension (+0.2).',
                      strategicPlans: ['Develop knights toward the center before bishops.'],
                      tacticalThreats: ['Keep f2/f7 defended.'],
                      blunderCheck: 'Opening moves are completely sound.',
                      candidateMoves: [{ move: 'Nf3', idea: 'Attacks e5 with tempo' }],
                    }),
                  };
                  yield { type: 'completed' };
                },
              }),
            },
          },
        },
      } as never,
    }));

    render(<App />);

    // Play 1. e4
    const board = screen.getByTestId('chess-board');
    fireEvent.click(board.querySelector('[data-square="e2"]')!);
    fireEvent.click(board.querySelector('[data-square="e4"]')!);

    // Open AI Chess Coach drawer and run analysis
    fireEvent.click(screen.getByTestId('chess-open-ai-btn'));
    fireEvent.click(screen.getByTestId('chess-ai-analyze-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('chess-ai-output')).toHaveTextContent(
        'Open Game Classical Center',
      );
    });

    // 1-click Save Coach Note to Game
    fireEvent.click(screen.getByTestId('chess-ai-save-note-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('saved-coach-note')).toHaveTextContent(
        'Open Game Classical Center',
      );
    });

    // Verify persisted in localStorage
    const stored = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    expect(stored).toContain('Open Game Classical Center');
  });
});
