import React from 'react';
import { ArcadeGameId } from '../types/arcade';

interface GameArtTileProps {
  gameId: ArcadeGameId;
}

/**
 * Pure-code square artwork tiles for all 16 games.
 * Built with theme-synced SVG pixel geometry, bevels, and lighting — zero image assets.
 */
export const GameArtTile: React.FC<GameArtTileProps> = ({ gameId }) => {
  return (
    <svg
      viewBox="0 0 120 120"
      className="w-full h-full block"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${gameId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--arcade-surface-alt)" />
          <stop offset="100%" stopColor="var(--arcade-bg)" />
        </linearGradient>
        <radialGradient id={`glow-${gameId}`} cx="50%" cy="32%" r="68%">
          <stop offset="0%" stopColor="var(--arcade-primary)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--arcade-primary)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="art-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id="art-coral" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#be123c" />
        </linearGradient>
        <linearGradient id="art-teal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5eead4" />
          <stop offset="100%" stopColor="#0f766e" />
        </linearGradient>
        <linearGradient id="art-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <clipPath id="ck-clip">
          <rect x="14" y="14" width="92" height="92" rx="8" />
        </clipPath>
      </defs>

      {/* Shared sculpted backdrop */}
      <rect x="0" y="0" width="120" height="120" fill={`url(#bg-${gameId})`} />
      <rect x="0" y="0" width="120" height="120" fill={`url(#glow-${gameId})`} />

      {/* Crisp pixel micro-grid texture */}
      <g opacity="0.06" fill="var(--arcade-text)">
        {Array.from({ length: 10 }).map((_, i) => (
          <rect key={`gx-${i}`} x={i * 12} y="0" width="1" height="120" />
        ))}
        {Array.from({ length: 10 }).map((_, i) => (
          <rect key={`gy-${i}`} x="0" y={i * 12} width="120" height="1" />
        ))}
      </g>

      {renderArtwork(gameId)}
    </svg>
  );
};

function isoBlock(
  cx: number,
  cy: number,
  w: number,
  d: number,
  h: number,
  top: string,
  left: string,
  right: string,
  key: string
) {
  const topPts = `${cx},${cy - d} ${cx + w},${cy} ${cx},${cy + d} ${cx - w},${cy}`;
  const leftPts = `${cx - w},${cy} ${cx},${cy + d} ${cx},${cy + d + h} ${cx - w},${cy + h}`;
  const rightPts = `${cx + w},${cy} ${cx},${cy + d} ${cx},${cy + d + h} ${cx + w},${cy + h}`;
  return (
    <g key={key}>
      <polygon points={leftPts} fill={left} />
      <polygon points={rightPts} fill={right} />
      <polygon points={topPts} fill={top} />
      <polyline
        points={`${cx - w},${cy} ${cx},${cy - d} ${cx + w},${cy}`}
        fill="none"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1"
      />
    </g>
  );
}

