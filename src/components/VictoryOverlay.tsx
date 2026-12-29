import React, { useEffect, useRef, useState } from 'react';
import { Globe, Plane, RotateCcw, Trophy } from 'lucide-react';
import type { ArcadeGameId } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { requestExitToLobby } from '../utils/storage';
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

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  color: string;
  glyph?: string;
  kind: 'confetti' | 'glyph' | 'ring' | 'card' | 'brick' | 'spark' | 'bubble';
  life: number;
  maxLife: number;
  gravity: number;
}

interface GameVibe {
  accent: string;
  glow: string;
  badge: string;
  glyphs: string[];
  colors: string[];
  kind: Particle['kind'];
  gravity: number;
  bursts: number;
}

const VIBES: Record<ArcadeGameId, GameVibe> = {
  solitaire: {
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.45)',
    badge: '♠',
    glyphs: ['♠', '♥', '♦', '♣'],
    colors: ['#ef4444', '#0f172a', '#fbbf24', '#ffffff'],
    kind: 'card',
    gravity: 260,
    bursts: 34,
  },
  hearts: {
    accent: '#fb7185',
    glow: 'rgba(251,113,133,0.48)',
    badge: '♥',
    glyphs: ['♥', '❤', '✦', '♪'],
    colors: ['#f43f5e', '#fb7185', '#fda4af', '#fde047'],
    kind: 'glyph',
    gravity: -90,
    bursts: 42,
  },
  chess: {
    accent: '#facc15',
    glow: 'rgba(250,204,21,0.5)',
    badge: '♛',
    glyphs: ['♛', '♚', '♞', '★'],
    colors: ['#fde047', '#f59e0b', '#fef9c3', '#38bdf8'],
    kind: 'glyph',
    gravity: 130,
    bursts: 40,
  },
  checkers: {
    accent: '#f43f5e',
    glow: 'rgba(244,63,94,0.46)',
    badge: '★',
    glyphs: ['◉', '★', '●', '✦'],
    colors: ['#fb7185', '#e11d48', '#fde047', '#f8fafc'],
    kind: 'glyph',
    gravity: 210,
    bursts: 42,
  },
  connect4: {
    accent: '#facc15',
    glow: 'rgba(250,204,21,0.45)',
    badge: '●●●●',
    glyphs: ['●', '●', '★'],
    colors: ['#ef4444', '#facc15', '#60a5fa', '#ffffff'],
    kind: 'bubble',
    gravity: 280,
    bursts: 48,
  },
  air_hockey: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.5)',
    badge: '◎',
    glyphs: ['★', '◎', '⚡', '✦'],
    colors: ['#38bdf8', '#fde047', '#fb7185', '#ffffff'],
    kind: 'confetti',
    gravity: 160,
    bursts: 60,
  },
  breakout: {
    accent: '#fb923c',
    glow: 'rgba(251,146,60,0.5)',
    badge: '▬',
    glyphs: ['★', '✦', '●'],
    colors: ['#f43f5e', '#fb923c', '#facc15', '#34d399', '#38bdf8'],
    kind: 'brick',
    gravity: 300,
    bursts: 65,
  },
  stack: {
    accent: '#2dd4bf',
    glow: 'rgba(45,212,191,0.5)',
    badge: '◇',
    glyphs: ['◇', '◆', '▲', '★'],
    colors: ['#2dd4bf', '#34d399', '#a3e635', '#facc15', '#fb923c', '#fb7185'],
    kind: 'confetti',
    gravity: -60,
    bursts: 54,
  },
  game2048: {
    accent: '#fbbf24',
    glow: 'rgba(251,191,36,0.55)',
    badge: '2048',
    glyphs: ['2K', '★', '✦', '8'],
    colors: ['#fde047', '#f59e0b', '#fb923c', '#fef08a', '#ffffff'],
    kind: 'glyph',
    gravity: 120,
    bursts: 46,
  },
  sudoku: {
    accent: '#34d399',
    glow: 'rgba(52,211,153,0.45)',
    badge: '⊞',
    glyphs: ['✦', '◈', '★', '9'],
    colors: ['#34d399', '#6ee7b7', '#fde047', '#a7f3d0'],
    kind: 'bubble',
    gravity: -75,
    bursts: 38,
  },
  flow: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.5)',
    badge: '∿',
    glyphs: ['●', '∿', '✦'],
    colors: ['#f43f5e', '#38bdf8', '#facc15', '#34d399', '#c084fc'],
    kind: 'bubble',
    gravity: -55,
    bursts: 52,
  },
  minesweeper: {
    accent: '#f43f5e',
    glow: 'rgba(244,63,94,0.42)',
    badge: '⚑',
    glyphs: ['⚑', '★', '✦', '◈'],
    colors: ['#f43f5e', '#fde047', '#34d399', '#38bdf8'],
    kind: 'glyph',
    gravity: 165,
    bursts: 44,
  },
  memory: {
    accent: '#fde047',
    glow: 'rgba(253,224,71,0.5)',
    badge: '✦',
    glyphs: ['★', '✦', '♦', '♥', '●'],
    colors: ['#fde047', '#fb7185', '#38bdf8', '#34d399', '#c084fc'],
    kind: 'glyph',
    gravity: 110,
    bursts: 50,
  },
  tetris: {
    accent: '#c084fc',
    glow: 'rgba(192,132,252,0.5)',
    badge: '▙',
    glyphs: ['■', '◆', '★'],
    colors: ['#a855f7', '#06b6d4', '#facc15', '#22c55e', '#ef4444', '#3b82f6'],
    kind: 'brick',
    gravity: 220,
    bursts: 70,
  },
  plane_shooter: {
    accent: '#fde047',
    glow: 'rgba(253,224,71,0.48)',
    badge: '▲',
    glyphs: ['▲', '★', '✦', '⚡'],
    colors: ['#fde047', '#38bdf8', '#fb923c', '#ffffff'],
    kind: 'spark',
    gravity: 120,
    bursts: 64,
  },
  snake: {
    accent: '#a3e635',
    glow: 'rgba(163,230,53,0.5)',
    badge: '●',
    glyphs: ['●', '★', '◆'],
    colors: ['#a3e635', '#22c55e', '#f43f5e', '#fde047'],
    kind: 'confetti',
    gravity: 170,
    bursts: 56,
  },
  xo: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.5)',
    badge: '✕◯',
    glyphs: ['✕', '◯', '★', '✦'],
    colors: ['#38bdf8', '#fbbf24', '#34d399', '#fb7185', '#ffffff'],
    kind: 'glyph',
    gravity: 150,
    bursts: 48,
  },
  uno: {
    accent: '#ef4444',
    glow: 'rgba(239,68,68,0.5)',
    badge: 'UNO',
    glyphs: ['+2', '+4', '⇄', '⊘', '★'],
    colors: ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#ffffff'],
    kind: 'card',
    gravity: 220,
    bursts: 44,
  },
  crowd_rush: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.55)',
    badge: '×2',
    glyphs: ['×2', '+10', '⚡', '★'],
    colors: ['#38bdf8', '#4ade80', '#facc15', '#fb7185', '#ffffff'],
    kind: 'confetti',
    gravity: 190,
    bursts: 68,
  },
  oracle_runes: {
    accent: '#facc15',
    glow: 'rgba(139,92,246,0.52)',
    badge: '⛨',
    glyphs: ['◆', '★', '✦', '⛨'],
    colors: ['#facc15', '#a78bfa', '#38bdf8', '#fef08a', '#ffffff'],
    kind: 'brick',
    gravity: 175,
    bursts: 52,
  },
  ludo: {
    accent: '#facc15',
    glow: 'rgba(250,204,21,0.52)',
    badge: '🎲',
    glyphs: ['🎲', '👑', '★', '✦'],
    colors: ['#ef4444', '#22c55e', '#eab308', '#3b82f6', '#ffffff'],
    kind: 'confetti',
    gravity: 210,
    bursts: 64,
  },
  battleship: {
    accent: '#38bdf8',
    glow: 'rgba(56,189,248,0.52)',
    badge: '⚓',
    glyphs: ['⚓', '💥', '★', '🌊'],
    colors: ['#38bdf8', '#22d3ee', '#ef4444', '#facc15', '#ffffff'],
    kind: 'spark',
    gravity: 185,
    bursts: 56,
  },
  tank_duel: {
    accent: '#fb7185',
    glow: 'rgba(251,113,133,0.55)',
    badge: '⛨',
    glyphs: ['🔥', '⚡', '✦', '★'],
    colors: ['#38bdf8', '#fb7185', '#facc15', '#f97316', '#ffffff'],
    kind: 'spark',
    gravity: 195,
    bursts: 60,
  },
};

