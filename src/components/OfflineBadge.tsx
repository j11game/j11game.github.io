import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Plane, Check } from 'lucide-react';
import { Language } from '../types/arcade';
import { translations } from '../utils/i18n';
import { soundFx } from '../utils/audio';

interface OfflineBadgeProps {
  lang: Language;
  onClick?: () => void;
}

export const OfflineBadge: React.FC<OfflineBadgeProps> = ({ lang, onClick }) => {
  const isOnline = useOnlineStatus();
  const t = translations[lang];
  const ar = lang === 'ar';

  return (
    <button
      type="button"
      onClick={() => {
        soundFx.playBeep(560, 0.04, 'triangle');
        onClick?.();
      }}
      title={ar ? 'جاهز بدون إنترنت — مشاركة الملف' : 'Offline ready — share pack'}
      aria-label={ar ? 'مشاركة بدون إنترنت' : 'Offline share'}
      className="arcade-btn h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap"
      style={{
        color: isOnline ? 'var(--arcade-cool)' : 'var(--arcade-warn)',
      }}
    >
      <Plane className="w-3.5 h-3.5" />
      <span className="hidden lg:inline">{isOnline ? t.offlineReady : t.offlineMode}</span>
      {isOnline && <Check className="w-3 h-3 opacity-80 hidden lg:inline" />}
    </button>
  );
};
