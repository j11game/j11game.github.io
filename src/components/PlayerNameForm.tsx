import React, { useState } from 'react';
import { Check, Dices, UserRound } from 'lucide-react';
import { updatePlayerRankProfile, useGlobalRank } from '../utils/globalRank';
import { countryToFlag } from '../utils/leaderboardCodec';
import { COUNTRY_OPTIONS, guessCountry, randomNickname } from '../utils/countries';
import { soundFx } from '../utils/audio';

interface PlayerNameFormProps {
  ar: boolean;
  /** Visual density: 'card' = lobby/victory prominent prompt, 'inline' = compact row */
  variant?: 'card' | 'inline';
  title?: string;
  accent?: string;
  autoFocus?: boolean;
  onSaved?: (name: string) => void;
  onCancel?: () => void;
}

/**
 * The one place a player types their nickname + flag for the Global Planet Leaderboard.
 * Works 100% offline (saved locally, synced to the micro-binary server on reconnect).
 * Key events are stopped from bubbling so typing never triggers game controls.
 */
export const PlayerNameForm: React.FC<PlayerNameFormProps> = ({
  ar,
  variant = 'card',
  title,
  accent = 'var(--arcade-primary)',
  autoFocus = false,
  onSaved,
  onCancel,
}) => {
  const { profile } = useGlobalRank();
  const [name, setName] = useState(profile.namedByUser ? profile.name : '');
  const [country, setCountry] = useState(profile.country === 'AUTO' ? guessCountry() : profile.country);
  const [error, setError] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const clean = name.replace(/\s+/g, ' ').trim();
    if (clean.length < 2) {
      setError(true);
      soundFx.playBeep(220, 0.08, 'triangle');
      return;
    }
    soundFx.playMatch();
    updatePlayerRankProfile(clean, country);
    onSaved?.(clean);
  };

  const stopKeys = (e: React.KeyboardEvent) => e.stopPropagation();
  const compact = variant === 'inline';

  return (
    <form
      onSubmit={submit}
      onKeyDown={stopKeys}
      onKeyUp={stopKeys}
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      dir={ar ? 'rtl' : 'ltr'}
      className={compact ? 'w-full space-y-1.5' : 'w-full space-y-2'}
    >
      {title && (
        <div className="flex items-center gap-1.5 text-xs font-black" style={{ color: accent }}>
          <UserRound className="w-3.5 h-3.5" />
          <span>{title}</span>
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <span className="text-xl leading-none shrink-0" aria-hidden>
          {countryToFlag(country === 'AUTO' ? 'UN' : country)}
        </span>
        <input
          type="text"
          value={name}
          autoFocus={autoFocus}
          onChange={(e) => {
            setName(e.target.value.slice(0, 14));
            setError(false);
          }}
          maxLength={14}
          enterKeyHint="done"
          autoComplete="nickname"
          placeholder={ar ? 'اكتب اسمك هنا…' : 'Type your name…'}
          aria-label={ar ? 'اسم اللاعب' : 'Player name'}
          className="flex-1 min-w-0 h-10 px-3 rounded-xl border-2 text-sm font-black outline-none transition-colors"
          style={{
            backgroundColor: 'var(--arcade-surface)',
            borderColor: error ? '#ef4444' : accent,
            color: 'var(--arcade-text)',
          }}
        />
        <button
          type="button"
          onClick={() => {
            soundFx.playBeep(640, 0.04, 'triangle');
            setName(randomNickname(ar));
            setError(false);
          }}
          className="arcade-btn w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
          title={ar ? 'اقترح لي اسماً' : 'Suggest a name'}
          aria-label={ar ? 'اسم عشوائي' : 'Random name'}
        >
          <Dices className="w-4 h-4" />
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          aria-label={ar ? 'الدولة' : 'Country'}
          className="flex-1 min-w-0 h-9 px-2 rounded-xl border text-xs font-bold outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--arcade-surface)',
            borderColor: 'var(--arcade-border-strong)',
            color: 'var(--arcade-text)',
          }}
        >
          {COUNTRY_OPTIONS.map((c) => (
            <option key={c.code} value={c.code}>
              {ar ? c.labelAr : c.labelEn}
            </option>
          ))}
        </select>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="arcade-btn h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
          >
            {ar ? 'إلغاء' : 'Cancel'}
          </button>
        )}
        <button
          type="submit"
          className="h-9 px-4 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shadow"
          style={{ background: accent, color: '#140f05' }}
        >
          <Check className="w-4 h-4" />
          <span>{ar ? 'حفظ' : 'Save'}</span>
        </button>
      </div>
      {error && (
        <div className="text-[10px] font-bold text-red-400">
          {ar ? 'الاسم لازم يكون حرفين على الأقل' : 'Name must be at least 2 characters'}
        </div>
      )}
    </form>
  );
};
