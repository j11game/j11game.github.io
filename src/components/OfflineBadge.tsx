import React from 'react';
import { useOfflineReadiness } from '../hooks/useOfflineReadiness';
import { Plane, Check, Loader2 } from 'lucide-react';
import { ARCADE_GAMES, Language } from '../types/arcade';
import { soundFx } from '../utils/audio';

interface OfflineBadgeProps {
  lang: Language;
  onClick?: () => void;
}

export const OfflineBadge: React.FC<OfflineBadgeProps> = ({ lang, onClick }) => {
  const { state, cachedFiles } = useOfflineReadiness();
  const ar = lang === 'ar';
  const count = ARCADE_GAMES.length;

  const label =
    state === 'offline'
      ? ar
        ? 'وضع الطيران ✈'
        : 'Airplane Mode'
      : state === 'ready'
        ? ar
          ? `جاهز للطيران 100% (${count})`
          : `Flight-Ready 100% (${count})`
        : state === 'caching'
          ? ar
            ? 'جاري التحميل للطيران...'
            : 'Caching for flight...'
          : ar
            ? 'مشاركة أوفلاين'
            : 'Offline Share';

  const color =
    state === 'offline'
      ? 'var(--arcade-warn)'
      : state === 'ready'
        ? 'var(--arcade-cool)'
        : 'var(--arcade-primary)';

  const tooltip =
    state === 'ready' && cachedFiles > 0
      ? ar
        ? `تم تخزين ${count} لعبة (${cachedFiles} ملفاً محلياً) — أغلق النت واطلع الطائرة بأمان!`
        : `${count} games cached (${cachedFiles} local files) — safe to switch on Airplane Mode!`
      : label;

  return (
    <button
      type="button"
      onClick={() => {
        soundFx.playBeep(560, 0.04, 'triangle');
        onClick?.();
      }}
      title={tooltip}
      aria-label={label}
      className="arcade-btn h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap"
      style={{ color }}
    >
      {state === 'caching' ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Plane className="w-3.5 h-3.5" />
      )}
      <span className="hidden lg:inline">{label}</span>
      {state === 'ready' && <Check className="w-3 h-3 opacity-90 hidden lg:inline" />}
    </button>
  );
};
