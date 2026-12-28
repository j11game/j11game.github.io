import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Wifi, WifiOff } from 'lucide-react';
import { Language } from '../types/arcade';
import { translations } from '../utils/i18n';

interface OfflineBadgeProps {
  lang: Language;
}

export const OfflineBadge: React.FC<OfflineBadgeProps> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const t = translations[lang];

  return (
    <div
      className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded border whitespace-nowrap"
      style={{
        borderColor: isOnline ? 'var(--arcade-border)' : 'var(--arcade-warn)',
        color: isOnline ? 'var(--arcade-primary)' : 'var(--arcade-warn)',
        backgroundColor: 'var(--arcade-surface-alt)',
      }}
    >
      {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
      <span className="hidden lg:inline">{isOnline ? t.offlineReady : t.offlineMode}</span>
    </div>
  );
};
