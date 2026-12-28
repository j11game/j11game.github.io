import React, { useMemo, useState } from 'react';
import {
  X,
  Trophy,
  Globe,
  RefreshCw,
  Check,
  Plane,
  CloudOff,
  Crown,
  Sparkles,
  Edit3,
  Cpu,
} from 'lucide-react';
import { ARCADE_GAMES, type ArcadeGameId, type Language } from '../types/arcade';
import {
  CANONICAL_GAME_IDS,
  OVERALL_TABLE_IDX,
  countryToFlag,
  gameIdToIndex,
} from '../utils/leaderboardCodec';
import {
  getMyGameGlobalRank,
  getMyOverallPlanetRank,
  getPlayerId32,
  syncGlobalRankNow,
  updatePlayerRankProfile,
  useGlobalRank,
} from '../utils/globalRank';
import { soundFx } from '../utils/audio';

interface GlobalLeaderboardModalProps {
  lang: Language;
  initialGameId?: ArcadeGameId | null;
  onClose: () => void;
}

const COUNTRY_OPTIONS: Array<{ code: string; labelAr: string; labelEn: string }> = [
  { code: 'AUTO', labelAr: 'تلقائي 🌍', labelEn: 'Auto 🌍' },
  { code: 'KW', labelAr: '🇰🇼 الكويت', labelEn: '🇰🇼 Kuwait' },
  { code: 'SA', labelAr: '🇸🇦 السعودية', labelEn: '🇸🇦 Saudi Arabia' },
  { code: 'AE', labelAr: '🇦🇪 الإمارات', labelEn: '🇦🇪 UAE' },
  { code: 'QA', labelAr: '🇶🇦 قطر', labelEn: '🇶🇦 Qatar' },
  { code: 'BH', labelAr: '🇧🇭 البحرين', labelEn: '🇧🇭 Bahrain' },
  { code: 'OM', labelAr: '🇴🇲 عُمان', labelEn: '🇴🇲 Oman' },
  { code: 'EG', labelAr: '🇪🇬 مصر', labelEn: '🇪🇬 Egypt' },
  { code: 'JO', labelAr: '🇯🇴 الأردن', labelEn: '🇯🇴 Jordan' },
  { code: 'LB', labelAr: '🇱🇧 لبنان', labelEn: '🇱🇧 Lebanon' },
  { code: 'SY', labelAr: '🇸🇾 سوريا', labelEn: '🇸🇾 Syria' },
  { code: 'PS', labelAr: '🇵🇸 فلسطين', labelEn: '🇵🇸 Palestine' },
  { code: 'IQ', labelAr: '🇮🇶 العراق', labelEn: '🇮🇶 Iraq' },
  { code: 'YE', labelAr: '🇾🇪 اليمن', labelEn: '🇾🇪 Yemen' },
  { code: 'MA', labelAr: '🇲🇦 المغرب', labelEn: '🇲🇦 Morocco' },
  { code: 'DZ', labelAr: '🇩🇿 الجزائر', labelEn: '🇩🇿 Algeria' },
  { code: 'TN', labelAr: '🇹🇳 تونس', labelEn: '🇹🇳 Tunisia' },
  { code: 'SD', labelAr: '🇸🇩 السودان', labelEn: '🇸🇩 Sudan' },
  { code: 'TR', labelAr: '🇹🇷 تركيا', labelEn: '🇹🇷 Turkey' },
  { code: 'DE', labelAr: '🇩🇪 ألمانيا', labelEn: '🇩🇪 Germany' },
  { code: 'GB', labelAr: '🇬🇧 بريطانيا', labelEn: '🇬🇧 UK' },
  { code: 'FR', labelAr: '🇫🇷 فرنسا', labelEn: '🇫🇷 France' },
  { code: 'US', labelAr: '🇺🇸 أمريكا', labelEn: '🇺🇸 USA' },
  { code: 'JP', labelAr: '🇯🇵 اليابان', labelEn: '🇯🇵 Japan' },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatAgo(ts: number, ar: boolean): string {
  if (!ts) return ar ? 'لم يتزامن بعد' : 'Not synced yet';
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 15) return ar ? 'الآن' : 'Just now';
  if (sec < 60) return ar ? `منذ ${sec}ث` : `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return ar ? `منذ ${min}د` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return ar ? `منذ ${hr}س` : `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return ar ? `منذ ${days} يوم` : `${days}d ago`;
}

