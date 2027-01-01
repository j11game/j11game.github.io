/**
 * LocalStorage Game State Persistence Manager
 * Ensures all games can be resumed seamlessly where the player left off.
 */

import { GAME_MAX_SCORE, gameIdToIndex } from './leaderboardCodec';
import { seeded } from '../engine/seeded';

const STORAGE_PREFIX = 'retro_arcade_80s_';

/**
 * While this is set, that game plays apart from the player's own progress: a match against a friend, or a demo.
 * `eye` is what the hand of the demo looks at: where the ball, the best door or the next enemy is on the picture.
 */
export const sandbox: { play: null | { game: string; seed: number; start: unknown; done: (score: number, win: boolean) => void; demo?: boolean; eye?: number[] } } = { play: null };
const luck = Math.random;

export function saveGameState<T>(gameKey: string, state: T): void {
  if (sandbox.play?.game === gameKey) return;
  try {
    const key = `${STORAGE_PREFIX}state_${gameKey}`;
    localStorage.setItem(key, JSON.stringify(state));
    // Also save last active timestamp
    localStorage.setItem(`${STORAGE_PREFIX}last_saved_${gameKey}`, Date.now().toString());
  } catch (err) {
    console.warn(`Failed to save state for ${gameKey}:`, err);
  }
}

export function loadGameState<T>(gameKey: string): T | null {
  if (sandbox.play?.game === gameKey) {
    // The board a game builds right after this is the same one on both phones
    Math.random = seeded(sandbox.play.seed);
    queueMicrotask(() => (Math.random = luck));
    return sandbox.play.start as T | null;
  }
  try {
    const key = `${STORAGE_PREFIX}state_${gameKey}`;
    const data = localStorage.getItem(key);
    if (!data) return null;
    return JSON.parse(data) as T;
  } catch (err) {
    console.warn(`Failed to load state for ${gameKey}:`, err);
    return null;
  }
}

export function clearGameState(gameKey: string): void {
  if (sandbox.play?.game === gameKey) return;
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}state_${gameKey}`);
    localStorage.removeItem(`${STORAGE_PREFIX}last_saved_${gameKey}`);
  } catch (err) {
    console.warn(`Failed to clear state for ${gameKey}:`, err);
  }
}

export interface ArcadeStats {
  gamesPlayed: Record<string, number>;
  highScores: Record<string, number>;
  wins: Record<string, number>;
}

export function getArcadeStats(): ArcadeStats {
  try {
    const data = localStorage.getItem(`${STORAGE_PREFIX}overall_stats`);
    if (data) return JSON.parse(data);
  } catch {}
  return {
    gamesPlayed: {},
    highScores: {},
    wins: {},
  };
}

export function recordGameStats(gameKey: string, score: number = 0, isWin: boolean = false): void {
  if (sandbox.play?.game === gameKey) return void sandbox.play.done(score, isWin);
  score = Math.min(score, GAME_MAX_SCORE[gameIdToIndex(gameKey)] || score);
  try {
    const stats = getArcadeStats();
    stats.gamesPlayed[gameKey] = (stats.gamesPlayed[gameKey] || 0) + 1;
    if (score > (stats.highScores[gameKey] || 0)) {
      stats.highScores[gameKey] = score;
    }
    if (isWin) {
      stats.wins[gameKey] = (stats.wins[gameKey] || 0) + 1;
    }
    localStorage.setItem(`${STORAGE_PREFIX}overall_stats`, JSON.stringify(stats));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('pocketplay:score', {
          detail: { gameKey, score, isWin },
        })
      );
    }
  } catch (err) {
    console.warn('Failed to record stats:', err);
  }
}

export type MatchLevel = 'easy' | 'medium' | 'hard';

/**
 * Fair result of a one-on-one match. A harder computer is worth more, a linked friend counts like a
 * medium computer on the winner's own phone, and two players sharing one phone never touch the ranking.
 */
export function recordMatch(gameKey: string, mode: string, level: MatchLevel, won: boolean): number {
  if (mode === 'local') return 0;
  const points = !won ? 0 : mode === 'p2p' || level === 'medium' ? 200 : level === 'hard' ? 300 : 100;
  recordGameStats(gameKey, points, won);
  return points;
}

/** Ask the shell (App) to return to the lobby from inside any game (e.g. "Save & Exit" buttons). */
export function requestExitToLobby(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('pocketplay:exit-to-lobby'));
}

/** Built as the game of Mork alone, an app of its own (vite.config.ts) */
export const SOLO = !!import.meta.env.VITE_SOLO;
