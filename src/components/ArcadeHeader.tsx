import React, { useEffect, useState } from 'react';
import { RetroTheme, Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineBadge } from './OfflineBadge';
import { Volume2, VolumeX, Globe, Wifi, ArrowLeft, ArrowRight, Trophy } from 'lucide-react';
import { SOLO } from '../utils/storage';
import { translations } from '../utils/i18n';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { getMyOverallPlanetRank, useGlobalRank } from '../utils/globalRank';

interface ArcadeHeaderProps {
  currentTheme: RetroTheme;
  onThemeChange: (theme: RetroTheme) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  lang: Language;
  onToggleLang: () => void;
  onOpenP2P: () => void;
  onOpenOfflineShare: () => void;
  onOpenLeaderboard: () => void;
  activeGameTitle?: string;
  onBackToLobby?: () => void;
}

const THEMES: { id: RetroTheme; en: string; ar: string; swatch: string; ring: string }[] = [
  { id: 'botanical', en: 'Sage', ar: 'زمردي', swatch: 'linear-gradient(135deg, #275147 0%, #e5b96f 100%)', ring: '#e5b96f' },
  { id: 'alabaster', en: 'Ivory', ar: 'عاجي', swatch: 'linear-gradient(135deg, #ffffff 0%, #0f766e 100%)', ring: '#0f766e' },
  { id: 'obsidian', en: 'Graphite', ar: 'غرافيت', swatch: 'linear-gradient(135deg, #1f2937 0%, #38bdf8 100%)', ring: '#38bdf8' },
  { id: 'terracotta', en: 'Clay', ar: 'فخاري', swatch: 'linear-gradient(135deg, #3c221e 0%, #f4976c 100%)', ring: '#f4976c' },
];

