import React, { useEffect } from 'react';
import { Globe, RotateCcw } from 'lucide-react';
import type { ArcadeGameId } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { requestExitToLobby, sandbox, SOLO } from '../utils/storage';
import { openGlobalLeaderboard, useGlobalRank } from '../utils/globalRank';
import { PlayerNameForm } from './PlayerNameForm';

/** A face that sheds a tear, with the sad melody. Any lost game can show it. */
export const SadFace: React.FC = () => {
  useEffect(() => soundFx.playGameOver(), []);
  return (
    <svg viewBox="0 0 64 64" className="w-20 h-20 mx-auto sad-nod" aria-hidden>
      <circle cx="32" cy="32" r="27" fill="#8fa3b8" stroke="#5d7187" strokeWidth="3" />
      <path d="M17 23l9-4M47 23l-9-4M22 47q10-10 20 0" fill="none" stroke="#2b3a4a" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="23" cy="29" r="3.4" fill="#2b3a4a" />
      <circle cx="41" cy="29" r="3.4" fill="#2b3a4a" />
      <path className="sad-tear" d="M42 34q5 7 0 9q-5-2 0-9" fill="#7cc7f2" />
    </svg>
  );
};

export interface DefeatProps {
  gameId: ArcadeGameId;
  headline: string;
  score?: number | string;
  subline?: React.ReactNode;
  record?: boolean;
  onReplay?: () => void;
  replayLabel?: string;
}

/** Losing looks like losing: the colours fade, the rain falls and everything slows down. */
export const Defeat: React.FC<DefeatProps> = ({ gameId, headline, score, subline, record, onReplay, replayLabel }) => {
  const ar = document.documentElement.lang === 'ar', { profile } = useGlobalRank();
  if (sandbox.play?.demo) return null;
  return (
    <div className="pp-loss fixed inset-0 z-50 flex items-center justify-center p-4" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-mother-board rounded-3xl p-6 max-w-sm w-full text-center space-y-3 max-h-[calc(100dvh/var(--z,1)-2rem)] overflow-y-auto">
        <SadFace />
        <h3 className="text-2xl font-extrabold">{headline}</h3>
        {score !== undefined && <div className="text-2xl font-extrabold font-num">{score}</div>}
        {record && <div className="text-sm font-bold text-amber-300">{ar ? 'بس هاد أحسن رقم إلك' : 'Still, your best score yet'}</div>}
        {subline && <div className="text-xs font-bold arcade-muted font-num">{subline}</div>}
        {typeof score === 'number' && score > 0 && !profile.namedByUser && (
          <PlayerNameForm ar={ar} variant="inline" title={ar ? 'سجّل اسمك بترتيب العالم' : 'Put your name on the world board'} />
        )}
        {onReplay && (
          <button type="button" onClick={onReplay} className="arcade-btn-primary w-full py-3 rounded-2xl flex items-center justify-center gap-2 font-extrabold cursor-pointer">
            <RotateCcw className="w-5 h-5" />
            {replayLabel || (ar ? 'جرّب كمان مرة' : 'Try again')}
          </button>
        )}
        <div className="flex gap-2 text-xs font-bold">
          <button type="button" onClick={() => openGlobalLeaderboard(gameId)} className="arcade-btn flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer">
            <Globe className="w-3.5 h-3.5" />
            {ar ? 'ترتيب العالم' : 'World ranking'}
          </button>
          {!SOLO && <button type="button" onClick={requestExitToLobby} className="arcade-btn flex-1 py-2 rounded-xl cursor-pointer">{ar ? 'كل الألعاب' : 'All games'}</button>}
        </div>
      </div>
    </div>
  );
};