function renderArtwork(id: ArcadeGameId): React.ReactNode {
  switch (id) {
    case 'stack': {
      // Isometric 3D layered tower + sliding slab + cut debris
      return (
        <g>
          <ellipse cx="60" cy="103" rx="34" ry="8" fill="#000" opacity="0.28" />
          {isoBlock(60, 82, 34, 15, 11, '#2dd4bf', '#0d9488', '#115e59', 'b1')}
          {isoBlock(60, 71, 31, 14, 11, '#34d399', '#059669', '#065f46', 'b2')}
          {isoBlock(60, 60, 27, 12, 11, '#a3e635', '#65a30d', '#3f6212', 'b3')}
          {isoBlock(60, 49, 24, 11, 11, '#facc15', '#ca8a04', '#854d0e', 'b4')}
          {isoBlock(60, 38, 21, 9, 10, '#fb923c', '#ea580c', '#9a3412', 'b5')}
          {/* Sliding next slab */}
          <g className="transition-transform duration-300 group-hover:-translate-x-2">
            {isoBlock(72, 23, 18, 8, 8, '#fda4af', '#e11d48', '#881337', 'b6')}
          </g>
          {/* Falling sliced chip */}
          <g opacity="0.85" transform="translate(87 68) rotate(28)">
            <rect x="0" y="0" width="9" height="6" rx="1" fill="#fb7185" />
            <rect x="0" y="6" width="9" height="4" rx="1" fill="#be123c" />
          </g>
        </g>
      );
    }

    case 'game2048': {
      const cells = [
        { x: 18, y: 18, bg: '#eee4da', fg: '#776e65', n: '2' },
        { x: 40, y: 18, bg: '#ede0c8', fg: '#776e65', n: '4' },
        { x: 62, y: 18, bg: '#f2b179', fg: '#fff', n: '8' },
        { x: 84, y: 18, bg: '#f59563', fg: '#fff', n: '16' },
        { x: 18, y: 40, bg: '#f67c5f', fg: '#fff', n: '32' },
        { x: 40, y: 40, bg: '#f65e3b', fg: '#fff', n: '64' },
        { x: 62, y: 40, bg: '#edcf72', fg: '#fff', n: '128' },
        { x: 84, y: 40, bg: '#edcc61', fg: '#fff', n: '256' },
        { x: 18, y: 62, bg: 'rgba(255,255,255,0.08)', fg: '', n: '' },
        { x: 40, y: 62, bg: '#edc850', fg: '#fff', n: '512' },
        { x: 62, y: 62, bg: 'var(--arcade-primary)', fg: 'var(--arcade-primary-ink)', n: '2K' },
        { x: 84, y: 62, bg: '#edc53f', fg: '#fff', n: '1K' },
        { x: 18, y: 84, bg: 'rgba(255,255,255,0.08)', fg: '', n: '' },
        { x: 40, y: 84, bg: 'rgba(255,255,255,0.08)', fg: '', n: '' },
        { x: 62, y: 84, bg: '#ede0c8', fg: '#776e65', n: '4' },
        { x: 84, y: 84, bg: '#eee4da', fg: '#776e65', n: '2' },
      ];
      return (
        <g>
          <rect x="13" y="13" width="94" height="94" rx="10" fill="rgba(0,0,0,0.34)" />
          <rect x="13" y="11" width="94" height="94" rx="10" fill="#2a241e" stroke="var(--arcade-border-strong)" strokeWidth="1.5" />
          {cells.map((c, idx) => (
            <g key={idx}>
              <rect x={c.x} y={c.y + 1.5} width="19" height="19" rx="3.5" fill="rgba(0,0,0,0.32)" />
              <rect x={c.x} y={c.y} width="19" height="19" rx="3.5" fill={c.bg} />
              {c.n && (
                <>
                  <rect x={c.x + 1} y={c.y + 1} width="17" height="3" rx="1.5" fill="rgba(255,255,255,0.28)" />
                  <text
                    x={c.x + 9.5}
                    y={c.y + 13}
                    textAnchor="middle"
                    fontSize={c.n.length > 2 ? '6.5' : c.n.length > 1 ? '8' : '9.5'}
                    fontWeight="800"
                    fill={c.fg}
                    fontFamily="var(--font-mono), monospace"
                  >
                    {c.n}
                  </text>
                </>
              )}
            </g>
          ))}
        </g>
      );
    }

    case 'air_hockey': {
      return (
        <g>
          {/* Rink */}
          <rect x="18" y="12" width="84" height="96" rx="14" fill="#0b1f2d" stroke="var(--arcade-border-strong)" strokeWidth="2.5" />
          <line x1="18" y1="60" x2="102" y2="60" stroke="rgba(125,211,252,0.45)" strokeWidth="1.5" strokeDasharray="4 3" />
          <circle cx="60" cy="60" r="16" fill="none" stroke="rgba(125,211,252,0.45)" strokeWidth="1.5" />
          {/* Goals */}
          <rect x="40" y="10" width="40" height="5" rx="2" fill="#fb7185" />
          <rect x="40" y="105" width="40" height="5" rx="2" fill="#38bdf8" />
          {/* Puck speed trail */}
          <path d="M58 58 L78 40" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          <path d="M62 54 L76 42" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
          {/* Top striker (Red) */}
          <circle cx="60" cy="30" r="11" fill="#000" opacity="0.35" transform="translate(0 3)" />
          <circle cx="60" cy="30" r="11" fill="url(#art-coral)" />
          <circle cx="60" cy="30" r="5" fill="#fff" opacity="0.9" />
          {/* Bottom striker (Teal) */}
          <circle cx="52" cy="89" r="11" fill="#000" opacity="0.35" transform="translate(0 3)" />
          <circle cx="52" cy="89" r="11" fill="url(#art-sky)" />
          <circle cx="52" cy="89" r="5" fill="#fff" opacity="0.9" />
          {/* Puck */}
          <circle cx="78" cy="40" r="6" fill="#000" opacity="0.4" transform="translate(0 2)" />
          <circle cx="78" cy="40" r="6" fill="#f8fafc" stroke="#1e293b" strokeWidth="1.5" />
          {/* Impact sparks */}
          <g fill="#fde68a">
            <rect x="84" y="32" width="3" height="3" />
            <rect x="87" y="42" width="2" height="2" />
            <rect x="74" y="29" width="2" height="2" />
          </g>
        </g>
      );
    }

    case 'breakout': {
      const colors = ['#f43f5e', '#fb923c', '#facc15', '#34d399', '#38bdf8'];
      return (
        <g>
          {/* Brick rows */}
          {colors.map((col, r) =>
            [0, 1, 2, 3, 4].map((c) => {
              if (r === 4 && (c === 1 || c === 2)) return null;
              if (r === 3 && c === 2) return null;
              const x = 14 + c * 19;
              const y = 16 + r * 11;
              return (
                <g key={`${r}-${c}`}>
                  <rect x={x} y={y + 1.5} width="16.5" height="8" rx="1.5" fill="rgba(0,0,0,0.4)" />
                  <rect x={x} y={y} width="16.5" height="8" rx="1.5" fill={col} />
                  <rect x={x + 1} y={y + 1} width="14.5" height="2" rx="0.8" fill="rgba(255,255,255,0.42)" />
                </g>
              );
            })
          )}
          {/* Shattered pixels */}
          <g>
            <rect x="52" y="54" width="4" height="4" fill="#38bdf8" opacity="0.9" />
            <rect x="61" y="58" width="3" height="3" fill="#34d399" opacity="0.85" />
            <rect x="46" y="61" width="3" height="3" fill="#fde68a" opacity="0.85" />
            <rect x="66" y="49" width="3" height="3" fill="#38bdf8" opacity="0.7" />
          </g>
          {/* Ball trail */}
          <circle cx="57" cy="67" r="2.2" fill="var(--arcade-text)" opacity="0.22" />
          <circle cx="55" cy="76" r="3" fill="var(--arcade-text)" opacity="0.4" />
          {/* Ball */}
          <circle cx="53" cy="84" r="5" fill="#fff" />
          <circle cx="51.5" cy="82.5" r="1.5" fill="#38bdf8" opacity="0.4" />
          {/* Paddle */}
          <rect x="34" y="99" width="48" height="9" rx="4.5" fill="rgba(0,0,0,0.4)" />
          <rect x="34" y="97" width="48" height="9" rx="4.5" fill="var(--arcade-primary)" />
          <rect x="38" y="98.5" width="40" height="2.5" rx="1.2" fill="rgba(255,255,255,0.55)" />
        </g>
      );
    }

    case 'sudoku': {
      const sample: Record<string, { v: string; hi?: boolean }> = {
        '0,0': { v: '5' }, '0,2': { v: '3' }, '0,4': { v: '7' },
        '1,0': { v: '6' }, '1,3': { v: '1' }, '1,4': { v: '9' },
        '2,1': { v: '9' }, '2,2': { v: '8' }, '2,4': { v: '4', hi: true },
        '3,0': { v: '8' }, '3,2': { v: '6' }, '3,5': { v: '3' },
        '4,1': { v: '4' }, '4,3': { v: '8' }, '4,5': { v: '1' },
        '5,0': { v: '7' }, '5,4': { v: '2' }, '5,5': { v: '6' },
      };
      return (
        <g>
          <rect x="14" y="16" width="92" height="92" rx="8" fill="rgba(0,0,0,0.3)" />
          <rect x="14" y="14" width="92" height="92" rx="8" fill="var(--card-face)" stroke="var(--arcade-border-strong)" strokeWidth="2" />
          {/* Highlighted cell */}
          <rect x="75.3" y="44.6" width="15.3" height="15.3" fill="var(--arcade-primary)" opacity="0.28" />
          {/* Thin grid */}
          {[1, 2, 4, 5].map((i) => (
            <React.Fragment key={i}>
              <line x1={14 + i * 15.33} y1="14" x2={14 + i * 15.33} y2="106" stroke="rgba(15,23,42,0.16)" strokeWidth="1" />
              <line x1="14" y1={14 + i * 15.33} x2="106" y2={14 + i * 15.33} stroke="rgba(15,23,42,0.16)" strokeWidth="1" />
            </React.Fragment>
          ))}
          {/* Thick 3x3 block dividers */}
          <line x1="60" y1="14" x2="60" y2="106" stroke="#1e293b" strokeWidth="2" />
          <line x1="14" y1="60" x2="106" y2="60" stroke="#1e293b" strokeWidth="2" />
          {Object.entries(sample).map(([k, cell]) => {
            const [r, c] = k.split(',').map(Number);
            return (
              <text
                key={k}
                x={14 + c * 15.33 + 7.66}
                y={14 + r * 15.33 + 11.4}
                textAnchor="middle"
                fontSize="10"
                fontWeight="800"
                fill={cell.hi ? 'var(--arcade-primary)' : '#1e293b'}
                fontFamily="var(--font-mono), monospace"
              >
                {cell.v}
              </text>
            );
          })}
        </g>
      );
    }

    case 'flow': {
      return (
        <g>
          <rect x="14" y="14" width="92" height="92" rx="10" fill="#101824" stroke="var(--arcade-border-strong)" strokeWidth="1.5" />
          {/* Grid cells */}
          {[0, 1, 2, 3, 4].map((r) =>
            [0, 1, 2, 3, 4].map((c) => (
              <rect
                key={`${r}-${c}`}
                x={19 + c * 16.5}
                y={19 + r * 16.5}
                width="15"
                height="15"
                rx="2.5"
                fill="rgba(255,255,255,0.04)"
              />
            ))
          )}
          {/* Pipe paths */}
          <path d="M26.5 26.5 L26.5 76 L59.5 76 L59.5 59.5" fill="none" stroke="#f43f5e" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M43 26.5 L76 26.5 L76 43 L92.5 43" fill="none" stroke="#38bdf8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M43 43 L43 59.5" fill="none" stroke="#facc15" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M92.5 60 L92.5 92.5 L26.5 92.5" fill="none" stroke="#34d399" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          {/* Pipe specular highlight */}
          <path d="M26.5 26.5 L26.5 76 L59.5 76 L59.5 59.5" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M43 26.5 L76 26.5 L76 43 L92.5 43" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Glass Nodes */}
          {[
            [26.5, 26.5, '#f43f5e'], [59.5, 59.5, '#f43f5e'],
            [43, 26.5, '#38bdf8'], [92.5, 43, '#38bdf8'],
            [43, 43, '#facc15'], [43, 59.5, '#facc15'],
            [92.5, 60, '#34d399'], [26.5, 92.5, '#34d399'],
          ].map(([cx, cy, col], i) => (
            <g key={i}>
              <circle cx={cx as number} cy={cy as number} r="6.2" fill={col as string} stroke="#0f172a" strokeWidth="1" />
              <circle cx={(cx as number) - 2} cy={(cy as number) - 2} r="1.8" fill="#fff" opacity="0.65" />
            </g>
          ))}
        </g>
      );
    }

    case 'checkers': {
      return (
        <g>
          <rect x="14" y="16" width="92" height="92" rx="8" fill="rgba(0,0,0,0.35)" />
          <g clipPath="url(#ck-clip)">
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={14 + c * 23}
                  y={14 + r * 23}
                  width="23"
                  height="23"
                  fill={(r + c) % 2 === 0 ? 'var(--chess-light)' : 'var(--chess-dark)'}
                />
              ))
            )}
          </g>
          <rect x="14" y="14" width="92" height="92" rx="8" fill="none" stroke="var(--arcade-border-strong)" strokeWidth="2" />
          {/* Jump arc */}
          <path d="M25.5 71 Q48.5 34 71.5 25.5" fill="none" stroke="var(--arcade-primary)" strokeWidth="2.5" strokeDasharray="3 3" />
          {/* Discs */}
          {[
            { x: 48.5, y: 48.5, dark: true, king: false },
            { x: 94.5, y: 25.5, dark: true, king: false },
            { x: 25.5, y: 71.5, dark: false, king: true },
            { x: 71.5, y: 71.5, dark: false, king: false },
            { x: 48.5, y: 94.5, dark: false, king: false },
          ].map((p, i) => (
            <g key={i}>
              <ellipse cx={p.x} cy={p.y + 3} rx="8.5" ry="7.2" fill="#000" opacity="0.38" />
              <ellipse cx={p.x} cy={p.y} rx="8.5" ry="7.2" fill={p.dark ? '#1e293b' : '#e11d48'} stroke={p.dark ? '#94a3b8' : '#fecdd3'} strokeWidth="1.2" />
              <ellipse cx={p.x} cy={p.y - 2} rx="8.5" ry="6.2" fill={p.dark ? '#334155' : '#fb7185'} />
              <ellipse cx={p.x} cy={p.y - 2} rx="5.2" ry="3.7" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="1" />
              {p.king && (
                <text x={p.x} y={p.y + 1.5} textAnchor="middle" fontSize="8" fill="#fde047" fontWeight="900">
                  ★
                </text>
              )}
            </g>
          ))}
        </g>
      );
    }

    case 'connect4': {
      const cols = [0, 1, 2, 3, 4];
      const rows = [0, 1, 2, 3];
      const discs: Record<string, 'r' | 'y' | 'w'> = {
        '3,0': 'r', '3,1': 'y', '3,2': 'r', '3,3': 'y', '3,4': 'r',
        '2,1': 'r', '2,2': 'y', '2,3': 'r',
        '1,2': 'r', '1,3': 'y',
        '0,3': 'w',
      };
      return (
        <g>
          {/* Floating disc dropping */}
          <circle cx="76" cy="18" r="8" fill="url(#art-coral)" stroke="#fff" strokeOpacity="0.4" strokeWidth="1" />
          {/* Board frame */}
          <rect x="11" y="31" width="98" height="78" rx="9" fill="rgba(0,0,0,0.4)" />
          <rect x="11" y="28" width="98" height="78" rx="9" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.5" />
          {rows.map((r) =>
            cols.map((c) => {
              const cx = 24 + c * 18;
              const cy = 41 + r * 17.5;
              const d = discs[`${r},${c}`];
              return (
                <g key={`${r}-${c}`}>
                  <circle cx={cx} cy={cy} r="7" fill="#0b1838" />
                  {d === 'r' && <circle cx={cx} cy={cy} r="6.6" fill="url(#art-coral)" />}
                  {d === 'y' && <circle cx={cx} cy={cy} r="6.6" fill="url(#art-gold)" />}
                  {d === 'w' && <circle cx={cx} cy={cy} r="6.6" fill="url(#art-coral)" stroke="#fde047" strokeWidth="2" />}
                  {d && <circle cx={cx - 2} cy={cy - 2} r="1.8" fill="#fff" opacity="0.45" />}
                </g>
              );
            })
          )}
          {/* Winning 4 diagonal highlight */}
          <line x1="24" y1="93.5" x2="78" y2="41" stroke="#fde047" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
        </g>
      );
    }

    case 'chess': {
      return (
        <g>
          <rect x="14" y="16" width="92" height="92" rx="8" fill="rgba(0,0,0,0.35)" />
          <g clipPath="url(#ck-clip)">
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={14 + c * 23}
                  y={14 + r * 23}
                  width="23"
                  height="23"
                  fill={(r + c) % 2 === 0 ? 'var(--chess-light)' : 'var(--chess-dark)'}
                />
              ))
            )}
          </g>
          <rect x="14" y="14" width="92" height="92" rx="8" fill="none" stroke="var(--arcade-border-strong)" strokeWidth="2" />
          {/* Valid knight move highlight dots */}
          <circle cx="48.5" cy="48.5" r="4" fill="var(--arcade-primary)" opacity="0.9" />
          <circle cx="71.5" cy="71.5" r="4" fill="var(--arcade-primary)" opacity="0.9" />
          {/* Knight silhouette (sculpted) */}
          <text
            x="38"
            y="88"
            fontSize="44"
            fontWeight="900"
            fill="var(--chess-piece-w)"
            stroke="var(--chess-piece-w-stroke)"
            strokeWidth="2.2"
          >
            ♞
          </text>
          {/* Opposing Rook */}
          <text
            x="64"
            y="44"
            fontSize="36"
            fontWeight="900"
            fill="var(--chess-piece-b)"
            stroke="var(--chess-piece-b-stroke)"
            strokeWidth="1.5"
          >
            ♜
          </text>
        </g>
      );
    }

    case 'solitaire': {
      return (
        <g>
          {/* Fanned card 1 */}
          <g transform="translate(22 24) rotate(-14)">
            <rect x="0" y="2" width="42" height="58" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="42" height="58" rx="6" fill="var(--card-face)" stroke="#cbd5e1" strokeWidth="1" />
            <text x="21" y="17" textAnchor="middle" fontSize="14" fontWeight="900" fill="var(--card-black)">A</text>
            <text x="21" y="42" textAnchor="middle" fontSize="22" fill="var(--card-black)">♠</text>
          </g>
          {/* Fanned card 2 */}
          <g transform="translate(44 18) rotate(3)">
            <rect x="0" y="2" width="44" height="60" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="44" height="60" rx="6" fill="var(--card-face)" stroke="#cbd5e1" strokeWidth="1" />
            <text x="22" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-red)">K</text>
            <text x="22" y="44" textAnchor="middle" fontSize="22" fill="var(--card-red)">♥</text>
          </g>
          {/* Stacked bottom card */}
          <g transform="translate(52 44) rotate(12)">
            <rect x="0" y="2" width="42" height="58" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="42" height="58" rx="6" fill="var(--card-back)" stroke="var(--arcade-primary)" strokeWidth="1.5" />
            <rect x="5" y="5" width="32" height="48" rx="3" fill="none" stroke="var(--card-back-pattern)" strokeWidth="1.2" opacity="0.7" />
          </g>
        </g>
      );
    }

    case 'basra': {
      return (
        <g>
          <g transform="translate(14 22) rotate(-10)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-face)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-black)">3</text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-black)">♠</text></g>
          <g transform="translate(66 18) rotate(9)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-face)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-red)">4</text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-red)">♥</text></g>
          <g transform="translate(41 52) rotate(0)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-face)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-red)">7</text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-red)">♦</text></g>
          <path d="M60 8l4.5 9.5 10.5 1.4-7.7 7.2 2 10.4-9.3-5-9.3 5 2-10.4L45 18.9l10.5-1.4z" fill="#ffd34d" stroke="#8a5a00" strokeWidth="1.5" />
        </g>
      );
    }

    case 'tripeaks': {
      return (
        <g>
          <g transform="translate(41 12) rotate(0)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-back)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-back-pattern)"></text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-back-pattern)">✦</text></g>
          <g transform="translate(20 34) rotate(0)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-face)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-black)">6</text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-black)">♣</text></g>
          <g transform="translate(62 34) rotate(0)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-face)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-red)">8</text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-red)">♥</text></g>
          <g transform="translate(41 62) rotate(0)"><rect y="2" width="38" height="52" rx="5" fill="rgba(0,0,0,0.35)" /><rect width="38" height="52" rx="5" fill="var(--card-face)" stroke="#cbd5e1" /><text x="19" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--card-red)">7</text><text x="19" y="42" textAnchor="middle" fontSize="20" fill="var(--card-red)">♦</text></g>
          <path d="M22 100l8-10 8 10M82 92l8 10 8-10" fill="none" stroke="#ffd34d" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    }

    case 'hearts': {
      return (
        <g>
          {/* Big sculpted pixel/vector heart behind */}
          <path
            d="M60 98 C24 72 16 48 26 32 C34 19 52 21 60 35 C68 21 86 19 94 32 C104 48 96 72 60 98 Z"
            fill="rgba(0,0,0,0.32)"
            transform="translate(0 4)"
          />
          <path
            d="M60 98 C24 72 16 48 26 32 C34 19 52 21 60 35 C68 21 86 19 94 32 C104 48 96 72 60 98 Z"
            fill="url(#art-coral)"
          />
          <path
            d="M32 34 C37 26 46 27 51 34"
            fill="none"
            stroke="#fff"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.45"
          />
          {/* Mini card overlay */}
          <g transform="translate(45 45) rotate(-8)">
            <rect x="0" y="2" width="36" height="48" rx="5" fill="rgba(0,0,0,0.3)" />
            <rect x="0" y="0" width="36" height="48" rx="5" fill="var(--card-face)" />
            <text x="18" y="17" textAnchor="middle" fontSize="14" fontWeight="900" fill="var(--card-black)">Q</text>
            <text x="18" y="38" textAnchor="middle" fontSize="18" fill="var(--card-black)">♠</text>
          </g>
        </g>
      );
    }

    case 'tetris': {
      const p = 13;
      const ox = 15;
      const oy = 12;
      const blocks: [number, number, string][] = [
        // Falling T-piece
        [2, 1, '#a855f7'], [1, 2, '#a855f7'], [2, 2, '#a855f7'], [3, 2, '#a855f7'],
        // Base stack
        [0, 5, '#ef4444'], [0, 6, '#ef4444'], [1, 6, '#ef4444'], [1, 7, '#ef4444'],
        [2, 6, '#facc15'], [3, 6, '#facc15'], [2, 7, '#facc15'], [3, 7, '#facc15'],
        [4, 5, '#06b6d4'], [4, 6, '#06b6d4'], [4, 7, '#06b6d4'], [5, 7, '#22c55e'],
        [6, 7, '#22c55e'], [5, 6, '#22c55e'], [6, 6, '#3b82f6'], [6, 5, '#3b82f6'],
        [0, 7, '#f97316'],
      ];
      return (
        <g>
          <rect x="13" y="10" width="94" height="104" rx="7" fill="rgba(0,0,0,0.42)" stroke="var(--arcade-border-strong)" strokeWidth="1.5" />
          {/* Ghost piece */}
          {[
            [2, 4], [1, 5], [2, 5], [3, 5],
          ].map(([c, r], i) => (
            <rect
              key={`g-${i}`}
              x={ox + c * p + 1}
              y={oy + r * p + 1}
              width={p - 2}
              height={p - 2}
              rx="2"
              fill="none"
              stroke="#a855f7"
              strokeWidth="1.2"
              strokeDasharray="2 2"
              opacity="0.7"
            />
          ))}
          {blocks.map(([c, r, col], i) => (
            <g key={i}>
              <rect x={ox + c * p + 0.5} y={oy + r * p + 0.5} width={p - 1} height={p - 1} rx="2" fill={col} />
              <rect x={ox + c * p + 2} y={oy + r * p + 2} width={p - 4} height="3" rx="1" fill="rgba(255,255,255,0.42)" />
            </g>
          ))}
        </g>
      );
    }

    case 'plane_shooter': {
      return (
        <g>
          {/* Starfield pixels */}
          <g fill="#e2e8f0" opacity="0.65">
            <rect x="20" y="18" width="2" height="2" />
            <rect x="92" y="24" width="2.5" height="2.5" />
            <rect x="34" y="48" width="2" height="2" />
            <rect x="100" y="64" width="2" height="2" />
            <rect x="16" y="88" width="2.5" height="2.5" />
            <rect x="82" y="96" width="2" height="2" />
          </g>
          {/* Enemy jets */}
          <g transform="translate(30 18)">
            <polygon points="10,20 0,6 7,8 10,0 13,8 20,6" fill="#f43f5e" />
            <rect x="8" y="8" width="4" height="5" fill="#fecdd3" />
          </g>
          <g transform="translate(72 28)">
            <polygon points="10,20 0,6 7,8 10,0 13,8 20,6" fill="#fb923c" />
            <rect x="8" y="8" width="4" height="5" fill="#fed7aa" />
          </g>
          {/* Laser bolts */}
          <rect x="52" y="44" width="3.5" height="14" rx="1.8" fill="#fde047" />
          <rect x="64" y="52" width="3.5" height="14" rx="1.8" fill="#fde047" />
          {/* Explosion pixel burst */}
          <g fill="#fb923c">
            <rect x="44" y="34" width="4" height="4" />
            <rect x="38" y="40" width="3" height="3" fill="#fde047" />
            <rect x="50" y="29" width="3" height="3" fill="#fde047" />
          </g>
          {/* Player fighter */}
          <g transform="translate(60 88)">
            {/* Thruster glow */}
            <polygon points="-5,12 0,24 5,12" fill="#38bdf8" opacity="0.85" />
            <polygon points="-2.5,12 0,19 2.5,12" fill="#fff" />
            {/* Wings */}
            <polygon points="0,-20 22,8 12,12 5,6 5,13 -5,13 -5,6 -12,12 -22,8" fill="var(--arcade-primary)" stroke="#fff" strokeWidth="1" strokeOpacity="0.45" />
            {/* Cockpit */}
            <ellipse cx="0" cy="-2" rx="4" ry="7" fill="#0f172a" />
            <ellipse cx="-1" cy="-4" rx="1.5" ry="3" fill="#7dd3fc" opacity="0.8" />
          </g>
        </g>
      );
    }

    case 'snake': {
      const segs = [
        [2, 2], [3, 2], [4, 2], [5, 2],
        [5, 3], [5, 4], [4, 4], [3, 4],
        [2, 4], [2, 5], [2, 6], [3, 6],
        [4, 6], [5, 6], [6, 6],
      ];
      return (
        <g>
          <rect x="12" y="12" width="96" height="96" rx="10" fill="#0b1f1a" stroke="var(--arcade-border-strong)" strokeWidth="1.5" />
          {segs.map(([c, r], i) => {
            const head = i === segs.length - 1;
            const x = 14 + c * 11.5;
            const y = 14 + r * 11.5;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width="11"
                  height="11"
                  rx={head ? '3.5' : '2.5'}
                  fill={head ? '#a3e635' : i > 8 ? '#4ade80' : '#16a34a'}
                />
                {head && (
                  <>
                    <rect x={x + 6} y={y + 2} width="2.5" height="2.5" rx="1" fill="#052e16" />
                    <rect x={x + 6} y={y + 6.5} width="2.5" height="2.5" rx="1" fill="#052e16" />
                  </>
                )}
              </g>
            );
          })}
          {/* Pixel Apple */}
          <g transform="translate(88 83)">
            <rect x="4" y="-3" width="2.5" height="4" fill="#84cc16" />
            <circle cx="5.5" cy="5.5" r="6" fill="#f43f5e" />
            <circle cx="3.5" cy="3.5" r="1.8" fill="#fecdd3" />
          </g>
        </g>
      );
    }

    case 'minesweeper': {
      const cells = [
        ['1', '', 'f', ''],
        ['', '2', '2', '1'],
        ['', '1', 'b', '1'],
        ['', '1', '1', '1'],
      ];
      const numCol: Record<string, string> = { '1': '#38bdf8', '2': '#34d399', '3': '#f43f5e' };
      return (
        <g>
          <rect x="14" y="14" width="92" height="92" rx="8" fill="rgba(0,0,0,0.35)" />
          {cells.map((row, r) =>
            row.map((val, c) => {
              const x = 16 + c * 22.5;
              const y = 16 + r * 22.5;
              const raised = val === '' || val === 'f';
              return (
                <g key={`${r}-${c}`}>
                  <rect
                    x={x}
                    y={y}
                    width="20.5"
                    height="20.5"
                    rx="3"
                    fill={val === 'b' ? '#7f1d1d' : raised ? 'var(--arcade-surface-alt)' : 'rgba(0,0,0,0.28)'}
                    stroke={raised ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)'}
                    strokeWidth="1"
                  />
                  {val === 'f' && (
                    <g>
                      <rect x={x + 6} y={y + 4} width="2" height="12" fill="var(--arcade-text)" />
                      <polygon points={`${x + 8},${y + 4} ${x + 17},${y + 8} ${x + 8},${y + 12}`} fill="#f43f5e" />
                    </g>
                  )}
                  {val === 'b' && (
                    <g transform={`translate(${x + 10.2} ${y + 10.2})`}>
                      <circle cx="0" cy="0" r="5.5" fill="#0f172a" />
                      <line x1="-8" y1="0" x2="8" y2="0" stroke="#0f172a" strokeWidth="2" />
                      <line x1="0" y1="-8" x2="0" y2="8" stroke="#0f172a" strokeWidth="2" />
                      <circle cx="-1.8" cy="-1.8" r="1.5" fill="#fff" opacity="0.7" />
                    </g>
                  )}
                  {numCol[val] && (
                    <text
                      x={x + 10.2}
                      y={y + 14.5}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="900"
                      fill={numCol[val]}
                      fontFamily="var(--font-mono), monospace"
                    >
                      {val}
                    </text>
                  )}
                </g>
              );
            })
          )}
        </g>
      );
    }

    case 'memory': {
      return (
        <g>
          {/* Back-side card */}
          <g transform="translate(16 20)">
            <rect x="0" y="2" width="38" height="44" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="38" height="44" rx="6" fill="var(--card-back)" stroke="var(--arcade-primary)" strokeWidth="1.5" />
            <text x="19" y="28" textAnchor="middle" fontSize="18" fill="var(--card-back-pattern)" fontWeight="900">?</text>
          </g>
          {/* Revealed matching card 1 */}
          <g transform="translate(64 16) rotate(4)">
            <rect x="0" y="2" width="38" height="44" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="38" height="44" rx="6" fill="var(--card-face)" stroke="var(--arcade-primary)" strokeWidth="2" />
            <text x="19" y="30" textAnchor="middle" fontSize="22" fill="#eab308">★</text>
          </g>
          {/* Revealed matching card 2 */}
          <g transform="translate(18 62) rotate(-5)">
            <rect x="0" y="2" width="38" height="44" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="38" height="44" rx="6" fill="var(--card-face)" stroke="var(--arcade-primary)" strokeWidth="2" />
            <text x="19" y="30" textAnchor="middle" fontSize="22" fill="#eab308">★</text>
          </g>
          {/* Back-side card 2 */}
          <g transform="translate(66 64)">
            <rect x="0" y="2" width="38" height="44" rx="6" fill="rgba(0,0,0,0.35)" />
            <rect x="0" y="0" width="38" height="44" rx="6" fill="var(--card-back)" stroke="var(--arcade-primary)" strokeWidth="1.5" />
            <text x="19" y="28" textAnchor="middle" fontSize="18" fill="var(--card-back-pattern)" fontWeight="900">?</text>
          </g>
        </g>
      );
    }

    case 'xo': {
      const cells: [number, number, '' | 'X' | 'O', boolean][] = [
        [0, 0, 'X', true], [1, 0, 'O', false], [2, 0, '', false],
        [0, 1, 'O', false], [1, 1, 'X', true], [2, 1, '', false],
        [0, 2, '', false], [1, 2, 'O', false], [2, 2, 'X', true],
      ];
      return (
        <g>
          <rect x="14" y="14" width="92" height="92" rx="12" fill="rgba(0,0,0,0.36)" stroke="var(--arcade-border-strong)" strokeWidth="1.5" />
          {cells.map(([c, r, m, win], i) => {
            const x = 21 + c * 27;
            const y = 21 + r * 27;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width="24"
                  height="24"
                  rx="6"
                  fill={win ? 'rgba(56,189,248,0.22)' : 'var(--arcade-surface-alt)'}
                  stroke={win ? 'var(--arcade-primary)' : 'rgba(255,255,255,0.12)'}
                  strokeWidth={win ? '1.6' : '1'}
                />
                {m === 'X' && (
                  <g stroke="var(--arcade-primary)" strokeWidth="3.2" strokeLinecap="round">
                    <line x1={x + 6} y1={y + 6} x2={x + 18} y2={y + 18} />
                    <line x1={x + 18} y1={y + 6} x2={x + 6} y2={y + 18} />
                  </g>
                )}
                {m === 'O' && (
                  <circle cx={x + 12} cy={y + 12} r="6.5" fill="none" stroke="var(--arcade-cool)" strokeWidth="3" />
                )}
              </g>
            );
          })}
          {/* Glowing winning diagonal */}
          <line x1="29" y1="29" x2="91" y2="91" stroke="var(--arcade-primary)" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        </g>
      );
    }

    case 'uno': {
      const fan: [number, number, number, string, string][] = [
        [24, 34, -18, '#ef4444', '7'],
        [44, 24, -6, '#2563eb', '+2'],
        [62, 26, 8, '#16a34a', '⇄'],
        [74, 38, 22, '#eab308', '✦'],
      ];
      return (
        <g>
          <circle cx="60" cy="60" r="46" fill="rgba(239,68,68,0.18)" />
          {fan.map(([x, y, rot, col, sym], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`}>
              <rect x="-2" y="3" width="38" height="54" rx="7" fill="rgba(0,0,0,0.38)" />
              <rect x="0" y="0" width="38" height="54" rx="7" fill={col} stroke="#fff" strokeWidth="2.2" />
              <ellipse cx="19" cy="27" rx="14" ry="20" fill="rgba(255,255,255,0.94)" transform="rotate(-14 19 27)" />
              <text
                x="19"
                y="33"
                textAnchor="middle"
                fontSize={sym.length > 1 ? '14' : '20'}
                fontWeight="900"
                fill={col === '#eab308' ? '#854d0e' : col}
                fontFamily="system-ui, sans-serif"
              >
                {sym}
              </text>
            </g>
          ))}
        </g>
      );
    }

    case 'crowd_rush': {
      return (
        <g>
          {/* Horizon glow */}
          <rect x="0" y="0" width="120" height="46" fill="#0ea5e9" opacity="0.22" />
          {/* 3D bridge trapezoid */}
          <polygon points="40,30 80,30 116,120 4,120" fill="#334155" />
          <line x1="60" y1="34" x2="60" y2="116" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="8 8" opacity="0.32" />
          {/* Left green ×2 gate */}
          <rect x="14" y="42" width="42" height="32" rx="6" fill="rgba(34,197,94,0.45)" stroke="#4ade80" strokeWidth="2.2" />
          <text x="35" y="64" textAnchor="middle" fontSize="18" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">×2</text>
          {/* Right red -4 gate */}
          <rect x="64" y="42" width="42" height="32" rx="6" fill="rgba(239,68,68,0.48)" stroke="#fb7185" strokeWidth="2.2" />
          <text x="85" y="64" textAnchor="middle" fontSize="18" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">-4</text>
          {/* Squad of sculpted blue soldiers */}
          {[[60, 92, 8, '#facc15'], [45, 98, 7, '#38bdf8'], [75, 98, 7, '#38bdf8'], [53, 108, 7, '#38bdf8'], [67, 108, 7, '#38bdf8']].map(([cx, cy, r, col], i) => (
            <g key={i}>
              <circle cx={cx as number} cy={cy as number} r={r as number} fill={col as string} stroke="#e0f2fe" strokeWidth="1.4" />
              <rect x={(cx as number) - 3.5} y={(cy as number) - 2} width="7" height="2.6" fill="#0f172a" />
            </g>
          ))}
          {/* Blaster bolts flying up */}
          <ellipse cx="60" cy="80" rx="2.2" ry="5" fill="#fef08a" />
          <ellipse cx="48" cy="84" rx="2" ry="4.5" fill="#38bdf8" />
        </g>
      );
    }

    case 'oracle_runes': {
      return (
        <g>
          {/* Cavern slate background */}
          <rect x="0" y="0" width="120" height="120" fill="#1e1e24" />
          {/* Left & Right fluted gold columns */}
          <rect x="4" y="6" width="12" height="108" fill="#c9b468" stroke="#5c4d24" strokeWidth="1.5" />
          <rect x="104" y="6" width="12" height="108" fill="#c9b468" stroke="#5c4d24" strokeWidth="1.5" />
          <line x1="8" y1="8" x2="8" y2="112" stroke="#5c4d24" strokeWidth="1.2" opacity="0.6" />
          <line x1="12" y1="8" x2="12" y2="112" stroke="#fef3c7" strokeWidth="1.1" opacity="0.6" />
          <line x1="108" y1="8" x2="108" y2="112" stroke="#5c4d24" strokeWidth="1.2" opacity="0.6" />
          <line x1="112" y1="8" x2="112" y2="112" stroke="#fef3c7" strokeWidth="1.1" opacity="0.6" />
          {/* Stone floor */}
          <rect x="16" y="88" width="88" height="22" fill="#a58b43" stroke="#5c4d24" strokeWidth="1.5" />
          {/* Violet marble blocks */}
          <rect x="64" y="66" width="22" height="22" rx="2" fill="#8b5cf6" stroke="#ede9fe" strokeWidth="1.5" />
          <rect x="86" y="66" width="18" height="22" rx="2" fill="#7c3aed" stroke="#ede9fe" strokeWidth="1.5" />
          <rect x="86" y="44" width="18" height="22" rx="2" fill="#a78bfa" stroke="#ede9fe" strokeWidth="1.5" />
          {/* Blue rune gate block */}
          <rect x="20" y="66" width="22" height="22" rx="2" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.6" />
          <line x1="23" y1="69" x2="39" y2="85" stroke="#dbeafe" strokeWidth="1.8" />
          <line x1="39" y1="69" x2="23" y2="85" stroke="#dbeafe" strokeWidth="1.8" />
          {/* Marcus white toga silhouette */}
          <circle cx="52" cy="60" r="6" fill="#fde68a" />
          <path d="M46,66 L58,66 L61,84 L43,84 Z" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
          <path d="M47,68 L57,80" stroke="#f59e0b" strokeWidth="1.8" />
          {/* Glowing Exit doorway */}
          <rect x="84" y="92" width="14" height="16" rx="1" fill="#090806" stroke="#facc15" strokeWidth="1.8" />
        </g>
      );
    }

    case 'ludo': {
      return (
        <g>
          {/* 4 sculpted corner yards */}
          <rect x="10" y="10" width="42" height="42" rx="6" fill="#ef4444" stroke="#fca5a5" strokeWidth="1.5" />
          <rect x="68" y="10" width="42" height="42" rx="6" fill="#22c55e" stroke="#86efac" strokeWidth="1.5" />
          <rect x="68" y="68" width="42" height="42" rx="6" fill="#eab308" stroke="#fef08a" strokeWidth="1.5" />
          <rect x="10" y="68" width="42" height="42" rx="6" fill="#3b82f6" stroke="#93c5fd" strokeWidth="1.5" />
          {/* Inner yard pads & pawns */}
          <rect x="17" y="17" width="28" height="28" rx="4" fill="#fff" fillOpacity="0.92" />
          <circle cx="25" cy="25" r="5" fill="#ef4444" />
          <circle cx="37" cy="37" r="5" fill="#ef4444" />
          <rect x="75" y="17" width="28" height="28" rx="4" fill="#fff" fillOpacity="0.92" />
          <circle cx="83" cy="25" r="5" fill="#22c55e" />
          <circle cx="95" cy="37" r="5" fill="#22c55e" />
          <rect x="75" y="75" width="28" height="28" rx="4" fill="#fff" fillOpacity="0.92" />
          <circle cx="83" cy="83" r="5" fill="#eab308" />
          <circle cx="95" cy="95" r="5" fill="#eab308" />
          <rect x="17" y="75" width="28" height="28" rx="4" fill="#fff" fillOpacity="0.92" />
          <circle cx="25" cy="83" r="5" fill="#3b82f6" />
          <circle cx="37" cy="95" r="5" fill="#3b82f6" />
          {/* Center 3D die */}
          <rect x="47" y="47" width="26" height="26" rx="6" fill="#fffdf8" stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="54" cy="54" r="2.3" fill="#dc2626" />
          <circle cx="66" cy="54" r="2.3" fill="#dc2626" />
          <circle cx="60" cy="60" r="2.3" fill="#dc2626" />
          <circle cx="54" cy="66" r="2.3" fill="#dc2626" />
          <circle cx="66" cy="66" r="2.3" fill="#dc2626" />
        </g>
      );
    }

    case 'battleship': {
      return (
        <g>
          {/* Deep sonar ocean */}
          <rect x="0" y="0" width="120" height="120" fill="#061b2e" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#38bdf8" strokeOpacity="0.25" strokeWidth="1.4" />
          <circle cx="60" cy="60" r="30" fill="none" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="1.4" />
          <circle cx="60" cy="60" r="14" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.4" />
          <line x1="60" y1="10" x2="60" y2="110" stroke="#38bdf8" strokeOpacity="0.18" strokeWidth="1" />
          <line x1="10" y1="60" x2="110" y2="60" stroke="#38bdf8" strokeOpacity="0.18" strokeWidth="1" />
          {/* Radar sweep wedge */}
          <path d="M60,60 L96,24 A50,50 0 0,1 108,60 Z" fill="#22d3ee" fillOpacity="0.22" />
          {/* Sculpted naval destroyer hull */}
          <path d="M22,74 L92,74 L104,64 L84,60 L72,48 L44,48 L36,60 L18,64 Z" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.6" />
          <rect x="52" y="40" width="12" height="10" rx="2" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.2" />
          {/* Explosion hit marker */}
          <circle cx="78" cy="56" r="10" fill="#ef4444" fillOpacity="0.88" />
          <circle cx="78" cy="56" r="5" fill="#fef08a" />
        </g>
      );
    }
  }
}