export const ArcadeHeader: React.FC<ArcadeHeaderProps> = ({
  currentTheme,
  onThemeChange,
  soundEnabled,
  onToggleSound,
  lang,
  onToggleLang,
  onOpenP2P,
  onOpenOfflineShare,
  onOpenLeaderboard,
  activeGameTitle,
  onBackToLobby,
}) => {
  const t = translations[lang];
  const ar = lang === 'ar';
  const [p2p, setP2p] = useState<P2PStatus>(btManager.status);
  const rankState = useGlobalRank();
  const overallRank = getMyOverallPlanetRank();

  useEffect(() => btManager.onStatus(setP2p), []);

  return (
    <header
      className="sticky top-0 z-30 border-b px-3 sm:px-5 py-2 shrink-0 select-none backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--arcade-surface) 88%, transparent)',
        borderColor: 'var(--arcade-border)',
        color: 'var(--arcade-text)',
      }}
      dir="ltr"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          {activeGameTitle && onBackToLobby && (
            <button
              type="button"
              onClick={() => {
                soundFx.playBeep(480, 0.04, 'triangle');
                onBackToLobby();
              }}
              className="arcade-btn w-9 h-9 rounded-xl flex items-center justify-center"
              aria-label={t.menu}
              title={t.menu}
            >
              {ar ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (activeGameTitle && onBackToLobby) onBackToLobby();
            }}
            className="text-sm sm:text-base font-extrabold tracking-tight whitespace-nowrap flex items-center gap-2 cursor-pointer"
            aria-label="PocketPlay"
          >
            <span
              className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-xs font-extrabold shadow"
              style={{
                background: 'linear-gradient(145deg, var(--arcade-accent), var(--arcade-primary))',
                color: 'var(--arcade-primary-ink)',
              }}
            >
              ◈
            </span>
            <span className="hidden sm:inline">{SOLO ? activeGameTitle : t.brand}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {!SOLO && <div className="hidden sm:block">
            <OfflineBadge lang={lang} onClick={onOpenOfflineShare} />
          </div>}

          <button
            type="button"
            onClick={() => {
              soundFx.playBeep(580, 0.04, 'triangle');
              onOpenLeaderboard();
            }}
            className="arcade-btn relative h-9 px-2.5 rounded-xl flex items-center gap-1 text-[11px] font-black whitespace-nowrap cursor-pointer"
            style={{ color: 'var(--arcade-warn)' }}
            title={ar ? 'أبطال الكوكب — الترتيب العالمي' : 'Global Planet Leaderboard'}
            aria-label={ar ? 'الترتيب العالمي' : 'Global Leaderboard'}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span className="font-num">
              {overallRank.rankInfo ? `#${overallRank.rankInfo.rank}` : ar ? 'عالمي' : 'Rank'}
            </span>
            {rankState.profile.namedByUser ? (
              <span className="hidden sm:inline max-w-[90px] truncate" dir="auto" style={{ color: 'var(--arcade-text)' }}>
                {rankState.profile.name}
              </span>
            ) : (
              <span
                className="hidden sm:inline px-1.5 py-0.5 rounded-lg text-[10px] font-black animate-pulse"
                style={{ backgroundColor: 'var(--arcade-warn)', color: '#140f05' }}
              >
                {ar ? '✏️ اسمك' : '✏️ Name'}
              </span>
            )}
            {rankState.pendingCount > 0 && (
              <span
                className="w-2 h-2 rounded-full absolute -top-0.5 -right-0.5 bg-amber-400"
                title={ar ? 'بانتظار الإنترنت للمزامنة' : 'Pending offline sync'}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playBeep(560, 0.04, 'triangle');
              onOpenP2P();
            }}
            className={`h-9 px-2.5 rounded-xl flex items-center gap-1 text-[11px] font-bold whitespace-nowrap ${
              p2p.connected ? 'arcade-btn-primary' : 'arcade-btn'
            }`}
            title={t.p2pLink}
            aria-label={t.p2pLink}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{p2p.connected ? p2p.peerLabel : '2P'}</span>
          </button>

          {/* On phones one button steps through the themes, the four circles would not fit */}
          <button
            type="button"
            onClick={() => {
              soundFx.playBeep(520, 0.03, 'triangle');
              onThemeChange(THEMES[(THEMES.findIndex((x) => x.id === currentTheme) + 1) % THEMES.length].id);
            }}
            className="arcade-btn sm:hidden w-9 h-9 rounded-xl flex items-center justify-center"
            aria-label={t.themeLabel}
          >
            <span className="w-4 h-4 rounded-full border border-white/25" style={{ background: THEMES.find((x) => x.id === currentTheme)?.swatch }} />
          </button>

          {/* Material Theme Swatches (pure visual circles) */}
          <div
            className="arcade-well hidden sm:flex items-center gap-1 rounded-xl p-1"
            aria-label={t.themeLabel}
          >
            {THEMES.map((th) => {
              const active = currentTheme === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => {
                    soundFx.playBeep(520, 0.03, 'triangle');
                    onThemeChange(th.id);
                  }}
                  title={ar ? th.ar : th.en}
                  aria-label={th.en}
                  className="p-1 rounded-lg transition-all cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: 'var(--arcade-surface)', boxShadow: '0 2px 6px rgba(0,0,0,0.22)' }
                      : { opacity: 0.65 }
                  }
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full block border border-white/25"
                    style={{
                      background: th.swatch,
                      boxShadow: active ? `0 0 0 1.5px ${th.ring}` : undefined,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playBeep(480, 0.03, 'triangle');
              onToggleLang();
            }}
            className="arcade-btn w-9 h-9 rounded-xl flex items-center justify-center"
            title="EN / عربي"
            aria-label="Toggle Language"
          >
            <Globe className="w-3.5 h-3.5 arcade-accent" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="arcade-btn w-9 h-9 rounded-xl flex items-center justify-center"
            title={ar ? 'الصوت' : 'Sound'}
            aria-label="Toggle Sound"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 arcade-accent" /> : <VolumeX className="w-3.5 h-3.5 arcade-muted" />}
          </button>

          {!SOLO && <PWAInstallButton lang={lang} />}
        </div>
      </div>
    </header>
  );
};
