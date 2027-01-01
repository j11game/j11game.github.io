import React, { useEffect, useRef, useState } from 'react';
import { Globe, Plane, RotateCcw, Trophy } from 'lucide-react';
import type { ArcadeGameId } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { requestExitToLobby, sandbox, SOLO } from '../utils/storage';
import { rivalText } from '../utils/leaderboardCodec';
import { getMyGameGlobalRank, openGlobalLeaderboard, useGlobalRank } from '../utils/globalRank';
import { PlayerNameForm } from './PlayerNameForm';

interface VictoryOverlayProps {
  gameId: ArcadeGameId;
  score?: number | string;
  headline?: string;
  subline?: string;
  onReplay: () => void;
  replayLabel?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  muteFanfare?: boolean;
}

interface GameVibe {
  accent: string;
  glow: string;
  badge: string;
  glyphs: string[];
  colors: string[];
}

const VIBES: Partial<Record<ArcadeGameId, GameVibe>> = {
  solitaire: {
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.45)',
    badge: '♠',
    glyphs: ['♠', '♥', '♦', '♣'],
    colors: ['#ef4444', '#0f172a', '#fbbf24', '#ffffff'],
  },
  basra: {
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.45)',
    badge: '★',
    glyphs: ['★', '♦', '♠', '✦'],
    colors: ['#fbbf24', '#ef4444', '#ffffff', '#34d399'],
  },
  tarneeb: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.45)',
    badge: '♠',
    glyphs: ['♠', '♥', '♦', '♣'],
    colors: ['#38bdf8', '#fbbf24', '#ffffff', '#f43f5e'],
  },
  trix: {
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.45)',
    badge: '♛',
    glyphs: ['♛', '♚', '♥', '♦'],
    colors: ['#fbbf24', '#f43f5e', '#ffffff', '#a78bfa'],
  },
  mork: {
    accent: '#a78bfa',
    glow: 'rgba(167,139,250,0.45)',
    badge: '★',
    glyphs: ['★', '♠', '♥', '♦', '♣'],
    colors: ['#a78bfa', '#fbbf24', '#ffffff', '#f43f5e'],
  },
  hearts: {
    accent: '#fb7185',
    glow: 'rgba(251,113,133,0.48)',
    badge: '♥',
    glyphs: ['♥', '❤', '✦', '♪'],
    colors: ['#f43f5e', '#fb7185', '#fda4af', '#fde047'],
  },
  chess: {
    accent: '#facc15',
    glow: 'rgba(250,204,21,0.5)',
    badge: '♛',
    glyphs: ['♛', '♚', '♞', '★'],
    colors: ['#fde047', '#f59e0b', '#fef9c3', '#38bdf8'],
  },
  checkers: {
    accent: '#f43f5e',
    glow: 'rgba(244,63,94,0.46)',
    badge: '★',
    glyphs: ['◉', '★', '●', '✦'],
    colors: ['#fb7185', '#e11d48', '#fde047', '#f8fafc'],
  },
  connect4: {
    accent: '#facc15',
    glow: 'rgba(250,204,21,0.45)',
    badge: '●●●●',
    glyphs: ['●', '●', '★'],
    colors: ['#ef4444', '#facc15', '#60a5fa', '#ffffff'],
  },
  stack: {
    accent: '#2dd4bf',
    glow: 'rgba(45,212,191,0.5)',
    badge: '◇',
    glyphs: ['◇', '◆', '▲', '★'],
    colors: ['#2dd4bf', '#34d399', '#a3e635', '#facc15', '#fb923c', '#fb7185'],
  },
  game2048: {
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.55)',
    badge: '2048',
    glyphs: ['2K', '★', '✦', '8'],
    colors: ['#fde047', '#f59e0b', '#fb923c', '#fef08a', '#ffffff'],
  },
  sudoku: {
    accent: '#34d399',
    glow: 'rgba(52,211,153,0.45)',
    badge: '⊞',
    glyphs: ['✦', '◈', '★', '9'],
    colors: ['#34d399', '#6ee7b7', '#fde047', '#a7f3d0'],
  },
  flow: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.5)',
    badge: '∿',
    glyphs: ['●', '∿', '✦'],
    colors: ['#f43f5e', '#38bdf8', '#facc15', '#34d399', '#c084fc'],
  },
  minesweeper: {
    accent: '#f43f5e',
    glow: 'rgba(244,63,94,0.42)',
    badge: '⚑',
    glyphs: ['⚑', '★', '✦', '◈'],
    colors: ['#f43f5e', '#fde047', '#34d399', '#38bdf8'],
  },
  memory: {
    accent: '#fde047',
    glow: 'rgba(253,224,71,0.5)',
    badge: '✦',
    glyphs: ['★', '✦', '♦', '♥', '●'],
    colors: ['#fde047', '#fb7185', '#38bdf8', '#34d399', '#c084fc'],
  },
  snake: {
    accent: '#a3e635',
    glow: 'rgba(163,230,53,0.5)',
    badge: '●',
    glyphs: ['●', '★', '◆'],
    colors: ['#a3e635', '#22c55e', '#f43f5e', '#fde047'],
  },
  xo: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.5)',
    badge: '✕◯',
    glyphs: ['✕', '◯', '★', '✦'],
    colors: ['#38bdf8', '#fbbf24', '#34d399', '#fb7185', '#ffffff'],
  },
  uno: {
    accent: '#ef4444',
    glow: 'rgba(239,68,68,0.5)',
    badge: 'UNO',
    glyphs: ['+2', '+4', '⇄', '⊘', '★'],
    colors: ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#ffffff'],
  },
  oracle_runes: {
    accent: '#facc15',
    glow: 'rgba(139,92,246,0.52)',
    badge: '⛨',
    glyphs: ['◆', '★', '✦', '⛨'],
    colors: ['#facc15', '#a78bfa', '#38bdf8', '#fef08a', '#ffffff'],
  },
  battleship: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.52)',
    badge: '⚓',
    glyphs: ['⚓', '💥', '★', '🌊'],
    colors: ['#38bdf8', '#22d3ee', '#ef4444', '#facc15', '#ffffff'],
  },
};

