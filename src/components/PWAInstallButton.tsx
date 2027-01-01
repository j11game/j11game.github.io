import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, HelpCircle, X, Check } from 'lucide-react';
import { soundFx } from '../utils/audio';
import { Language } from '../types/arcade';
import { translations } from '../utils/i18n';

interface PWAInstallButtonProps {
  lang: Language;
  /** In the bar of the game that stands alone: always with its words, and gone once installed */
  solo?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang, solo }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = translations[lang];
  const ar = lang === 'ar';

  if (isInstalled && solo) return null;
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
        <span className={solo ? '' : 'hidden sm:inline'}>{solo && ar ? 'ثبّتها' : t.installApp}</span>
      </button>
    );
  }

  // Some browsers never offer it by themselves, but have it in their menu
  if (isIOS || solo) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            soundFx.playBeep(550, 0.05);
            setShowIOSGuide(true);
          }}
          data-install
          className={`${solo ? 'arcade-btn-primary' : 'arcade-btn'} flex items-center gap-1 px-2 py-1 text-xs rounded whitespace-nowrap`}
        >
          {solo ? <Download className="w-3.5 h-3.5" /> : <HelpCircle className="w-3.5 h-3.5" />}
          <span className={solo ? '' : 'hidden sm:inline'}>{solo ? (ar ? 'ثبّتها' : t.installApp) : t.installIOS}</span>
        </button>

        {showIOSGuide && createPortal(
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
                  {isIOS ? (ar ? 'تثبيت على iPhone / iPad' : 'Install on iPhone / iPad') : ar ? 'ثبّتها على جهازك' : 'Install on this device'}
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
                {(isIOS
                  ? ar
                    ? ['اكبس زر المشاركة ⬆️ بـ Safari. إذا ما شفته، اكبس ⋯ أول.', 'اختار «إضافة إلى الشاشة الرئيسية».', 'افتحها من الأيقونة مرة وحدة والنت شغال، وبعدها بتشتغل بلا نت.']
                    : ['Tap Share ⬆️ in Safari. If it is not there, tap ⋯ first.', 'Choose “Add to Home Screen”.', 'Open it from its icon once while online. After that it works offline.']
                  : ar
                    ? ['افتح قائمة المتصفح ⋮', 'اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', 'افتحها من الأيقونة، وبتشتغل بلا نت.']
                    : ['Open the menu of the browser ⋮', 'Choose “Install app” or “Add to Home screen”.', 'Open it from its icon. It works offline.']
                ).map((line, i) => <span key={line} className="block">{i + 1}. {line}</span>)}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="arcade-btn-primary w-full py-2 text-xs rounded"
              >
                {t.close}
              </button>
            </div>
          </div>,
          document.body
        )}
      </>
    );
  }

  return null;
};
