import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, HelpCircle, X, Check } from 'lucide-react';
import { soundFx } from '../utils/audio';
import { Language } from '../types/arcade';
import { translations } from '../utils/i18n';

interface PWAInstallButtonProps {
  lang: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = translations[lang];
  const ar = lang === 'ar';

  if (isInstalled) {
    return (
      <span
        className="text-[11px] font-mono flex items-center gap-1 border px-2 py-1 rounded whitespace-nowrap"
        style={{ borderColor: 'var(--arcade-border)', color: 'var(--arcade-primary)' }}
      >
        <Check className="w-3 h-3" />
        <span className="hidden sm:inline">{t.installed}</span>
      </span>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          soundFx.playBeep(650, 0.05);
          install();
        }}
        className="arcade-btn-primary flex items-center gap-1 px-2.5 py-1 text-xs rounded whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            soundFx.playBeep(550, 0.05);
            setShowIOSGuide(true);
          }}
          className="arcade-btn flex items-center gap-1 px-2 py-1 text-xs rounded whitespace-nowrap"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t.installIOS}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-mono"
            dir={ar ? 'rtl' : 'ltr'}
          >
            <div className="arcade-mother-board w-full max-w-sm rounded-lg p-5 shadow-2xl">
              <div
                className="flex items-center justify-between border-b pb-3 mb-3"
                style={{ borderColor: 'var(--arcade-border)' }}
              >
                <h3 className="text-sm font-bold">
                  {ar ? 'تثبيت على iPhone / iPad' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 arcade-muted hover:text-[var(--arcade-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed mb-4 arcade-muted">
                {ar ? (
                  <>
                    1. اضغط على زر <strong>مشاركة (Share)</strong> أسفل Safari.
                    <br />
                    2. اختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.
                    <br />
                    3. افتح التطبيق من شاشتك الرئيسية وسيعمل دائماً بدون إنترنت.
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari.
                    <br />
                    2. Select <strong>Add to Home Screen</strong>.
                    <br />
                    3. Launch from your home screen to play offline anytime.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="arcade-btn-primary w-full py-2 text-xs rounded"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