/**
 * Joyful, pure-code full-screen celebration overlay with a unique particle show
 * and synthesized musical fanfare for every game. Zero external assets.
 */
export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  gameId,
  score,
  headline,
  subline,
  onReplay,
  replayLabel = '↻',
  secondaryAction,
  muteFanfare = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vibe = VIBES[gameId] || VIBES.memory!;
  const rankState = useGlobalRank();
  const [justNamed, setJustNamed] = useState<string | null>(null);
  const numericScore =
    typeof score === 'number'
      ? score
      : typeof score === 'string' && /^\d+$/.test(score.trim())
        ? Number(score.trim())
        : undefined;
  const { rankInfo } = getMyGameGlobalRank(gameId, numericScore);
  const isAr = typeof document !== 'undefined' && document.documentElement.lang === 'ar';

  useEffect(() => {
    if (!muteFanfare) {
      soundFx.playGameFanfare(gameId);
    }
  }, [gameId, muteFanfare]);

  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    document.body.dataset.party = '1';
    // A small picture stretched over the window: ribbons do not need every pixel
    const k = Math.min(1, 900 / Math.max(window.innerWidth, window.innerHeight));
    const W = (canvas.width = Math.round(window.innerWidth * k)), H = (canvas.height = Math.round(window.innerHeight * k)), u = Math.max(W, H) / 900;
    // Every sign is painted once and then only copied
    const signs = vibe.glyphs.slice(0, 4).map((text, i) => {
      const c = document.createElement('canvas'), q = c.getContext('2d')!;
      c.width = c.height = 40;
      q.font = '900 26px sans-serif';
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillStyle = vibe.colors[i % vibe.colors.length];
      q.fillText(text, 20, 21);
      return c;
    });
    // Two fountains from the corners, then a slow golden rain, all known beforehand
    const bits = Array.from({ length: 120 }, (_, i) => {
      const side = i % 2 ? 1 : -1, rain = i >= 80, a = 0.5 + Math.random() * 0.75, v = (560 + Math.random() * 520) * u;
      return {
        x: rain ? Math.random() * W : W / 2 + (side * W) / 2, y: rain ? -20 : H * 0.92, t: rain ? -0.5 - Math.random() * 1.8 : -Math.random() * 0.35,
        vx: rain ? 0 : -side * Math.cos(a) * v, vy: rain ? 95 * u : -Math.sin(a) * v, turn: 3 + Math.random() * 6, sway: Math.random() * 6,
        size: (6 + Math.random() * 7) * u, color: rain ? vibe.accent : vibe.colors[i % vibe.colors.length], sign: i % 7 === 0 ? signs[(i / 7) % signs.length | 0] : null,
      };
    });
    let raf = 0, last = performance.now(), time = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      time += dt;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.min(1, Math.max(0, 4.6 - time));
      for (const b of bits) {
        if ((b.t += dt) < 0) continue;
        const air = Math.exp(-1.5 * dt);
        b.vx *= air;
        b.vy = b.vy * air + 250 * u * dt;
        b.x += (b.vx + Math.sin(b.t * 2.4 + b.sway) * 34 * u) * dt;
        b.y += b.vy * dt;
        if (b.y > H + 30) continue;
        // A strip of paper turning in the air gets thin, then shows its other, darker side
        const flip = Math.cos(b.t * b.turn + b.sway), tilt = Math.sin(b.t * 1.7 + b.sway) * 0.8, c = Math.cos(tilt), s = Math.sin(tilt);
        ctx.setTransform(c, s, -s * flip, c * flip, b.x, b.y);
        if (b.sign) ctx.drawImage(b.sign, -b.size * 1.4, -b.size * 1.4, b.size * 2.8, b.size * 2.8);
        else {
          ctx.fillStyle = b.color;
          ctx.fillRect(-b.size / 2, -b.size * 0.9, b.size, b.size * 1.8);
          if (flip < 0) {
            ctx.fillStyle = '#0004';
            ctx.fillRect(-b.size / 2, -b.size * 0.9, b.size, b.size * 1.8);
          }
        }
      }
      if (time < 4.6) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      delete document.body.dataset.party;
    };
  }, [vibe]);

  // A demo ends with its own card
  if (sandbox.play?.demo) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: `radial-gradient(circle at 50% 45%, ${vibe.glow} 0%, rgba(4,10,14,0.84) 72%)` }}
    >
      {/* Full-screen procedural celebration canvas */}
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />

      {/* Joyful springing victory medallion */}
      <div
        className="relative z-10 w-full max-w-sm rounded-3xl p-6 text-center space-y-4 overflow-hidden"
        style={{
          background: 'linear-gradient(160deg, var(--arcade-surface-alt) 0%, var(--arcade-surface) 100%)',
          border: `2px solid ${vibe.accent}`,
          boxShadow: '0 12px 28px #0009',
          animation: 'victory-pop 0.48s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
        }}
      >
        <div
          className="absolute inset-x-0 -top-16 h-64 pointer-events-none"
          style={{ background: `radial-gradient(closest-side, ${vibe.glow}, transparent)` }}
        />

        <div className="relative z-10 flex flex-col items-center gap-3 max-h-[calc(100dvh/var(--z,1)-5rem)] overflow-y-auto">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-4xl font-black"
            style={{
              background: `linear-gradient(145deg, #fffbe6 0%, ${vibe.accent} 100%)`,
              color: '#1a1206',
              boxShadow: `0 0 24px ${vibe.glow}`,
              animation: 'victory-cup 0.9s 0.15s cubic-bezier(0.3, 1.5, 0.5, 1) both',
            }}
          >
            <Trophy className="w-10 h-10" />
          </div>

          <div className="text-3xl font-black tracking-tight" style={{ color: vibe.accent }}>
            {headline || '★★★'}
          </div>

          {score !== undefined && (
            <div
              className="arcade-well px-5 py-2 rounded-2xl text-2xl font-black font-num"
              style={{ color: 'var(--arcade-text)' }}
            >
              {score}
            </div>
          )}

          {subline && (
            <div className="text-xs font-bold arcade-muted font-num">
              {subline}
            </div>
          )}

          {/* Live Global Planet Rank Pill (works 100% offline & auto-syncs online!) */}
          <button
            type="button"
            onClick={() => openGlobalLeaderboard(gameId)}
            className="w-full rounded-2xl px-3 py-2 border text-center space-y-0.5 transition-transform active:scale-95 cursor-pointer"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--arcade-surface-alt) 85%, transparent)',
              borderColor: 'var(--arcade-border-strong)',
            }}
            dir={isAr ? 'rtl' : 'ltr'}
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-black">
              <Globe className="w-3.5 h-3.5" style={{ color: vibe.accent }} />
              {rankInfo ? (
                <span>
                  {isAr
                    ? `المركز #${rankInfo.rank.toLocaleString()} عالمياً · أفضل ${rankInfo.topPercent}%`
                    : `Global Rank #${rankInfo.rank.toLocaleString()} · Top ${rankInfo.topPercent}%`}
                </span>
              ) : (
                <span>{isAr ? 'شاهد ترتيبك بين لاعبي الكوكب' : 'View Your Global Planet Rank'}</span>
              )}
              {(!rankState.isOnline || rankState.pendingCount > 0) && (
                <Plane className="w-3 h-3 text-amber-400" />
              )}
            </div>
            {rankInfo?.justPassed ? (
              <div className="text-[10px] font-bold text-emerald-400">
                🔥 {isAr ? `تجاوزت ${rankInfo.justPassed.name} للتو!` : `You just passed ${rankInfo.justPassed.name}!`}
              </div>
            ) : rankInfo?.nextRival ? (
              <div className="text-[10px] arcade-muted font-semibold">
                🎯{' '}
                {rivalText(rankInfo.nextRival, isAr)}
              </div>
            ) : !rankState.isOnline ? (
              <div className="text-[10px] text-amber-300/90 font-semibold">
                {isAr ? 'محفوظ أوفلاين — سيُرفع تلقائياً عند عودة الإنترنت' : 'Saved offline — auto-syncs when online'}
              </div>
            ) : null}
          </button>

          {/* Name prompt: the moment of victory is when players most want their name on the board */}
          {!rankState.profile.namedByUser ? (
            <div
              className="w-full rounded-2xl p-2.5 border-2 text-start"
              style={{
                borderColor: vibe.accent,
                backgroundColor: 'color-mix(in srgb, var(--arcade-surface) 92%, transparent)',
              }}
            >
              <PlayerNameForm
                ar={isAr}
                variant="inline"
                accent={vibe.accent}
                title={isAr ? 'سجّل اسمك ليظهر فوزك بين أبطال الكوكب 🌍' : 'Add your name to the planet leaderboard 🌍'}
                onSaved={(n) => setJustNamed(n)}
              />
            </div>
          ) : justNamed ? (
            <div className="text-xs font-black text-emerald-400" dir={isAr ? 'rtl' : 'ltr'}>
              {isAr ? `✓ أهلاً ${justNamed}! اسمك صار على لوحة الأبطال` : `✓ Welcome ${justNamed}! You're on the board`}
            </div>
          ) : null}

          <div className="w-full flex flex-col gap-2 pt-1">
            {secondaryAction && (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="arcade-btn w-full py-2.5 rounded-2xl text-sm font-extrabold"
              >
                {secondaryAction.label}
              </button>
            )}
            <button
              type="button"
              onClick={onReplay}
              className="arcade-btn-primary w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-base font-black active:scale-95 transition-transform"
              style={{
                background: `linear-gradient(135deg, ${vibe.accent}, var(--arcade-primary))`,
                color: '#140f05',
              }}
            >
              <RotateCcw className="w-5 h-5" />
              <span>{replayLabel}</span>
            </button>
            {!secondaryAction && !SOLO && (
              <button
                type="button"
                onClick={requestExitToLobby}
                className="w-full py-1.5 rounded-xl text-xs font-bold arcade-muted hover:underline cursor-pointer"
              >
                {isAr ? '🏠 الرجوع للقائمة الرئيسية' : '🏠 Back to Lobby'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
