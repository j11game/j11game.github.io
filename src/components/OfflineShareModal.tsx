import React, { useState } from 'react';
import {
  Plane,
  Share2,
  Download,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  FileCode2,
  X,
  ArrowRight,
  ArrowLeft,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ARCADE_GAMES, Language, RetroTheme } from '../types/arcade';
import { useOfflineReadiness } from '../hooks/useOfflineReadiness';
import {
  downloadOfflinePack,
  shareOrDownloadOfflinePack,
  OFFLINE_PACK_FILENAME,
} from '../utils/offlinePack';
import {
  APP_VERSION,
  checkForLightweightUpdate,
  applyPendingUpdate,
} from '../utils/autoUpdate';
import { soundFx } from '../utils/audio';

interface OfflineShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: RetroTheme;
  lang: Language;
}

export const OfflineShareModal: React.FC<OfflineShareModalProps> = ({
  isOpen,
  onClose,
  theme,
  lang,
}) => {
  const { isOnline, state: offlineState, cachedFiles } = useOfflineReadiness();
  const [feedback, setFeedback] = useState<'shared' | 'downloaded' | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const ar = lang === 'ar';
  const StepArrow = ar ? ArrowLeft : ArrowRight;
  const totalGames = ARCADE_GAMES.length;

  if (!isOpen) return null;

  const handleManualUpdateCheck = async () => {
    if (checkingUpdate) return;
    soundFx.playBeep(540, 0.04, 'triangle');
    if (!isOnline) {
      setUpdateMsg(ar ? 'أنت حالياً أوفلاين — تعمل على النسخة المحفوظة.' : 'Currently offline — using cached version.');
      return;
    }
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      const res = await checkForLightweightUpdate(true);
      if (res.hasUpdate && res.version) {
        setUpdateMsg(ar ? 'تم العثور على إصدار أحدث! جاري التحديث مع حفظ مراحلك...' : 'Newer version found! Updating safely...');
        await applyPendingUpdate(res.version);
      } else {
        setUpdateMsg(ar ? 'أنت بالفعل على أحدث إصدار ✓' : 'You are already on the latest version ✓');
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleShare = async () => {
    if (busy) return;
    setBusy(true);
    soundFx.playBeep(560, 0.05, 'triangle');
    try {
      const res = await shareOrDownloadOfflinePack(theme, lang);
      if (res === 'shared' || res === 'downloaded') {
        setFeedback(res);
        soundFx.playBeep(740, 0.08, 'triangle');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    soundFx.playBeep(520, 0.05, 'triangle');
    downloadOfflinePack(theme, lang);
    setFeedback('downloaded');
  };

  const offlineProtected = offlineState === 'ready' || offlineState === 'offline';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={ar ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="arcade-mother-board relative rounded-3xl p-5 sm:p-6 max-w-md w-full space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-lg"
              style={{
                background: 'linear-gradient(145deg, var(--arcade-accent), var(--arcade-primary))',
                color: 'var(--arcade-primary-ink)',
              }}
            >
              <Plane className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold leading-tight">
                {ar ? 'جاهز للطيران بدون إنترنت' : 'Flight-Ready Offline'}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5 text-xs font-semibold">
                {offlineState === 'caching' ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" style={{ color: 'var(--arcade-primary)' }} />
                ) : (
                  <ShieldCheck
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: offlineProtected ? 'var(--arcade-cool)' : 'var(--arcade-warn)' }}
                  />
                )}
                <span style={{ color: offlineProtected ? 'var(--arcade-cool)' : 'var(--arcade-muted)' }}>
                  {!isOnline
                    ? ar
                      ? `وضع الطيران · ${totalGames} لعبة تعمل محلياً ✈`
                      : `Airplane mode · ${totalGames} games running locally ✈`
                    : offlineState === 'ready'
                      ? ar
                        ? `مكتمل 100% · تم حفظ ${totalGames} لعبة${cachedFiles > 0 ? ` (${cachedFiles} ملفاً)` : ''} ✓`
                        : `100% Ready · All ${totalGames} games cached${cachedFiles > 0 ? ` (${cachedFiles} files)` : ''} ✓`
                      : offlineState === 'caching'
                        ? ar
                          ? 'جاري حفظ جميع الألعاب على جهازك...'
                          : 'Caching all games to your device...'
                        : ar
                          ? 'يمكنك أيضاً مشاركة ملف واحد مستقل'
                          : 'Also shareable as one standalone file'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="arcade-btn w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            aria-label={ar ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual 3-Step Flow */}
        <div className="arcade-well rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-1 text-center">
            <div className="flex-1 flex flex-col items-center gap-1.5">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'var(--arcade-surface-alt)', color: 'var(--arcade-primary)' }}
              >
                <FileCode2 className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-bold leading-tight">
                {ar ? '1. ملف واحد' : '1. One File'}
              </span>
            </div>

            <StepArrow className="w-4 h-4 arcade-muted shrink-0 -mt-4" />

            <div className="flex-1 flex flex-col items-center gap-1.5">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'var(--arcade-surface-alt)', color: 'var(--arcade-cool)' }}
              >
                <Share2 className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-bold leading-tight">
                {ar ? '2. AirDrop / بلوتوث' : '2. AirDrop / BT'}
              </span>
            </div>

            <StepArrow className="w-4 h-4 arcade-muted shrink-0 -mt-4" />

            <div className="flex-1 flex flex-col items-center gap-1.5">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'var(--arcade-surface-alt)', color: 'var(--arcade-warn)' }}
              >
                <Smartphone className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-bold leading-tight">
                {ar ? '3. افتح والعب' : '3. Tap & Play'}
              </span>
            </div>
          </div>

          <p className="text-[11px] arcade-muted text-center leading-relaxed pt-1 border-t" style={{ borderColor: 'var(--arcade-border)' }}>
            {ar
              ? 'أرسل ملف HTML صغير جداً (~36 KB) لأولادك بالطائرة بدون نت (AirDrop أو Quick Share أو بلوتوث). يفتحونه مباشرة ويلعبون 8 ألعاب منها هوكي لشخصين على نفس الشاشة!'
              : 'Send one tiny HTML file (~36 KB) on a flight with zero internet via AirDrop, Quick Share, or Bluetooth. Tap to play 8 games including 2P split-screen Air Hockey!'}
          </p>
        </div>

        {/* Included 8-game mini preview strip */}
        <div className="flex items-center justify-center gap-1.5 flex-wrap text-xs" dir="ltr">
          {['4-Row', 'XO', '2048', 'Snake', 'Brick', 'Match', '2P Hockey', 'Mines'].map((name) => (
            <span
              key={name}
              className="px-2.5 py-1 rounded-lg font-bold text-[11px]"
              style={{
                backgroundColor: 'var(--arcade-surface-alt)',
                border: '1px solid var(--arcade-border)',
                color: 'var(--arcade-accent)',
              }}
            >
              {name}
            </span>
          ))}
        </div>

        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={handleShare}
            disabled={busy}
            className="arcade-btn-primary flex-1 py-3 px-4 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold active:scale-95 transition-transform cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>{ar ? 'مشاركة حزمة الطائرة (8 ألعاب)' : 'Share Flight Pack (8 Games)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="arcade-btn py-3 px-4 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold active:scale-95 transition-transform cursor-pointer"
            title={OFFLINE_PACK_FILENAME}
          >
            <Download className="w-4 h-4" />
            <span className="sm:hidden">{ar ? 'حفظ الملف' : 'Save .html'}</span>
          </button>
        </div>

        {/* Safe Version Check & Update (Zero Cookie / Progress Loss!) */}
        <div className="arcade-well rounded-2xl p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="arcade-muted font-mono" dir="ltr">
              v{APP_VERSION}
            </span>
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={handleManualUpdateCheck}
              className="arcade-btn px-3 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span>{ar ? 'تحديث الألعاب (بدون مسح المراحل)' : 'Check Updates (Keep Saves)'}</span>
            </button>
          </div>
          {updateMsg && (
            <p className="text-[11px] font-bold text-center" style={{ color: 'var(--arcade-cool)' }}>
              {updateMsg}
            </p>
          )}
        </div>

        <p className="text-[10px] arcade-muted text-center leading-relaxed">
          {ar
            ? 'نصيحة للآيفون: عند استلام الملف، افتحه عبر زر المشاركة ← Safari أو Chrome ليعمل اللمس واللعب بأعلى سلاسة.'
            : 'iPhone tip: if the file opens in Quick Look preview, tap Share → Open in Safari or Chrome for full touch gameplay.'}
        </p>

        {/* Feedback confirmation */}
        {feedback && (
          <div
            className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold border"
            style={{
              backgroundColor: 'var(--arcade-surface-alt)',
              borderColor: 'var(--arcade-cool)',
              color: 'var(--arcade-cool)',
            }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {feedback === 'shared'
                ? ar
                  ? 'تم إرسال ملف الألعاب!'
                  : 'Offline pack shared!'
                : ar
                  ? `تم حفظ ${OFFLINE_PACK_FILENAME}`
                  : `Saved ${OFFLINE_PACK_FILENAME}`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
