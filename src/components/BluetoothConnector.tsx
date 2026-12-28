import React, { useEffect, useState } from 'react';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { soundFx } from '../utils/audio';
import { Bluetooth, Copy, Check, Link2, Unplug, X, Layers } from 'lucide-react';
import { Language } from '../types/arcade';

interface BluetoothConnectorProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
}

export const BluetoothConnector: React.FC<BluetoothConnectorProps> = ({ lang, isOpen, onClose }) => {
  const [status, setStatus] = useState<P2PStatus>(btManager.status);
  const [offerCode, setOfferCode] = useState('');
  const [remoteOffer, setRemoteOffer] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [remoteAnswer, setRemoteAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const ar = lang === 'ar';

  useEffect(() => {
    return btManager.onStatus(setStatus);
  }, []);

  if (!isOpen) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      soundFx.playBeep(660, 0.04);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setFeedback(ar ? 'تعذر النسخ التلقائي، حدد النص وانسخه يدوياً.' : 'Select and copy the code manually.');
    }
  };

  const handleHostTabs = () => {
    soundFx.playBeep(520, 0.05);
    btManager.connectTabs('host');
    setFeedback(ar ? 'افتح نفس الموقع في تبويب آخر واضغط انضمام (لاعب 2).' : 'Open this app in a second tab and click Join (Player 2).');
  };

  const handleJoinTabs = () => {
    soundFx.playBeep(560, 0.05);
    btManager.connectTabs('guest');
    setFeedback(ar ? 'جاري البحث عن التبويب المضيف...' : 'Looking for the host tab...');
  };

  const handleCreateOffer = async () => {
    try {
      setFeedback('');
      const code = await btManager.createWebRTCOffer();
      setOfferCode(code);
      soundFx.playBeep(580, 0.05);
    } catch {
      setFeedback(ar ? 'فشل إنشاء رمز الربط.' : 'Failed to create connection code.');
    }
  };

  const handleAcceptOffer = async () => {
    try {
      setFeedback('');
      const ans = await btManager.acceptWebRTCOffer(remoteOffer);
      setAnswerCode(ans);
      soundFx.playBeep(580, 0.05);
    } catch {
      setFeedback(ar ? 'رمز الدعوة غير صالح.' : 'Invalid host offer code.');
    }
  };

  const handleFinalizeAnswer = async () => {
    try {
      setFeedback('');
      await btManager.finalizeWebRTCAnswer(remoteAnswer);
      soundFx.playVictory();
    } catch {
      setFeedback(ar ? 'رمز الرد غير صالح.' : 'Invalid guest answer code.');
    }
  };

  const handleBluetoothScan = async () => {
    const res = await btManager.scanBluetoothDevice();
    if (res.ok) {
      soundFx.playVictory();
      setFeedback(ar ? `تم الاقتران بـ ${res.name}` : `Paired with ${res.name}`);
    } else {
      setFeedback(res.error || (ar ? 'تعذر الاقتران' : 'Could not pair'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 font-mono"
      dir={ar ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="arcade-mother-board w-full max-w-lg rounded-lg p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--arcade-border)] pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 arcade-accent" />
            <h2 className="text-base font-bold">
              {ar ? 'الربط المحلي بدون إنترنت (لاعب ضد لاعب)' : 'Offline Multiplayer Link (P2P)'}
            </h2>
          </div>
          <button onClick={onClose} className="arcade-btn p-1 rounded" aria-label={ar ? 'إغلاق' : 'Close'}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Status */}
        <div className="arcade-panel rounded p-3 flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="arcade-muted">{ar ? 'الحالة: ' : 'Status: '}</span>
            <strong className={status.connected ? 'arcade-accent' : ''}>
              {status.connected
                ? `${ar ? 'متصل' : 'Connected'} · ${status.peerLabel} (${status.role === 'host' ? (ar ? 'مضيف / أبيض' : 'Host / White') : (ar ? 'ضيف / أسود' : 'Guest / Black')})`
                : status.peerLabel || (ar ? 'غير متصل' : 'Not connected')}
            </strong>
          </div>
          {status.mode !== 'none' && (
            <button
              onClick={() => {
                btManager.disconnect();
                setOfferCode('');
                setAnswerCode('');
                setFeedback('');
              }}
              className="arcade-btn px-2 py-1 rounded flex items-center gap-1 text-[11px]"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>{ar ? 'فصل' : 'Disconnect'}</span>
            </button>
          )}
        </div>

        {/* Option 1: Same-device browser tabs */}
        <div className="arcade-panel rounded p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Layers className="w-4 h-4 arcade-accent" />
            <span>{ar ? '1. تبويبان على نفس الجهاز (فوري أوفلاين)' : '1. Two Tabs on This Device (Instant Offline)'}</span>
          </div>
          <p className="text-[11px] arcade-muted leading-relaxed">
            {ar
              ? 'يعمل فوراً داخل الشطرنج: افتح هذا الموقع في نافذتين، اجعل الأولى مضيفاً (الأبيض) والثانية ضيفاً (الأسود).'
              : 'Works immediately in Chess: open this app in two tabs, set one as Host (White) and the other as Guest (Black).'}
          </p>
          <div className="flex gap-2">
            <button onClick={handleHostTabs} className="arcade-btn-primary flex-1 py-2 px-3 rounded text-xs">
              {ar ? 'إنشاء غرفة (الأبيض)' : 'Host (White)'}
            </button>
            <button onClick={handleJoinTabs} className="arcade-btn flex-1 py-2 px-3 rounded text-xs font-bold">
              {ar ? 'انضمام (الأسود)' : 'Join (Black)'}
            </button>
          </div>
        </div>

        {/* Option 2: Serverless WebRTC between two devices over local Wi-Fi / Bluetooth Hotspot */}
        <div className="arcade-panel rounded p-3 space-y-3">
          <div className="text-xs font-bold">
            {ar
              ? '2. جهازان بدون إنترنت (نقطة اتصال / بلوتوث PAN / واي فاي محلي)'
              : '2. Two Devices Offline (Hotspot / BT Tethering / LAN)'}
          </div>
          <p className="text-[11px] arcade-muted leading-relaxed">
            {ar
              ? 'بدون سيرفر أو إنترنت: يولّد المضيف رمز دعوة وينسخه للضيف، ثم يعيد الضيف رمز الرد.'
              : 'Zero server or internet needed: Host creates an Offer code, Guest returns an Answer code.'}
          </p>

          <div className="grid sm:grid-cols-2 gap-3 text-[11px]">
            {/* Host flow */}
            <div className="space-y-1.5">
              <div className="font-bold">{ar ? 'الجهاز الأول (مضيف)' : 'Device 1 (Host)'}</div>
              <button onClick={handleCreateOffer} className="arcade-btn-primary w-full py-1.5 rounded text-xs">
                {ar ? 'توليد رمز الدعوة' : 'Create Offer Code'}
              </button>
              {offerCode && (
                <div className="flex gap-1">
                  <input readOnly value={offerCode} className="flex-1 bg-black/40 border border-[var(--arcade-border)] rounded px-1.5 py-1 text-[10px]" />
                  <button onClick={() => copyText(offerCode, 'offer')} className="arcade-btn px-2 rounded">
                    {copied === 'offer' ? <Check className="w-3.5 h-3.5 arcade-accent" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
              <input
                value={remoteAnswer}
                onChange={(e) => setRemoteAnswer(e.target.value)}
                placeholder={ar ? 'الصق رمز الرد هنا' : 'Paste Guest Answer code'}
                className="w-full bg-black/40 border border-[var(--arcade-border)] rounded px-2 py-1 text-[10px]"
              />
              <button onClick={handleFinalizeAnswer} disabled={!remoteAnswer.trim()} className="arcade-btn w-full py-1.5 rounded">
                {ar ? 'إتمام الربط' : 'Connect'}
              </button>
            </div>

            {/* Guest flow */}
            <div className="space-y-1.5">
              <div className="font-bold">{ar ? 'الجهاز الثاني (ضيف)' : 'Device 2 (Guest)'}</div>
              <input
                value={remoteOffer}
                onChange={(e) => setRemoteOffer(e.target.value)}
                placeholder={ar ? 'الصق رمز الدعوة هنا' : 'Paste Host Offer code'}
                className="w-full bg-black/40 border border-[var(--arcade-border)] rounded px-2 py-1 text-[10px]"
              />
              <button onClick={handleAcceptOffer} disabled={!remoteOffer.trim()} className="arcade-btn-primary w-full py-1.5 rounded text-xs">
                {ar ? 'توليد رمز الرد' : 'Create Answer Code'}
              </button>
              {answerCode && (
                <div className="flex gap-1">
                  <input readOnly value={answerCode} className="flex-1 bg-black/40 border border-[var(--arcade-border)] rounded px-1.5 py-1 text-[10px]" />
                  <button onClick={() => copyText(answerCode, 'answer')} className="arcade-btn px-2 rounded">
                    {copied === 'answer' ? <Check className="w-3.5 h-3.5 arcade-accent" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Option 3: Web Bluetooth scan (note honest browser limit) */}
        <div className="arcade-panel rounded p-3 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="font-bold flex items-center gap-1.5">
              <Bluetooth className="w-4 h-4 arcade-accent" />
              <span>{ar ? '3. اقتران جهاز بلوتوث (اختياري)' : '3. Pair Bluetooth Device (Optional)'}</span>
            </div>
            <p className="text-[11px] arcade-muted mt-0.5">
              {ar
                ? 'للمتصفحات الداعمة لـ Web Bluetooth (للتحكم بالألعاب أو الاقتران القريب).'
                : 'For browsers supporting Web Bluetooth. Use mode 2 for direct browser-to-browser play.'}
            </p>
          </div>
          <button onClick={handleBluetoothScan} className="arcade-btn px-3 py-1.5 rounded shrink-0">
            {ar ? 'بحث' : 'Scan'}
          </button>
        </div>

        {feedback && <p className="text-xs arcade-accent text-center">{feedback}</p>}
      </div>
    </div>
  );
};
