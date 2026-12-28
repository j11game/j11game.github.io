import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { Language, RetroTheme } from '../types/arcade';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  downloadOfflinePack,
  shareOrDownloadOfflinePack,
  OFFLINE_PACK_FILENAME,
} from '../utils/offlinePack';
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
  const isOnline = useOnlineStatus();
  const [swReady, setSwReady] = useState(false);
  const [feedback, setFeedback] = useState<'shared' | 'downloaded' | null>(null);
  const [busy, setBusy] = useState(false);
  const ar = lang === 'ar';
  const StepArrow = ar ? ArrowLeft : ArrowRight;

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    let active = true;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (active) setSwReady(Boolean(reg?.active));
        })
        .catch(() => {
          if (active) setSwReady(false);
        });
    } else {
      setSwReady(false);
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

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

  const offlineProtected = swReady || !isOnline;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={ar ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="arcade-mother-board relative rounded-3xl p-5 sm:p-6 max-w-md w-full space-y-4"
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
                {ar ? 'جاهز بدون إنترنت' : 'Offline Ready'}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5 text-xs font-semibold">
                <ShieldCheck
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: offlineProtected ? 'var(--arcade-cool)' : 'var(--arcade-warn)' }}
                />
                <span style={{ color: offlineProtected ? 'var(--arcade-cool)' : 'var(--arcade-muted)' }}>
                  {!isOnline
                    ? ar
                      ? 'وضع الطيران · تعمل الألعاب محلياً'
                      : 'Airplane mode · Playing offline'
                    : swReady
                      ? ar
                        ? 'تم حفظ التطبيق على جهازك'
                        : 'Cached on this device'
                      : ar
                        ? 'يعمل أيضاً عبر ملف واحد مستقل'
                        : 'Shareable as one standalone file'}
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

        {/* Visual 3-Step Flow (universal icons + crisp short captions) */}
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
                {ar ? 'AirDrop / بلوتوث' : 'AirDrop / BT'}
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
              ? 'أرسل ملف HTML لصديقك بدون نت (AirDrop أو Quick Share أو بلوتوث). يفتحه مباشرة ويلعب 6 ألعاب فوراً!'
              : 'Send one tiny HTML file via AirDrop, Quick Share, or Bluetooth. Your friend taps it to play 6 games offline!'}
          </p>
        </div>

        {/* Included 6-game mini preview strip */}
        <div className="flex items-center justify-center gap-1.5 flex-wrap text-xs" dir="ltr">
          {['4-Row', 'XO', '2048', 'Snake', 'Brick', 'Match'].map((name) => (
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
            className="arcade-btn-primary flex-1 py-3 px-4 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold active:scale-95 transition-transform"
          >
            <Share2 className="w-4 h-4" />
            <span>{ar ? 'مشاركة الملف لصديق' : 'Share Offline Pack'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="arcade-btn py-3 px-4 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold active:scale-95 transition-transform"
            title={OFFLINE_PACK_FILENAME}
          >
            <Download className="w-4 h-4" />
            <span className="sm:hidden">{ar ? 'حفظ الملف' : 'Save .html'}</span>
          </button>
        </div>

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