interface DisplayRow {
  rank: number;
  id32: number;
  name: string;
  country: string;
  score: number;
  wins: number;
  isMe: boolean;
  isOfflineProjected?: boolean;
}

export const GlobalLeaderboardModal: React.FC<GlobalLeaderboardModalProps> = ({
  lang,
  initialGameId,
  onClose,
}) => {
  const ar = lang === 'ar';
  const rankState = useGlobalRank();

  const [selectedTable, setSelectedTable] = useState<'overall' | ArcadeGameId>(() =>
    initialGameId && gameIdToIndex(initialGameId) >= 0 ? initialGameId : 'overall'
  );
  const [editingProfile, setEditingProfile] = useState<boolean>(() => !rankState.profile.namedByUser);
  const [nameInput, setNameInput] = useState<string>(rankState.profile.name);
  const [countryInput, setCountryInput] = useState<string>(rankState.profile.country);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const myId32 = getPlayerId32(rankState.profile.pid);
  const tableIdx = selectedTable === 'overall' ? OVERALL_TABLE_IDX : gameIdToIndex(selectedTable);
  const overallMine = getMyOverallPlanetRank();
  const gameMine = selectedTable === 'overall' ? null : getMyGameGlobalRank(selectedTable);

  const myScore = selectedTable === 'overall' ? overallMine.score : (gameMine?.bestScore ?? 0);
  const myWins = selectedTable === 'overall' ? overallMine.wins : (gameMine?.wins ?? 0);
  const myRankInfo = selectedTable === 'overall' ? overallMine.rankInfo : (gameMine?.rankInfo ?? null);

  // Build visual Top-50 list, dynamically projecting the player's local offline best if higher than synced snapshot!
  const rows: DisplayRow[] = useMemo(() => {
    const snap = rankState.snapshot;
    const base: Array<Omit<DisplayRow, 'rank'>> = [];

    if (snap && tableIdx >= 0 && tableIdx < snap.tables.length) {
      const t = snap.tables[tableIdx];
      for (const e of t.top) {
        const p = snap.players[e.playerIdx];
        if (!p) continue;
        base.push({
          id32: p.id32,
          name: p.name,
          country: p.country,
          score: e.score,
          wins: e.wins,
          isMe: p.id32 === myId32,
        });
      }
    }

    // Merge local score if player has score > 0 and isn't reflected or has beaten their synced score offline
    if (myScore > 0) {
      const existingIdx = base.findIndex((r) => r.isMe);
      const myCountry = rankState.profile.country === 'AUTO' ? 'UN' : rankState.profile.country;
      if (existingIdx >= 0) {
        const existing = base[existingIdx];
        if (myScore > existing.score || rankState.profile.name !== existing.name) {
          base[existingIdx] = {
            ...existing,
            name: rankState.profile.name,
            country: myCountry !== 'UN' ? myCountry : existing.country,
            score: Math.max(existing.score, myScore),
            wins: Math.max(existing.wins, myWins),
            isOfflineProjected: myScore > existing.score,
          };
        }
      } else {
        base.push({
          id32: myId32,
          name: rankState.profile.name,
          country: myCountry,
          score: myScore,
          wins: myWins,
          isMe: true,
          isOfflineProjected: true,
        });
      }
    }

    base.sort((a, b) => b.score - a.score || b.wins - a.wins);
    return base.slice(0, 50).map((r, i) => ({ ...r, rank: i + 1 }));
  }, [rankState.snapshot, rankState.profile, tableIdx, myId32, myScore, myWins]);

  const activeGameMeta =
    selectedTable === 'overall' ? null : ARCADE_GAMES.find((g) => g.id === selectedTable) || null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    soundFx.playMatch();
    updatePlayerRankProfile(trimmed, countryInput);
    setEditingProfile(false);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleManualSync = async () => {
    soundFx.playBeep(560, 0.04, 'triangle');
    await syncGlobalRankNow(false);
  };

  const displayTotalPlayers = Math.max(
    myRankInfo?.totalPlayers || 0,
    rankState.snapshot?.tables[tableIdx]?.totalPlayers || 0,
    rows.length
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div
        className="arcade-panel relative w-full max-w-2xl max-h-[90vh] rounded-3xl flex flex-col overflow-hidden shadow-2xl border"
        style={{ borderColor: 'var(--arcade-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-3 border-b shrink-0"
          style={{
            backgroundColor: 'var(--arcade-surface-alt)',
            borderColor: 'var(--arcade-border)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow"
              style={{
                background: 'linear-gradient(135deg, #facc15, #ea580c)',
                color: '#1a1204',
              }}
            >
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                {ar ? 'أبطال الكوكب — الترتيب العالمي' : 'Global Planet Leaderboard'}
              </h2>
              <div className="flex items-center gap-2 text-[11px] arcade-muted">
                <span>
                  {rankState.isOnline
                    ? ar
                      ? `متصل · ${formatAgo(rankState.syncedAt, true)}`
                      : `Online · ${formatAgo(rankState.syncedAt, false)}`
                    : ar
                      ? 'وضع أوفلاين ✈ (سيُزامن تلقائياً)'
                      : 'Offline ✈ (auto-syncs on reconnect)'}
                </span>
                {rankState.pendingCount > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.18)',
                      color: '#fbbf24',
                    }}
                  >
                    {ar ? `${rankState.pendingCount} بانتظار الرفع` : `${rankState.pendingCount} pending`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleManualSync}
              disabled={rankState.syncing || !rankState.isOnline}
              className="arcade-btn h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
              title={ar ? 'تحديث ومزامنة الآن' : 'Sync now'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rankState.syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{ar ? 'مزامنة' : 'Sync'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="arcade-btn w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {/* Player Identity Strip (Nickname + Flag — zero passwords!) */}
          <div
            className="rounded-2xl p-3 border"
            style={{
              backgroundColor: 'var(--arcade-surface-alt)',
              borderColor: editingProfile ? 'var(--arcade-primary)' : 'var(--arcade-border)',
            }}
          >
            {editingProfile ? (
              <form onSubmit={handleSaveProfile} className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 arcade-accent" />
                    {ar ? 'اختر لقبك في التصنيف العالمي (بدون تسجيل حساب):' : 'Choose your global nickname (no account needed):'}
                  </span>
                  {rankState.profile.namedByUser && (
                    <button
                      type="button"
                      onClick={() => setEditingProfile(false)}
                      className="text-[11px] arcade-muted hover:underline cursor-pointer"
                    >
                      {ar ? 'إلغاء' : 'Cancel'}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value.slice(0, 14))}
                    maxLength={14}
                    placeholder={ar ? 'اسمك أو لقبك...' : 'Your nickname...'}
                    className="flex-1 min-w-[140px] h-9 px-3 rounded-xl border text-xs font-bold outline-none"
                    style={{
                      backgroundColor: 'var(--arcade-surface)',
                      borderColor: 'var(--arcade-border-strong)',
                      color: 'var(--arcade-text)',
                    }}
                  />
                  <select
                    value={countryInput}
                    onChange={(e) => setCountryInput(e.target.value)}
                    className="h-9 px-2.5 rounded-xl border text-xs font-bold outline-none cursor-pointer"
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
                  <button
                    type="submit"
                    className="arcade-btn-primary h-9 px-4 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{ar ? 'حفظ ورفع' : 'Save & Sync'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-lg leading-none">
                    {countryToFlag(rankState.profile.country === 'AUTO' ? 'UN' : rankState.profile.country)}
                  </span>
                  <div>
                    <div className="text-xs font-black flex items-center gap-1.5">
                      <span>{rankState.profile.name}</span>
                      {savedFeedback && (
                        <span className="text-[10px] text-emerald-400 font-bold">
                          {ar ? '✓ تم الحفظ' : '✓ Saved'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] arcade-muted">
                      {ar
                        ? `نقاط الكوكب: ${overallMine.score.toLocaleString()} · ${overallMine.gamesPlayedCount}/23 لعبة`
                        : `Planet Pts: ${overallMine.score.toLocaleString()} · ${overallMine.gamesPlayedCount}/23 games`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(rankState.profile.name);
                    setCountryInput(rankState.profile.country);
                    setEditingProfile(true);
                  }}
                  className="arcade-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{ar ? 'تعديل الاسم/العلم' : 'Edit Profile'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Game / Overall Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playBeep(520, 0.03, 'triangle');
                setSelectedTable('overall');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                selectedTable === 'overall' ? 'arcade-btn-primary shadow' : 'arcade-btn'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{ar ? 'بطل الكوكب (الكل)' : 'Planet Champion (All)'}</span>
            </button>

            <select
              value={selectedTable === 'overall' ? '' : selectedTable}
              onChange={(e) => {
                const val = e.target.value as ArcadeGameId | '';
                soundFx.playBeep(480, 0.03, 'triangle');
                setSelectedTable(val || 'overall');
              }}
              className="flex-1 min-w-[170px] h-8 px-2.5 rounded-xl border text-xs font-bold outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--arcade-surface-alt)',
                borderColor:
                  selectedTable !== 'overall' ? 'var(--arcade-primary)' : 'var(--arcade-border-strong)',
                color: 'var(--arcade-text)',
              }}
            >
              <option value="">
                {ar ? '— اختر لعبة محددة (23 لعبة) —' : '— Select specific game (23) —'}
              </option>
              {CANONICAL_GAME_IDS.map((id) => {
                const meta = ARCADE_GAMES.find((g) => g.id === id);
                if (!meta) return null;
                return (
                  <option key={id} value={id}>
                    {meta.iconGlyph} {ar ? meta.titleAr : meta.titleEn}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Your Live Global Standing Banner */}
          <div
            className="rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-3"
            style={{
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--arcade-primary) 16%, var(--arcade-surface)) 0%, var(--arcade-surface-alt) 100%)',
              borderColor: 'var(--arcade-primary)',
            }}
          >
            <div className="space-y-0.5">
              <div className="text-[11px] font-bold arcade-muted flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--arcade-warn)' }} />
                <span>
                  {selectedTable === 'overall'
                    ? ar
                      ? 'ترتيبك العالمي الشامل'
                      : 'Your Global Planet Rank'
                    : ar
                      ? `ترتيبك في ${activeGameMeta?.titleAr || selectedTable}`
                      : `Your Rank in ${activeGameMeta?.titleEn || selectedTable}`}
                </span>
              </div>

              {myScore > 0 && myRankInfo ? (
                <>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-2xl font-black font-num" style={{ color: 'var(--arcade-primary)' }}>
                      #{myRankInfo.rank.toLocaleString()}
                    </span>
                    <span className="text-xs font-bold arcade-muted">
                      {ar
                        ? `من ${displayTotalPlayers.toLocaleString()} لاعب · أفضل ${myRankInfo.topPercent}%`
                        : `of ${displayTotalPlayers.toLocaleString()} players · Top ${myRankInfo.topPercent}%`}
                    </span>
                  </div>
                  {myRankInfo.nextRival ? (
                    <div className="text-[11px] font-semibold">
                      🎯{' '}
                      {ar
                        ? `باقي ${myRankInfo.nextRival.scoreNeeded.toLocaleString()} نقطة لتجاوز ${myRankInfo.nextRival.name} (#${myRankInfo.nextRival.rank})`
                        : `${myRankInfo.nextRival.scoreNeeded.toLocaleString()} pts to pass ${myRankInfo.nextRival.name} (#${myRankInfo.nextRival.rank})`}
                    </div>
                  ) : (
                    <div className="text-[11px] font-black text-amber-400">
                      👑 {ar ? 'أنت المتصدر #1 على الكوكب حالياً!' : 'You are currently #1 on the planet!'}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs font-bold opacity-85">
                  {ar
                    ? 'العب جولة واحدة ليسجّل رقمك وتدخل التصنيف العالمي فوراً!'
                    : 'Finish 1 round to claim your spot on the global board!'}
                </div>
              )}
            </div>

            <div className="text-end shrink-0">
              <div className="text-[10px] arcade-muted font-bold">
                {selectedTable === 'overall' ? (ar ? 'نقاط الكوكب' : 'Planet Pts') : (ar ? 'أعلى رقم لك' : 'Your Best')}
              </div>
              <div className="text-xl font-black font-num">{myScore.toLocaleString()}</div>
              {myWins > 0 && (
                <div className="text-[10px] arcade-muted font-num">
                  {ar ? `${myWins} فوز` : `${myWins} wins`}
                </div>
              )}
            </div>
          </div>

          {/* Top 50 Table */}
          <div
            className="rounded-2xl border overflow-hidden"
            style={{ borderColor: 'var(--arcade-border)' }}
          >
            <div
              className="px-3 py-2 text-[11px] font-black flex items-center justify-between border-b"
              style={{
                backgroundColor: 'var(--arcade-surface-alt)',
                borderColor: 'var(--arcade-border)',
              }}
            >
              <span>
                {ar
                  ? `نخبة العالم (أفضل ${rows.length} من ${displayTotalPlayers.toLocaleString()})`
                  : `World Top ${rows.length} (of ${displayTotalPlayers.toLocaleString()})`}
              </span>
              <span className="arcade-muted font-semibold">
                {selectedTable === 'overall' ? (ar ? 'النقاط / الفوز' : 'Pts / Wins') : (ar ? 'النتيجة' : 'Score')}
              </span>
            </div>

            {rows.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                {rankState.isOnline ? (
                  <>
                    <Trophy className="w-8 h-8 mx-auto opacity-45" />
                    <p className="text-xs font-bold arcade-muted">
                      {ar
                        ? 'كن أول بطل يسجّل اسمه في هذه اللعبة على الكوكب!'
                        : 'Be the very first champion on the planet for this game!'}
                    </p>
                  </>
                ) : (
                  <>
                    <CloudOff className="w-8 h-8 mx-auto opacity-45" />
                    <p className="text-xs font-bold arcade-muted">
                      {ar
                        ? 'أنت أوفلاين حالياً — افتح الموقع مرة بالإنترنت لتحميل ملف الكوكب المايكروي (~3 KB) ثم سيعمل أوفلاين بالكامل!'
                        : 'Offline right now — connect once to cache the ~3 KB micro-leaderboard for full offline ranking!'}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="divide-y max-h-72 overflow-y-auto" style={{ borderColor: 'var(--arcade-border)' }}>
                {rows.map((row) => {
                  const medal =
                    row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`;
                  return (
                    <div
                      key={`${row.id32}-${row.rank}`}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors"
                      style={{
                        backgroundColor: row.isMe
                          ? 'color-mix(in srgb, var(--arcade-primary) 18%, var(--arcade-surface))'
                          : undefined,
                        borderColor: 'var(--arcade-border)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 text-center font-black font-num shrink-0 text-sm">
                          {medal}
                        </span>
                        <span className="text-base leading-none shrink-0">{countryToFlag(row.country)}</span>
                        <span className={`truncate ${row.isMe ? 'font-black' : 'font-semibold'}`}>
                          {row.name}
                        </span>
                        {row.isMe && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-black shrink-0"
                            style={{
                              backgroundColor: 'var(--arcade-primary)',
                              color: 'var(--arcade-primary-ink)',
                            }}
                          >
                            {ar ? 'أنت' : 'YOU'}
                          </span>
                        )}
                        {row.isOfflineProjected && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0"
                            style={{ backgroundColor: 'rgba(245,158,11,0.2)', color: '#fbbf24' }}
                            title={ar ? 'مسجل محلياً وسيُرفع تلقائياً عند عودة الإنترنت' : 'Saved offline — auto-syncs when online'}
                          >
                            <Plane className="w-2.5 h-2.5" />
                            <span>{ar ? 'محلي' : 'Local'}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 font-num">
                        <strong className="text-sm">{row.score.toLocaleString()}</strong>
                        {row.wins > 0 && (
                          <span className="text-[10px] arcade-muted hidden sm:inline">
                            ({row.wins} {ar ? 'فوز' : 'W'})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Micro-Binary Engineering Telemetry Footer */}
        <div
          className="px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] arcade-muted shrink-0"
          style={{
            backgroundColor: 'var(--arcade-surface-alt)',
            borderColor: 'var(--arcade-border)',
          }}
        >
          <span className="flex items-center gap-1.5 font-bold">
            <Cpu className="w-3 h-3 arcade-accent" />
            <span>
              {ar
                ? `ملف العالم المايكروي (lb.bin): ${formatBytes(rankState.snapshotBytes)} · 23 لعبة + الشامل`
                : `Micro-Binary World File (lb.bin): ${formatBytes(rankState.snapshotBytes)} · 23 games + Overall`}
            </span>
          </span>
          <span className="font-num">
            {ar
              ? `${rankState.snapshot?.totalUniquePlayers.toLocaleString() || 0} لاعب عالمياً · Cloudflare Edge`
              : `${rankState.snapshot?.totalUniquePlayers.toLocaleString() || 0} players worldwide · Cloudflare Edge`}
          </span>
        </div>
      </div>
    </div>
  );
};
