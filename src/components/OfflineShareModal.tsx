import React, { useState } from 'react';
import { Plane, Share2, ShieldCheck, Wifi, X, Loader2, RefreshCw } from 'lucide-react';
import { ARCADE_GAMES, Language } from '../types/arcade';
import { useOfflineReadiness } from '../hooks/useOfflineReadiness';
import { buildFlightFile, shareFlightFile } from '../utils/flightFile';
import { APP_VERSION, checkForUpdate } from '../utils/autoUpdate';
import { soundFx } from '../utils/audio';

interface Props {
  onClose: () => void;
  onOpenP2P: () => void;
  lang: Language;
}

export const OfflineShareModal: React.FC<Props> = ({ onClose, onOpenP2P, lang }) => {
  const { state } = useOfflineReadiness();
  const [busy, setBusy] = useState<'share' | 'update' | null>(null);
  const [msg, setMsg] = useState('');
  const ar = lang === 'ar';
  const n = ARCADE_GAMES.length;
  const safe = state === 'ready' || state === 'offline';

  const share = async () => {
    if (busy) return;
    soundFx.playBeep(560, 0.05, 'triangle');
    setBusy('share');
    try {
      const res = await shareFlightFile(await buildFlightFile());
      setMsg(res === 'shared' ? (ar ? 'انبعت ✓' : 'Sent ✓') : res === 'saved' ? (ar ? 'انحفظ PocketPlay.html بالتنزيلات ✓' : 'PocketPlay.html saved ✓') : '');
    } catch {
      setMsg(ar ? 'استنى لتخلص الألعاب تنزيل وجرب مرة ثانية.' : 'Wait until the games are stored, then try again.');
    }
    setBusy(null);
  };

  const update = async () => {
    if (busy) return;
    setBusy('update');
    const res = await checkForUpdate(true);
    setMsg(
      res === 'offline'
        ? ar ? 'ما في إنترنت. نسختك شغالة كاملة.' : 'No internet. Your copy works in full.'
        : res === 'loading'
          ? ar ? 'في نسخة جديدة عم تنزل. نسختك الحالية بتضل شغالة لتخلص.' : 'A new version is downloading. Your current one keeps working meanwhile.'
          : ar ? 'عندك آخر نسخة ✓' : 'You have the latest version ✓'
    );
    setBusy(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={ar ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="arcade-mother-board relative rounded-3xl p-5 max-w-md w-full space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Plane className="w-5 h-5 arcade-accent" />
            {ar ? 'الألعاب بدون إنترنت' : 'Games without internet'}
          </h2>
          <button type="button" onClick={onClose} className="arcade-btn w-10 h-10 rounded-xl flex items-center justify-center shrink-0" aria-label={ar ? 'إغلاق' : 'Close'}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="arcade-well rounded-2xl p-3 flex items-center gap-2.5 text-sm font-bold" style={{ color: safe ? 'var(--arcade-cool)' : 'var(--arcade-warn)' }}>
          {safe ? <ShieldCheck className="w-5 h-5 shrink-0" /> : <Loader2 className="w-5 h-5 shrink-0 animate-spin" />}
          {safe
            ? ar ? `${n} لعبة محفوظة كلها على جهازك. طير وأنت مرتاح.` : `All ${n} games are stored on this device.`
            : ar ? 'عم تنزل الألعاب، خلي الصفحة مفتوحة شوي...' : 'Storing the games, keep this page open...'}
        </div>

        <div className="space-y-2">
          <p className="text-sm leading-relaxed">
            {ar
              ? `جوال ثاني ما عنده الموقع؟ ابعتله كل الـ${n} لعبة بملف واحد، بدون إنترنت، عن طريق Quick Share.`
              : `Someone without the site? Send all ${n} games in one file with Quick Share, no internet needed.`}
          </p>
          <button type="button" onClick={share} disabled={busy !== null} className="arcade-btn-primary w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold cursor-pointer">
            {busy === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            {ar ? 'ابعت الألعاب' : 'Send the games'}
          </button>
          <button type="button" onClick={onOpenP2P} className="arcade-btn w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold cursor-pointer">
            <Wifi className="w-4 h-4" />
            {ar ? 'ابعتها مع دعوة لنلعب سوا' : 'Send them with an invitation to play'}
          </button>
          <p className="text-xs arcade-muted leading-relaxed">
            {ar
              ? 'الملف بيشتغل على أندرويد والكمبيوتر بمتصفح Chrome. الآيفون لازم يفتح الموقع مرة وحدة قبل السفر.'
              : 'The file runs on Android and computers in Chrome. An iPhone has to open the site once before the trip.'}
          </p>
        </div>

        {!window.__pp && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="arcade-muted font-num" dir="ltr">v{APP_VERSION}</span>
            <button type="button" disabled={busy !== null} onClick={update} className="arcade-btn px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'update' ? 'animate-spin' : ''}`} />
              {ar ? 'في تحديث؟' : 'Check for updates'}
            </button>
          </div>
        )}

        {msg && <p className="text-sm font-bold text-center" style={{ color: 'var(--arcade-cool)' }}>{msg}</p>}
      </div>
    </div>
  );
};
