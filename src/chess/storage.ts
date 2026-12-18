import { SEEDED_CLASSIC_GAMES } from './starter-games';
import type { EnCroissantWorkspace } from './types';

export const WORKSPACE_STORAGE_KEY = 'en-croissant.nimi.workspace.v1';

export function createDefaultWorkspace(): EnCroissantWorkspace {
  return {
    version: 1,
    games: [...SEEDED_CLASSIC_GAMES],
    bookmarkedOpenings: ['B90', 'D30', 'C65'],
    puzzleProgress: {
      rating: 1200,
      solvedIds: [],
      attemptedIds: [],
      streak: 0,
      bestStreak: 0,
    },
    preferences: {
      boardTheme: 'brown',
      colorScheme: 'auto',
      engineEnabled: true,
      showBestMoveArrow: true,
      engineLevel: 'club',
    },
  };
}

export function loadWorkspace(storage?: Storage): EnCroissantWorkspace {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return createDefaultWorkspace();

  try {
    const raw = target.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return createDefaultWorkspace();
    const parsed = JSON.parse(raw) as Partial<EnCroissantWorkspace>;
    const defaults = createDefaultWorkspace();

    const games =
      Array.isArray(parsed.games) && parsed.games.length > 0
        ? parsed.games
        : defaults.games;

    const bookmarkedOpenings = Array.isArray(parsed.bookmarkedOpenings)
      ? parsed.bookmarkedOpenings.filter((x): x is string => typeof x === 'string')
      : defaults.bookmarkedOpenings;

    const puzzleProgress = {
      rating:
        typeof parsed.puzzleProgress?.rating === 'number' &&
        Number.isFinite(parsed.puzzleProgress.rating)
          ? parsed.puzzleProgress.rating
          : defaults.puzzleProgress.rating,
      solvedIds: Array.isArray(parsed.puzzleProgress?.solvedIds)
        ? parsed.puzzleProgress.solvedIds.filter((x): x is string => typeof x === 'string')
        : defaults.puzzleProgress.solvedIds,
      attemptedIds: Array.isArray(parsed.puzzleProgress?.attemptedIds)
        ? parsed.puzzleProgress.attemptedIds.filter(
            (x): x is string => typeof x === 'string',
          )
        : defaults.puzzleProgress.attemptedIds,
      streak:
        typeof parsed.puzzleProgress?.streak === 'number'
          ? parsed.puzzleProgress.streak
          : defaults.puzzleProgress.streak,
      bestStreak:
        typeof parsed.puzzleProgress?.bestStreak === 'number'
          ? parsed.puzzleProgress.bestStreak
          : defaults.puzzleProgress.bestStreak,
    };

    const preferences = {
      ...defaults.preferences,
      ...(parsed.preferences ?? {}),
    };

    return {
      version: 1,
      games,
      bookmarkedOpenings,
      puzzleProgress,
      preferences,
    };
  } catch {
    return createDefaultWorkspace();
  }
}

export function saveWorkspace(
  workspace: EnCroissantWorkspace,
  storage?: Storage,
): void {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
  } catch {
    // Ignore quota errors in restricted browser storage.
  }
}