/**
 * Joyful, pure-code full-screen celebration overlay with a unique particle show
 * and synthesized musical fanfare for each of the 23 games. Zero external assets.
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
  const vibe = VIBES[gameId] || VIBES.memory;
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    const spawnBurst = (cx: number, cy: number, count: number, power = 1) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (110 + Math.random() * 340) * power;
        const col = vibe.colors[Math.floor(Math.random() * vibe.colors.length)];
        const glyph = vibe.glyphs[Math.floor(Math.random() * vibe.glyphs.length)];
        const maxLife = 1.6 + Math.random() * 1.4;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: vibe.gravity < 0 ? -(120 + Math.random() * 240) : Math.sin(ang) * spd - 140,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 8,
          size: vibe.kind === 'card' ? 22 : vibe.kind === 'glyph' ? 18 + Math.random() * 14 : 7 + Math.random() * 9,
          color: col,
          glyph,
          kind: vibe.kind,
          life: maxLife,
          maxLife,
          gravity: vibe.gravity,
        });
      }
      // Expanding celebration shockwave ring
      particles.push({
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        size: 16,
        color: vibe.accent,
        kind: 'ring',
        life: 0.9,
        maxLife: 0.9,
        gravity: 0,
      });
    };

    const W = canvas.width;
    const H = canvas.height;
    // Initial triple firework salvo
    spawnBurst(W * 0.5, H * 0.42, vibe.bursts, 1.15);
    const t1 = window.setTimeout(() => spawnBurst(W * 0.25, H * 0.35, Math.round(vibe.bursts * 0.6), 0.95), 260);
    const t2 = window.setTimeout(() => spawnBurst(W * 0.75, H * 0.35, Math.round(vibe.bursts * 0.6), 0.95), 520);
    const interval = window.setInterval(() => {
      spawnBurst(
        canvas.width * (0.2 + Math.random() * 0.6),
        canvas.height * (vibe.gravity < 0 ? 0.85 : 0.28 + Math.random() * 0.25),
        Math.round(vibe.bursts * 0.4),
        0.85
      );
    }, 1400);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        const alpha = Math.min(1, (pt.life / pt.maxLife) * 1.4);

        if (pt.kind === 'ring') {
          pt.size += dt * 420;
          ctx.save();
          ctx.globalAlpha = alpha * 0.7;
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 6 * alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.985;
        pt.rot += pt.vrot * dt;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);

        if (pt.kind === 'card') {
          ctx.fillStyle = '#fffdf8';
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-pt.size * 0.65, -pt.size * 0.9, pt.size * 1.3, pt.size * 1.8, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pt.color === '#ffffff' ? '#ef4444' : pt.color;
          ctx.font = `900 ${Math.round(pt.size)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pt.glyph || '♠', 0, 1);
        } else if (pt.kind === 'glyph') {
          ctx.fillStyle = pt.color;
          ctx.font = `900 ${Math.round(pt.size)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pt.glyph || '★', 0, 0);
        } else if (pt.kind === 'brick' || pt.kind === 'confetti') {
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.6, -pt.size * 0.35, pt.size * 1.2, pt.size * 0.7);
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.3, pt.size, pt.size * 0.2);
        } else if (pt.kind === 'bubble') {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.beginPath();
          ctx.arc(-pt.size * 0.2, -pt.size * 0.2, pt.size * 0.22, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Star spark
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.8, -pt.size * 0.2, pt.size * 1.6, pt.size * 0.4);
          ctx.fillRect(-pt.size * 0.2, -pt.size * 0.8, pt.size * 0.4, pt.size * 1.6);
        }

        ctx.restore();
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearInterval(interval);
      window.removeEventListener('resize', resize);
    };
  }, [vibe]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        background: `radial-gradient(circle at 50% 45%, ${vibe.glow} 0%, rgba(4,10,14,0.82) 72%)`,
        backdropFilter: 'blur(3px)',
      }}
    >
      {/* Full-screen procedural celebration canvas */}
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none" />

      {/* Joyful springing victory medallion */}
      <div
        className="relative z-10 w-full max-w-sm rounded-3xl p-6 text-center space-y-4 overflow-hidden"
        style={{
          background: 'linear-gradient(160deg, var(--arcade-surface-alt) 0%, var(--arcade-surface) 100%)',
          border: `2px solid ${vibe.accent}`,
          boxShadow: `0 0 60px ${vibe.glow}, 0 24px 50px rgba(0,0,0,0.6)`,
          animation: 'victory-pop 0.48s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
        }}
      >
        {/* Rotating sunbeam rays inside medallion */}
        <div
          className="absolute -inset-24 pointer-events-none opacity-15"
          style={{
            background: `repeating-conic-gradient(${vibe.accent} 0deg 14deg, transparent 14deg 30deg)`,
            animation: 'victory-spin 16s linear infinite',
          }}
        />

        <div className="relative z-10 flex flex-col items-center gap-3 max-h-[calc(100dvh-5rem)] overflow-y-auto">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-4xl font-black shadow-2xl"
            style={{
              background: `linear-gradient(145deg, #fffbe6 0%, ${vibe.accent} 100%)`,
              color: '#1a1206',
              boxShadow: `0 0 36px ${vibe.glow}`,
              animation: 'victory-bounce 1.2s ease-in-out infinite',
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
                {isAr
                  ? `باقي ${rankInfo.nextRival.scoreNeeded.toLocaleString()} نقطة لتجاوز ${rankInfo.nextRival.name} (#${rankInfo.nextRival.rank})`
                  : `${rankInfo.nextRival.scoreNeeded.toLocaleString()} pts to pass ${rankInfo.nextRival.name} (#${rankInfo.nextRival.rank})`}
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
            {!secondaryAction && (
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
