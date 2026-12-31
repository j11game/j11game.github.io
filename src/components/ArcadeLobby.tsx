import React, { useState, useEffect, useRef } from 'react';
import { ArcadeGameId, ARCADE_GAMES, GameCategory, Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { getArcadeStats, loadGameState, clearGameState } from '../utils/storage';
import {
  Play,
  RotateCcw,
  Trophy,
  Wifi,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  LayoutGrid,
  Zap,
  Puzzle,
  Crown,
  Spade,
  Bookmark,
  Plane,
  Share2,
  Pencil,
} from 'lucide-react';
import { GameArtTile } from './GameArtTile';
import { useOfflineReadiness } from '../hooks/useOfflineReadiness';
import { getMyOverallPlanetRank, useGlobalRank } from '../utils/globalRank';
import { countryToFlag } from '../utils/leaderboardCodec';
import { PlayerNameForm } from './PlayerNameForm';

interface ArcadeLobbyProps {
  onSelectGame: (gameId: ArcadeGameId) => void;
  onPreviewGame: (gameId: ArcadeGameId) => void;
  onShareGame: (gameId: ArcadeGameId) => void;
  onOpenP2P: () => void;
  onOpenOfflineShare: () => void;
  onOpenLeaderboard: () => void;
  lang: Language;
}

const CATEGORIES: { id: GameCategory; icon: React.ReactNode; labelEn: string; labelAr: string }[] = [
  { id: 'all', icon: <LayoutGrid className="w-4 h-4" />, labelEn: 'All', labelAr: 'الكل' },
  { id: 'arcade', icon: <Zap className="w-4 h-4" />, labelEn: 'Arcade', labelAr: 'أكشن' },
  { id: 'puzzle', icon: <Puzzle className="w-4 h-4" />, labelEn: 'Puzzle', labelAr: 'ألغاز' },
  { id: 'strategy', icon: <Crown className="w-4 h-4" />, labelEn: 'Board', labelAr: 'طاولة' },
  { id: 'cards', icon: <Spade className="w-4 h-4" />, labelEn: 'Cards', labelAr: 'ورق' },
];

export const ArcadeLobby: React.FC<ArcadeLobbyProps> = ({
  onSelectGame,
  onPreviewGame,
  onShareGame,
  onOpenP2P,
  onOpenOfflineShare,
  onOpenLeaderboard,
  lang,
}) => {
  const { isOnline, state: offlineState } = useOfflineReadiness();
  const rankState = useGlobalRank();
  const overallRank = getMyOverallPlanetRank();
  const [stats, setStats] = useState(getArcadeStats());
  const [activeCategory, setActiveCategory] = useState<GameCategory>('all');
  const [savedGames, setSavedGames] = useState<Record<string, boolean>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const ar = lang === 'ar';

  useEffect(() => {
    setStats(getArcadeStats());
    const savedMap: Record<string, boolean> = {};
    ARCADE_GAMES.forEach((g) => {
      savedMap[g.id] = Boolean(loadGameState(g.id));
    });
    setSavedGames(savedMap);
  }, []);

  const filteredGames = ARCADE_GAMES.filter(
    (g) => activeCategory === 'all' || g.category === activeCategory
  );

  // Keep slideIdx within bounds when filtering
  const safeIdx = filteredGames.length > 0 ? slideIdx % filteredGames.length : 0;
  const featured = filteredGames[safeIdx] || ARCADE_GAMES[0];
  const prevGame = filteredGames[(safeIdx - 1 + filteredGames.length) % filteredGames.length] || featured;
  const nextGame = filteredGames[(safeIdx + 1) % filteredGames.length] || featured;

  // Gentle auto-slide showcase (pauses on hover/touch)
  useEffect(() => {
    if (isPaused || filteredGames.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % filteredGames.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [isPaused, filteredGames.length]);

  const stepSlide = (dir: 1 | -1) => {
    soundFx.playBeep(dir > 0 ? 540 : 480, 0.03, 'triangle');
    setSlideIdx((i) => (i + dir + filteredGames.length) % filteredGames.length);
  };

  const handleLaunch = (gameId: ArcadeGameId) => {
    soundFx.playBeep(620, 0.05, 'triangle');
    onSelectGame(gameId);
  };

  const handleClearAllData = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    ARCADE_GAMES.forEach((g) => clearGameState(g.id));
    localStorage.removeItem('retro_arcade_80s_overall_stats');
    setStats(getArcadeStats());
    setSavedGames({});
    setConfirmClear(false);
    soundFx.playDrop();
  };

  const totalScore = Object.values(stats.highScores).reduce((a, b) => a + b, 0);
  const featScore = stats.highScores[featured.id] || 0;
  const featSaved = savedGames[featured.id];

  return (
    <div
      className="max-w-6xl mx-auto w-full flex-1 flex flex-col justify-between gap-3 sm:gap-4 px-1 sm:px-3 py-1"
      dir="ltr"
    >
      {/* Player identity: the obvious place to type your name for the Global Planet Leaderboard */}
      {(!rankState.profile.namedByUser || editingName) && (
        <div
          className="relative rounded-3xl p-3 sm:p-4 border-2 overflow-hidden"
          style={{
            borderColor: 'var(--arcade-warn)',
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--arcade-warn) 16%, var(--arcade-surface-alt)) 0%, var(--arcade-surface) 100%)',
            boxShadow: '0 0 28px color-mix(in srgb, var(--arcade-warn) 22%, transparent)',
          }}
          dir={ar ? 'rtl' : 'ltr'}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="sm:w-56 shrink-0">
              <div className="text-sm sm:text-base font-black flex items-center gap-1.5">
                <span className="text-xl">{editingName ? '✏️' : '👋'}</span>
                <span>
                  {editingName
                    ? ar
                      ? 'عدّل اسمك وعلمك'
                      : 'Edit your name & flag'
                    : ar
                      ? 'أهلاً يا بطل! شو اسمك؟'
                      : 'Hey champ! What’s your name?'}
                </span>
              </div>
              <div className="text-[11px] arcade-muted font-semibold mt-0.5">
                {ar
                  ? 'اسمك رح يظهر بترتيب أبطال الكوكب 🌍 بكل الألعاب — بدون حساب ولا كلمة سر.'
                  : 'Shown on the Global Planet Leaderboard 🌍 for every game — no account, no password.'}
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <PlayerNameForm
                ar={ar}
                accent="var(--arcade-warn)"
                onSaved={() => setEditingName(false)}
                onCancel={rankState.profile.namedByUser ? () => setEditingName(false) : undefined}
              />
            </div>
          </div>
        </div>
      )}

      {/* Top Showcase Carousel — playful, zero-scroll, icon-universal */}
      <div
        className="arcade-mother-board relative rounded-3xl p-3 sm:p-5 overflow-hidden select-none"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={(e) => {
          setIsPaused(true);
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current !== null) {
            const dx = e.changedTouches[0].clientX - touchStartX.current;
            if (Math.abs(dx) > 36) stepSlide(dx < 0 ? 1 : -1);
          }
          touchStartX.current = null;
          setIsPaused(false);
        }}
      >
        {/* Ambient theme spotlight behind featured card */}
        <div
          className="absolute inset-0 pointer-events-none opacity-25"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, var(--arcade-primary) 0%, transparent 62%)',
          }}
        />

        {/* Compact top telemetry icons (universal, no sentences) */}
        <div className="relative z-10 flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playBeep(580, 0.04, 'triangle');
                onOpenLeaderboard();
              }}
              className="arcade-btn relative px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-xs font-num cursor-pointer active:scale-95 transition-transform"
              title={ar ? 'أبطال الكوكب — الترتيب العالمي' : 'Global Planet Leaderboard'}
            >
              <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--arcade-warn)' }} />
              <strong>{totalScore.toLocaleString()}</strong>
              <span className="opacity-35">·</span>
              <span className="font-black" style={{ color: 'var(--arcade-primary)' }}>
                {overallRank.rankInfo
                  ? `🌍 #${overallRank.rankInfo.rank}`
                  : ar
                    ? '🌍 عالمي'
                    : '🌍 World'}
              </span>
              {rankState.pendingCount > 0 && (
                <span className="w-2 h-2 rounded-full absolute -top-0.5 -right-0.5 bg-amber-400" />
              )}
            </button>
            {rankState.profile.namedByUser && !editingName && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playBeep(600, 0.04, 'triangle');
                  setEditingName(true);
                }}
                className="arcade-btn px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[11px] font-black cursor-pointer active:scale-95 transition-transform max-w-[150px]"
                title={ar ? 'تعديل الاسم والعلم' : 'Edit name & flag'}
                aria-label={ar ? 'تعديل الاسم' : 'Edit name'}
              >
                <span className="text-sm leading-none">
                  {countryToFlag(rankState.profile.country === 'AUTO' ? 'UN' : rankState.profile.country)}
                </span>
                <span className="truncate" dir="auto">{rankState.profile.name}</span>
                <Pencil className="w-3 h-3 opacity-60 shrink-0" />
              </button>
            )}
            {(
              <button
                type="button"
                onClick={onOpenP2P}
                className="arcade-btn px-2.5 py-1 rounded-xl flex items-center gap-1 text-[11px] font-bold"
                style={{ color: 'var(--arcade-cool)' }}
                title="2P"
                aria-label="2P Offline Link"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>2P</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playBeep(560, 0.04, 'triangle');
                onOpenOfflineShare();
              }}
              className="arcade-btn px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[11px] font-bold active:scale-95 transition-transform"
              style={{
                borderColor:
                  offlineState === 'offline'
                    ? 'var(--arcade-warn)'
                    : offlineState === 'ready'
                      ? 'var(--arcade-cool)'
                      : 'var(--arcade-border-strong)',
                color:
                  offlineState === 'offline'
                    ? 'var(--arcade-warn)'
                    : offlineState === 'ready'
                      ? 'var(--arcade-cool)'
                      : 'var(--arcade-primary)',
              }}
              title={
                ar
                  ? `جاهز للطيران 100% (${ARCADE_GAMES.length} لعبة) · مشاركة الملف`
                  : `Flight-ready 100% (${ARCADE_GAMES.length} games) · Share file`
              }
              aria-label={ar ? 'جاهز بدون إنترنت ومشاركة' : 'Offline ready and share'}
            >
              <Plane className="w-3.5 h-3.5" />
              <span className="tracking-tight">
                {offlineState === 'offline'
                  ? ar
                    ? 'طيران ✈'
                    : 'AIRPLANE'
                  : offlineState === 'ready'
                    ? ar
                      ? 'جاهز 100% ✓'
                      : '100% READY ✓'
                    : ar
                      ? 'جاري التخزين...'
                      : 'CACHING...'}
              </span>
              <Share2 className="w-3 h-3 opacity-80" />
            </button>

            {confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="arcade-btn px-2 py-1 rounded-xl text-[11px] font-bold"
                aria-label="Cancel reset"
              >
                ✕
              </button>
            )}
            <button
              type="button"
              onClick={handleClearAllData}
              className="arcade-btn p-1.5 rounded-xl"
              style={
                confirmClear
                  ? { borderColor: 'var(--arcade-danger)', color: 'var(--arcade-danger)' }
                  : undefined
              }
              title={ar ? 'مسح المحفوظات' : 'Reset Saves'}
              aria-label="Reset Saves"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Carousel Stage */}
        <div className="relative z-10 flex items-center justify-center gap-3 sm:gap-7 py-1">
          {/* Left Arrow */}
          <button
            type="button"
            onClick={() => stepSlide(-1)}
            className="arcade-btn w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            aria-label="Previous game"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Peeking Previous Tile (desktop/tablet) */}
          <button
            type="button"
            onClick={() => stepSlide(-1)}
            className="hidden md:block w-28 h-28 rounded-2xl overflow-hidden opacity-45 scale-90 hover:opacity-80 hover:scale-95 transition-all duration-200 cursor-pointer shrink-0"
            style={{ boxShadow: 'var(--shadow-soft)' }}
            aria-label={prevGame.titleEn}
          >
            <GameArtTile gameId={prevGame.id} />
          </button>

          {/* Center Featured Playable Art Tile */}
          <div className="flex flex-col items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleLaunch(featured.id)}
              className="group relative w-44 h-44 sm:w-52 sm:h-52 md:w-56 md:h-56 rounded-3xl overflow-hidden cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]"
              style={{
                boxShadow: '0 22px 44px -14px rgba(0,0,0,0.65), 0 0 0 2px var(--arcade-primary)',
              }}
              aria-label={ar ? featured.titleAr : featured.titleEn}
            >
              <GameArtTile gameId={featured.id} />
              {/* Playable subtle center orb on hover */}
              <span
                className="absolute inset-0 bg-black/0 group-hover:bg-black/22 transition-colors flex items-center justify-center"
              >
                <span
                  className="w-14 h-14 rounded-full flex items-center justify-center opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 shadow-2xl"
                  style={{
                    backgroundColor: 'var(--arcade-primary)',
                    color: 'var(--arcade-primary-ink)',
                  }}
                >
                  <Play className="w-7 h-7 fill-current ms-1" />
                </span>
              </span>
              {featSaved && (
                <span
                  className="absolute top-2.5 end-2.5 w-7 h-7 rounded-full flex items-center justify-center shadow-lg"
                  style={{
                    backgroundColor: 'var(--arcade-primary)',
                    color: 'var(--arcade-primary-ink)',
                  }}
                >
                  <Bookmark className="w-3.5 h-3.5 fill-current" />
                </span>
              )}
            </button>

            <span dir="auto" className="-my-1 text-base font-extrabold" style={{ color: 'var(--arcade-text)' }} data-name>{ar ? featured.titleAr : featured.titleEn}</span>

            {/* Universal Action Buttons directly under spotlight */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundFx.playBeep(480, 0.04, 'triangle');
                  onPreviewGame(featured.id);
                }}
                className="arcade-btn w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer"
                title={ar ? 'كيف تلعب والتحكم' : 'How to Play & Controls'}
                aria-label={ar ? 'كيف تلعب والتحكم' : 'How to Play & Controls'}
              >
                <HelpCircle className="w-5 h-5" style={{ color: 'var(--arcade-warn)' }} />
              </button>

              <button
                type="button"
                onClick={() => handleLaunch(featured.id)}
                className="arcade-btn-primary h-11 px-8 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold active:scale-95 transition-transform"
                aria-label="Play"
              >
                <Play className="w-5 h-5 fill-current" />
                {featScore > 0 && <span className="font-num text-xs opacity-90">{featScore}</span>}
              </button>

              <button
                type="button"
                data-share
                onClick={() => onShareGame(featured.id)}
                className="arcade-btn w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer"
                title={ar ? 'شارك هاللعبة' : 'Share this game'}
                aria-label={ar ? 'شارك هاللعبة' : 'Share this game'}
              >
                <Share2 className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Peeking Next Tile (desktop/tablet) */}
          <button
            type="button"
            onClick={() => stepSlide(1)}
            className="hidden md:block w-28 h-28 rounded-2xl overflow-hidden opacity-45 scale-90 hover:opacity-80 hover:scale-95 transition-all duration-200 cursor-pointer shrink-0"
            style={{ boxShadow: 'var(--shadow-soft)' }}
            aria-label={nextGame.titleEn}
          >
            <GameArtTile gameId={nextGame.id} />
          </button>

          {/* Right Arrow */}
          <button
            type="button"
            onClick={() => stepSlide(1)}
            className="arcade-btn w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            aria-label="Next game"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Slide Dots */}
        <div className="relative z-10 flex items-center justify-center gap-1.5 mt-2.5">
          {filteredGames.map((g, i) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                soundFx.playBeep(500, 0.025, 'triangle');
                setSlideIdx(i);
              }}
              aria-label={g.titleEn}
              className="h-1.5 rounded-full transition-all duration-200 cursor-pointer"
              style={{
                width: i === safeIdx ? '20px' : '6px',
                backgroundColor:
                  i === safeIdx ? 'var(--arcade-primary)' : 'rgba(255,255,255,0.22)',
              }}
            />
          ))}
        </div>
      </div>

      {/* Icon-Only Category Filter Strip (Universal, zero words required) */}
      <div className="flex items-center justify-center gap-1 sm:gap-2">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                soundFx.playBeep(480, 0.03, 'triangle');
                setActiveCategory(cat.id);
                setSlideIdx(0);
              }}
              title={ar ? cat.labelAr : cat.labelEn}
              aria-label={cat.labelEn}
              className={`h-9 px-3.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition-transform active:scale-95 ${
                active ? 'arcade-btn-primary' : 'arcade-btn'
              }`}
            >
              {cat.icon}
              <span className="font-num text-[11px] opacity-80">
                {cat.id === 'all'
                  ? ARCADE_GAMES.length
                  : ARCADE_GAMES.filter((g) => g.category === cat.id).length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick-Launch ALL Games Mini-Dock — fits cleanly on 1 screen, NO scroll! */}
      <div className="grid grid-cols-4 sm:grid-cols-10 gap-2 sm:gap-2.5">
        {filteredGames.map((game, idx) => {
          const isActive = idx === safeIdx;
          const isSaved = savedGames[game.id];
          return (
            <button
              key={game.id}
              type="button"
              onMouseEnter={() => setSlideIdx(idx)}
              onClick={() => handleLaunch(game.id)}
              title={ar ? game.titleAr : game.titleEn}
              className="group flex flex-col gap-1 min-w-0 cursor-pointer transition-transform duration-150 hover:scale-105 active:scale-95"
            >
              <div className="relative w-full aspect-square rounded-2xl overflow-hidden" style={{
                boxShadow: isActive
                  ? '0 0 0 2.5px var(--arcade-primary), 0 8px 20px -6px rgba(0,0,0,0.65)'
                  : '0 0 0 1px var(--arcade-border-strong), 0 4px 10px -4px rgba(0,0,0,0.4)',
              }}>
              <GameArtTile gameId={game.id} />

              {/* Tiny corner cue for saved game */}
              {isSaved && (
                <span
                  className="absolute top-1 end-1 w-4 h-4 rounded-full flex items-center justify-center shadow"
                  style={{
                    backgroundColor: 'var(--arcade-primary)',
                    color: 'var(--arcade-primary-ink)',
                  }}
                >
                  <Play className="w-2.5 h-2.5 fill-current ms-px" />
                </span>
              )}

              {/* Subtle hover play flash */}
              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/28 transition-colors flex items-center justify-center">
                <Play className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 scale-75 group-hover:scale-100 transition-all fill-current drop-shadow" />
              </span>
              </div>
              <span data-label dir="auto" className="w-full text-center text-xs font-bold leading-normal line-clamp-2" style={{ color: 'var(--arcade-text)' }}>{ar ? game.titleAr : game.titleEn}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
