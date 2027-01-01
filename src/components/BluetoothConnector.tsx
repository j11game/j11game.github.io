import React, { useEffect, useRef, useState, useCallback } from 'react';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { soundLink, SoundProtocolMode } from '../utils/soundLink';
import { soundFx } from '../utils/audio';
import { Nearby } from './Nearby';
import { SOLO } from '../utils/storage';
import { buildFlightFile, shareFlightFile } from '../utils/flightFile';
import {
  Wifi,
  Camera,
  QrCode,
  Copy,
  Check,
  Unplug,
  X,
  Layers,
  Share2,
  ClipboardPaste,
  Link2,
  ImagePlus,
  Volume2,
  Mic,
  Radio,
  Monitor,
  Download,
} from 'lucide-react';
import { Language, RetroTheme } from '../types/arcade';

interface BluetoothConnectorProps {
  lang: Language;
  theme?: RetroTheme;
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string | null;
  onConsumeInitialCode?: () => void;
}

type LinkModeTab = 'near' | 'qr' | 'code' | 'sound' | 'pc_lan';
type SoundPhase = 'idle' | 'creating' | 'sending_offer' | 'waiting_reply' | 'listening_offer' | 'sending_reply' | 'connecting';

const QrCanvas: React.FC<{ value: string; size?: number }> = ({ value, size = 220 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    let alive = true;
    import('qrcode')
      .then((mod) => {
        if (!alive || !ref.current) return;
        const QR = mod.default || mod;
        return QR.toCanvas(ref.current, value, {
          width: size,
          margin: 2,
          errorCorrectionLevel: 'L',
          color: { dark: '#0f172a', light: '#ffffff' },
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [value, size]);

  return (
    <div className="bg-white p-2.5 rounded-2xl shadow-xl inline-flex items-center justify-center mx-auto">
      <canvas ref={ref} className="block rounded-lg max-w-full h-auto" />
    </div>
  );
};

export const BluetoothConnector: React.FC<BluetoothConnectorProps> = ({
  lang,
  theme = 'botanical',
  isOpen,
  onClose,
  initialCode,
  onConsumeInitialCode,
}) => {
  const [tab, setTab] = useState<LinkModeTab>(navigator.onLine && !initialCode ? 'near' : 'qr');
  const [more, setMore] = useState(false);
  const [flightFile, setFlightFile] = useState<File | null>(null);
  const [soundMode, setSoundMode] = useState<SoundProtocolMode>('audible');
  const [soundPhase, setSoundPhase] = useState<SoundPhase>('idle');
  const [micLevel, setMicLevel] = useState<number>(0);

  const [status, setStatus] = useState<P2PStatus>(btManager.status);
  const [offerCode, setOfferCode] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [scanning, setScanning] = useState<'offer' | 'answer' | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'warn'>('ok');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastOfferBytesRef = useRef<Uint8Array | null>(null);
  const lastAnswerBytesRef = useRef<Uint8Array | null>(null);
  const soundPhaseRef = useRef<SoundPhase>('idle');
  soundPhaseRef.current = soundPhase;
  const ar = lang === 'ar';

  useEffect(() => {
    return btManager.onStatus(setStatus);
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(null);
  }, []);

  const stopAllMedia = useCallback(() => {
    stopCamera();
    soundLink.stopAll();
    setSoundPhase('idle');
    setMicLevel(0);
  }, [stopCamera]);

  useEffect(() => {
    if (!isOpen) stopAllMedia();
    return () => stopAllMedia();
  }, [isOpen, stopAllMedia]);

  const setMsg = useCallback((text: string, tone: 'ok' | 'warn' = 'ok') => {
    setFeedback(text);
    setFeedbackTone(tone);
  }, []);

  // The file for a friend without the games is ready before it is asked for: sharing must follow the tap at once.
  useEffect(() => {
    setFlightFile(null);
    if (!offerCode) return;
    let alive = true;
    buildFlightFile(offerCode).then((f) => alive && setFlightFile(f)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [offerCode]);

  // Happy chime when connected
  useEffect(() => {
    if (status.connected && isOpen) {
      stopAllMedia();
      soundFx.playMatch();
      setMsg(ar ? 'تم الربط بنجاح! ابدأ اللعب الآن' : 'Connected! Start playing now', 'ok');
    }
  }, [status.connected, isOpen, ar, stopAllMedia, setMsg]);

  // === SOUND HANDSHAKE: HOST (1 CLICK) ===
  const handleSoundHost = useCallback(async () => {
    stopAllMedia();
    setFeedback('');
    setBusy(true);
    setSoundPhase('creating');
    try {
      const offerBytes = await btManager.createBinaryOffer();
      lastOfferBytesRef.current = offerBytes;

      // Start mic listening FIRST (muted while transmitting) so reply is never missed
      let micReady = true;
      try {
        await soundLink.startListening(async (rxBytes) => {
          if (!btManager.isBinaryPacket(rxBytes)) return;
          if (btManager.isBinaryOffer(rxBytes)) return; // ignore offers while waiting for answer
          if (soundPhaseRef.current === 'connecting') return;
          setSoundPhase('connecting');
          setMsg(ar ? 'التقطت الرد! جاري الاتصال المباشر...' : 'Reply heard! Connecting directly...', 'ok');
          try {
            await btManager.finalizeBinaryAnswer(rxBytes);
          } catch {
            setSoundPhase('waiting_reply');
            setMsg(ar ? 'الرد غير واضح — أعد الإرسال أو قرّب الجهازين.' : 'Unclear reply — retry closer.', 'warn');
          }
        }, setMicLevel);
      } catch {
        micReady = false;
      }

      setSoundPhase('sending_offer');
      setMsg(
        ar
          ? `جاري بث إشارة الغرفة (${offerBytes.length} بايت)... ارفع الصوت قليلاً`
          : `Broadcasting room tone (${offerBytes.length} bytes)... turn volume up`,
        'ok'
      );
      await soundLink.playBytes(offerBytes, soundMode, 50);

      setSoundPhase('waiting_reply');
      setMsg(
        micReady
          ? ar
            ? 'الآن في انتظار رد جهاز صديقك تلقائياً... (أو اضغط إعادة البث)'
            : 'Listening automatically for your friend’s reply...'
          : ar
            ? 'الميكروفون غير متاح — استخدم كاميرا QR أو نسخ الكود.'
            : 'Microphone unavailable — switch to QR or Code tab.',
        micReady ? 'ok' : 'warn'
      );
    } catch {
      stopAllMedia();
      setMsg(ar ? 'تعذر البث بالصوت — جرّب QR أو الكود.' : 'Sound broadcast failed — try QR or Code.', 'warn');
    } finally {
      setBusy(false);
    }
  }, [stopAllMedia, setMsg, ar, soundMode]);

  const handleSoundRepeatOffer = useCallback(async () => {
    const offerBytes = lastOfferBytesRef.current;
    if (!offerBytes) return;
    setSoundPhase('sending_offer');
    setMsg(ar ? 'إعادة بث إشارة الغرفة...' : 'Re-broadcasting room tone...', 'ok');
    try {
      await soundLink.playBytes(offerBytes, soundMode, 55);
      setSoundPhase('waiting_reply');
      setMsg(ar ? 'في انتظار رد صديقك...' : 'Waiting for friend’s reply...', 'ok');
    } catch {
      setSoundPhase('waiting_reply');
    }
  }, [soundMode, ar, setMsg]);

  // === SOUND HANDSHAKE: GUEST (1 CLICK) ===
  const handleSoundJoin = useCallback(async () => {
    stopAllMedia();
    setFeedback('');
    setBusy(true);
    try {
      setSoundPhase('listening_offer');
      setMsg(
        ar
          ? 'جاري الاستماع لصوت غرفة صديقك... (اضغط «إنشاء غرفة» على الجهاز الآخر)'
          : 'Listening for host tone... (tap Host on the other device)',
        'ok'
      );

      await soundLink.startListening(async (rxBytes) => {
        if (!btManager.isBinaryOffer(rxBytes)) return;
        if (soundPhaseRef.current !== 'listening_offer') return;
        setSoundPhase('sending_reply');
        setMsg(ar ? 'تم التقاط الغرفة! جاري الرد بالصوت تلقائياً...' : 'Room heard! Sending reply tone...', 'ok');
        try {
          const answerBytes = await btManager.acceptBinaryOffer(rxBytes);
          lastAnswerBytesRef.current = answerBytes;
          // Brief pause so host speaker reverb finishes and its mic is ready
          await new Promise((r) => setTimeout(r, 450));
          await soundLink.playBytes(answerBytes, soundMode, 55);
          setSoundPhase('connecting');
          setMsg(
            ar
              ? 'تم إرسال الرد! إذا لم يتصل خلال ثانيتين اضغط إعادة الرد.'
              : 'Reply sent! Tap Replay if not connected in 2 seconds.',
            'ok'
          );
        } catch {
          setSoundPhase('listening_offer');
          setMsg(ar ? 'الإشارة غير واضحة — قرّب الجهازين وحاول مجدداً.' : 'Signal unclear — move devices closer.', 'warn');
        }
      }, setMicLevel);
    } catch {
      stopAllMedia();
      setMsg(
        ar
          ? 'الميكروفون غير مسموح أو غير موجود — جرّب كاميرا QR أو تبويب الكود.'
          : 'Mic blocked or unavailable — try QR Camera or Code tab.',
        'warn'
      );
    } finally {
      setBusy(false);
    }
  }, [stopAllMedia, setMsg, ar, soundMode]);

  const handleSoundRepeatReply = useCallback(async () => {
    const ans = lastAnswerBytesRef.current;
    if (!ans) return;
    setSoundPhase('sending_reply');
    try {
      await soundLink.playBytes(ans, soundMode, 58);
      setSoundPhase('connecting');
    } catch {
      setSoundPhase('connecting');
    }
  }, [soundMode]);

  // === TEXT / QR HANDSHAKE ===
  const handleProcessCode = useCallback(
    async (raw: string, hint?: 'offer' | 'answer') => {
      const cleaned = btManager.extractCodeFromText(raw);
      if (!cleaned) return;
      setBusy(true);
      setFeedback('');
      try {
        const isOffer = btManager.isOfferCode(cleaned) || (hint === 'offer' && !offerCode);
        if (isOffer) {
          const ans = await btManager.acceptWebRTCOffer(cleaned);
          setOfferCode('');
          setAnswerCode(ans);
          soundFx.playBeep(680, 0.07, 'triangle');
          setMsg(
            ar
              ? 'ضل خطوة: خلي المضيف يصوّر هالمربع'
              : 'One step left: let the host scan this square',
            'ok'
          );
        } else {
          await btManager.finalizeWebRTCAnswer(cleaned);
          soundFx.playBeep(760, 0.08, 'triangle');
          setMsg(ar ? 'جاري إتمام الربط...' : 'Finishing connection...', 'ok');
        }
        setManualInput('');
      } catch {
        setMsg(
          ar ? 'الكود غير صالح — تأكد من نسخه كاملاً.' : 'Invalid code — make sure you copied the full code.',
          'warn'
        );
      } finally {
        // The camera stays on until here: while it runs the browser reveals the real local address.
        stopAllMedia();
        setBusy(false);
      }
    },
    [offerCode, ar, stopAllMedia, setMsg]
  );

  // Auto-process invite link opened from #pp=...
  useEffect(() => {
    if (isOpen && initialCode) {
      const code = initialCode;
      onConsumeInitialCode?.();
      setTab('qr');
      handleProcessCode(code, 'offer');
    }
  }, [isOpen, initialCode, onConsumeInitialCode, handleProcessCode]);

  const decodeQrImage = useCallback(
    (blob: Blob) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 900 / Math.max(img.width, img.height));
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const jsQRMod = await import('jsqr');
            const jsQRFn = jsQRMod.default || jsQRMod;
            const found = jsQRFn(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
            if (found?.data) handleProcessCode(found.data);
            else setMsg(ar ? 'لم يتم العثور على QR واضح في الصورة.' : 'No clear QR found in image.', 'warn');
          }
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setMsg(ar ? 'تعذّرت قراءة الصورة.' : 'Could not read image.', 'warn');
      };
      img.src = url;
    },
    [handleProcessCode, ar, setMsg]
  );

  // Global Ctrl+V / Cmd+V anywhere inside modal
  useEffect(() => {
    if (!isOpen || status.connected) return;
    const onPaste = (e: ClipboardEvent) => {
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            const file = items[i].getAsFile();
            if (file) {
              e.preventDefault();
              setTab('code');
              decodeQrImage(file);
              return;
            }
          }
        }
      }
      const text = e.clipboardData?.getData('text') || '';
      if (text.trim()) {
        e.preventDefault();
        setTab('code');
        handleProcessCode(text);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, status.connected, handleProcessCode, decodeQrImage]);

  if (!isOpen) return null;

  const handleCreateOffer = async () => {
    setBusy(true);
    setFeedback('');
    setAnswerCode('');
    try {
      // Camera first: it reads the friend's reply, and with it allowed the browser shares the real
      // hotspot address instead of a hidden name that phones often cannot find.
      if (tab === 'qr') await startScanner('answer');
      const code = await btManager.createWebRTCOffer();
      setOfferCode(code);
      soundFx.playBeep(580, 0.05, 'triangle');
      const cand = btManager.getLastCandidateInfo();
      if (cand.onlyMdns && tab === 'code') {
        setMsg(
          ar
            ? 'ملاحظة: متصفحك أخفى الـ IP المحلي (mDNS). إذا لم يتصل على نقطة الاتصال، استخدم كاميرا QR أو الصوت أو مشغّل غرف PC.'
            : 'Note: your browser hid its local IP (mDNS). If hotspot pairing stalls, use QR camera, Sound, or PC LAN Room.',
          'warn'
        );
      }
    } catch {
      setMsg(ar ? 'تعذر إنشاء غرفة الربط.' : 'Could not create room.', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleOneTapPaste = async () => {
    setFeedback('');
    if (!navigator.clipboard?.readText) {
      setMsg(ar ? 'اضغط Ctrl+V أو الصق في المربع.' : 'Press Ctrl+V or paste into the box.', 'warn');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setMsg(ar ? 'الحافظة فارغة.' : 'Clipboard is empty.', 'warn');
        return;
      }
      await handleProcessCode(text);
    } catch {
      setMsg(ar ? 'اسمح باللصق أو اضغط Ctrl+V.' : 'Allow clipboard or press Ctrl+V.', 'warn');
    }
  };

  const startScanner = async (mode: 'offer' | 'answer') => {
    stopAllMedia();
    setFeedback('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setMsg(ar ? 'الكاميرا مو متاحة هون. جرب «طرق ثانية» تحت.' : 'No camera here. Try “Other ways” below.', 'warn');
      return;
    }
    setScanning(mode);
    try {
      const [stream, jsQRMod] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        }),
        import('jsqr'),
      ]);
      const jsQRFn = jsQRMod.default || jsQRMod;
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const tick = () => {
        const v = videoRef.current;
        if (!v || !ctx || !streamRef.current) return;
        if (v.readyState >= 2 && v.videoWidth > 0) {
          canvas.width = Math.min(640, v.videoWidth);
          canvas.height = Math.round((canvas.width / v.videoWidth) * v.videoHeight);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQRFn(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          const code = found?.data ? btManager.extractCodeFromText(found.data) : '';
          // Skip foreign codes, and never let the host scan an invitation by mistake
          if (code.startsWith('PP') && btManager.isOfferCode(code) === (mode === 'offer')) {
            handleProcessCode(code, mode);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      stopCamera();
      setMsg(ar ? 'الكاميرا مو مسموحة. اسمح فيها، أو جرب «طرق ثانية» تحت.' : 'Camera blocked. Allow it, or try “Other ways” below.', 'warn');
    }
  };

  const copyText = async (text: string, key: string) => {
    soundFx.playBeep(520, 0.04, 'triangle');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      setMsg(ar ? 'تم النسخ!' : 'Copied!', 'ok');
    } catch {
      setMsg(ar ? 'تعذر النسخ التلقائي.' : 'Could not copy automatically.', 'warn');
    }
  };

  const shareText = async (text: string, key: string) => {
    soundFx.playBeep(520, 0.04, 'triangle');
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'PocketPlay Room', text });
        return;
      } catch {
        // cancelled
      }
    }
    await copyText(text, key);
  };

  const handleHostTabs = () => {
    soundFx.playBeep(520, 0.05);
    btManager.connectTabs('host');
    setMsg(ar ? 'افتح تبويباً آخر واضغط «انضمام».' : 'Open a second tab and tap Join.', 'ok');
  };

  const handleJoinTabs = () => {
    soundFx.playBeep(560, 0.05);
    btManager.connectTabs('guest');
    setMsg(ar ? 'جاري الربط مع التبويب المضيف...' : 'Linking to host tab...', 'ok');
  };

  const inviteLink = offerCode ? btManager.buildInviteLink(offerCode) : null;
  const isSoundActive = soundPhase !== 'idle';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      dir={ar ? 'rtl' : 'ltr'}
      onClick={() => {
        stopAllMedia();
        onClose();
      }}
    >
      <div
        className="arcade-mother-board w-full max-w-md rounded-3xl p-5 shadow-2xl space-y-3.5 max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(145deg, var(--arcade-accent), var(--arcade-primary))',
                color: 'var(--arcade-primary-ink)',
              }}
            >
              <Wifi className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold leading-tight truncate">
                {ar ? 'العبوا سوا' : 'Play together'}
              </h2>
              <p className="text-[11px] arcade-muted truncate">
                {SOLO ? (ar ? 'بالبيت أو حول العالم، لحد أربعة' : 'At home or around the world, up to four') : ar ? 'نفس الواي فاي، لحد أربعة' : 'Same Wi-Fi, up to four'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopAllMedia();
              onClose();
            }}
            className="arcade-btn w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            aria-label={ar ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'near' && <Nearby ar={ar} onDown={() => setTab('qr')} />}
        {tab === 'near' && !status.connected && (
          <button type="button" onClick={() => setTab('qr')} className="w-full py-1 text-xs font-bold arcade-muted underline cursor-pointer">{ar ? 'ما في نت؟ من هون' : 'No internet? This way'}</button>
        )}

        {/* Live Status Strip */}
        <div className={tab === 'near' && !status.connected ? 'hidden' : "arcade-well rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs"}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{
                backgroundColor: status.connected ? 'var(--arcade-cool)' : 'var(--arcade-warn)',
                boxShadow: status.connected ? '0 0 10px var(--arcade-cool)' : undefined,
              }}
            />
            <strong className="truncate">
              {status.connected
                ? `${ar ? 'متصل' : 'Connected'} · ${status.peerLabel}`
                : status.peerLabel || (ar ? 'جاهز للربط بدون إنترنت' : 'Ready to link offline')}
            </strong>
          </div>
          {status.mode !== 'none' && (
            <button
              type="button"
              onClick={() => {
                stopAllMedia();
                btManager.disconnect();
                setOfferCode('');
                setAnswerCode('');
                setFeedback('');
              }}
              className="arcade-btn px-2 py-1 rounded-lg flex items-center gap-1 text-[11px] shrink-0"
            >
              <Unplug className="w-3 h-3" />
              <span>{ar ? 'فصل' : 'Disconnect'}</span>
            </button>
          )}
        </div>

        {/* Everyone starts with the camera. The other ways stay one tap away. */}
        {!status.connected && !scanning && !offerCode && !answerCode && !more && tab !== 'near' && (
          <button type="button" onClick={() => setMore(true)} className="w-full py-2 text-xs font-bold arcade-muted underline cursor-pointer">
            {ar ? 'طرق ثانية (بدون كاميرا)' : 'Other ways (no camera)'}
          </button>
        )}
        {!status.connected && !scanning && more && tab !== 'near' && (
          <div className="grid grid-cols-4 gap-1 arcade-well p-1 rounded-2xl text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                stopAllMedia();
                setTab('pc_lan');
              }}
              className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                tab === 'pc_lan' ? 'arcade-btn-primary shadow' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span>{ar ? 'غرف PC' : 'PC LAN'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllMedia();
                setTab('sound');
              }}
              className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                tab === 'sound' ? 'arcade-btn-primary shadow' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>{ar ? 'بالصوت' : 'Sound'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllMedia();
                setTab('qr');
              }}
              className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                tab === 'qr' ? 'arcade-btn-primary shadow' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>{ar ? 'QR' : 'QR'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllMedia();
                setTab('code');
              }}
              className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                tab === 'code' ? 'arcade-btn-primary shadow' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>{ar ? 'كود' : 'Code'}</span>
            </button>
          </div>
        )}

        {/* === TAB 0: CROSS-ROOM PC & PHONE LAN LAUNCHER (ZERO INTERNET, THROUGH WALLS, IPv4 & IPv6!) === */}
        {!status.connected && tab === 'pc_lan' && (
          <div className="space-y-3">
            <div className="arcade-well rounded-2xl p-3.5 space-y-2.5 text-xs">
              <div className="font-extrabold text-sm flex items-center gap-2">
                <Monitor className="w-4 h-4 arcade-accent shrink-0" />
                <span>{ar ? 'غرفة الواي فاي للكمبيوتر والموبايل (5 ألعاب)' : 'Home Wi-Fi Room for PC & Phones (5 Games)'}</span>
              </div>

              <ol className="space-y-1.5 text-[11px] leading-relaxed list-decimal list-inside opacity-90">
                <li>
                  {ar
                    ? 'حمّل مشغّل الغرفة (مرة واحدة — بدون تثبيت أي برنامج)'
                    : 'Download the tiny Home Room launcher (one time, zero installs)'}
                </li>
                <li>
                  {ar
                    ? 'افتحه على كمبيوترك → سيفتح سيرفر محلي ويعرض عنواناً قصيراً (IPv4 أو IPv6)'
                    : 'Run it on your PC → opens a local server with a short address'}
                </li>
                <li>
                  {ar
                    ? 'أي كمبيوتر أو موبايل على نفس الراوتر/نقطة الاتصال يفتح العنوان ويلعب فوراً (أربعة تربح، XO، UNO، الداما، معركة السفن) حتى لو لم يفتح الموقع من قبل!'
                    : 'Any PC or phone on the same router/hotspot opens that URL and plays instantly (Connect 4, XO, UNO, Checkers, Battleship) — even if they never visited the site!'}
                </li>
              </ol>
            </div>

            <button
              type="button"
              onClick={async () => {
                soundFx.playBeep(620, 0.06, 'triangle');
                const { buildWindowsLanLauncher, downloadTextFile } = await import('../utils/lanLauncher');
                downloadTextFile(
                  'PocketPlay-LAN.bat',
                  buildWindowsLanLauncher(theme, lang),
                  'application/octet-stream'
                );
                setMsg(
                  ar
                    ? 'تم تحميل PocketPlay-LAN.bat — افتحه على كمبيوترك وشارك العنوان الذي يظهر لك!'
                    : 'Downloaded PocketPlay-LAN.bat — run it on your PC and share the shown address!',
                  'ok'
                );
              }}
              className="arcade-btn-primary w-full py-3.5 px-4 rounded-2xl text-xs font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <Download className="w-4 h-4" />
              <span>{ar ? 'تحميل مشغّل الغرفة للويندوز (.bat)' : 'Download Windows Room (.bat)'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                soundFx.playBeep(560, 0.05, 'triangle');
                const { buildUnixLanLauncher, downloadTextFile } = await import('../utils/lanLauncher');
                downloadTextFile(
                  'PocketPlay-LAN.py',
                  buildUnixLanLauncher(theme, lang),
                  'text/x-python;charset=utf-8'
                );
                setMsg(
                  ar
                    ? 'تم تحميل نسخة Mac / Linux — شغّلها بـ python3 PocketPlay-LAN.py'
                    : 'Downloaded Mac/Linux version — run: python3 PocketPlay-LAN.py',
                  'ok'
                );
              }}
              className="arcade-btn w-full py-2 rounded-xl text-[11px] font-bold"
            >
              {ar ? 'نسخة Mac / Linux (Python)' : 'Mac / Linux Version (Python)'}
            </button>

            <p className="text-[10px] arcade-muted text-center leading-relaxed">
              {ar
                ? 'يعمل بدون إنترنت وبسرعة فائقة (IPv4 و IPv6). إن ظهر تحذير Windows SmartScreen اضغط «معلومات إضافية ← تشغيل على أي حال»، وفي جدار الحماية اضغط «السماح» للشبكة الخاصة.'
                : 'Zero internet, ultra-fast IPv4 & IPv6 sync. If Windows SmartScreen appears, click More info → Run anyway, and Allow on Private networks.'}
            </p>
          </div>
        )}

        {/* Hidden image picker for reading a QR screenshot */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) decodeQrImage(file);
            e.target.value = '';
          }}
        />

        {/* === TAB 1: AUTOMATIC SOUND PAIRING (NO INTERNET, NO CAMERA, NO COPY/PASTE!) === */}
        {!status.connected && tab === 'sound' && (
          <div className="space-y-3">
            {!isSoundActive && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSoundHost}
                    className="arcade-btn-primary py-5 px-3 rounded-2xl flex flex-col items-center justify-center gap-2 text-xs font-black active:scale-95 transition-transform"
                  >
                    <Radio className="w-8 h-8" />
                    <span>{ar ? '1. إنشاء غرفة' : '1. Host Room'}</span>
                    <span className="text-[10px] opacity-85 font-semibold">
                      {ar ? 'يبث نغمة ربط قصيرة' : 'Plays short link tone'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSoundJoin}
                    className="arcade-btn py-5 px-3 rounded-2xl flex flex-col items-center justify-center gap-2 text-xs font-black active:scale-95 transition-transform"
                  >
                    <Mic className="w-8 h-8" style={{ color: 'var(--arcade-cool)' }} />
                    <span>{ar ? '2. انضمام' : '2. Join'}</span>
                    <span className="text-[10px] opacity-75 font-semibold">
                      {ar ? 'يسمع ويرتبط تلقائياً' : 'Listens & links auto'}
                    </span>
                  </button>
                </div>

                {/* Frequency mode pill: Audible (reliable on all laptops) vs Ultrasound (silent) */}
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSoundMode('audible')}
                    className={`px-3 py-1 rounded-full cursor-pointer ${
                      soundMode === 'audible' ? 'arcade-btn-primary' : 'arcade-well opacity-75'
                    }`}
                  >
                    {ar ? 'نغمة مسموعة (الأضمن)' : 'Audible (Best)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSoundMode('ultrasound')}
                    className={`px-3 py-1 rounded-full cursor-pointer ${
                      soundMode === 'ultrasound' ? 'arcade-btn-primary' : 'arcade-well opacity-75'
                    }`}
                  >
                    {ar ? 'صامت (فوق صوتي)' : 'Silent (Ultrasound)'}
                  </button>
                </div>

                <p className="text-[11px] arcade-muted text-center leading-relaxed">
                  {ar
                    ? 'الأول يضغط «إنشاء غرفة» والثاني يضغط «انضمام» — يتعرّف الجهازين على بعض بالصوت تلقائياً خلال ثوانٍ بدون كاميرا وبدون نسخ أي كود!'
                    : 'One taps Host, the other taps Join — devices handshake over sound automatically in seconds with zero camera and zero codes!'}
                </p>

                <button
                  type="button"
                  onClick={() => setTab('qr')}
                  className="w-full arcade-well px-3 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-100 opacity-90"
                  style={{ color: 'var(--arcade-cool)' }}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {ar
                      ? 'في الطائرة أو مكان صاخب؟ اضغط هنا للربط الأضمن عبر QR ✈'
                      : 'On a noisy flight? Tap here for instant QR camera link ✈'}
                  </span>
                </button>
              </>
            )}

            {isSoundActive && (
              <div className="arcade-well rounded-2xl p-4 space-y-3 text-center">
                {/* Animated live mic / broadcast meter */}
                <div className="flex items-center justify-center gap-1.5 h-10">
                  {[0.4, 0.7, 1, 0.85, 0.6, 0.9, 0.5].map((m, i) => {
                    const transmitting = soundPhase === 'sending_offer' || soundPhase === 'sending_reply';
                    const h = transmitting
                      ? 14 + Math.sin(Date.now() / 120 + i) * 10 + 10
                      : Math.max(8, Math.round(micLevel * 36 * m));
                    return (
                      <span
                        key={i}
                        className="w-2 rounded-full transition-all duration-100"
                        style={{
                          height: `${h}px`,
                          backgroundColor: transmitting ? 'var(--arcade-primary)' : 'var(--arcade-cool)',
                        }}
                      />
                    );
                  })}
                </div>

                <div className="text-xs font-extrabold">
                  {soundPhase === 'creating' && (ar ? 'جاري تجهيز الغرفة...' : 'Preparing room...')}
                  {soundPhase === 'sending_offer' && (ar ? 'جاري بث نغمة الغرفة...' : 'Broadcasting room tone...')}
                  {soundPhase === 'waiting_reply' && (ar ? 'في انتظار رد صديقك بالصوت...' : 'Listening for friend’s reply...')}
                  {soundPhase === 'listening_offer' && (ar ? 'جاري الاستماع لصوت غرفة صديقك...' : 'Listening for host tone...')}
                  {soundPhase === 'sending_reply' && (ar ? 'تم التقاط الغرفة! جاري الرد...' : 'Room heard! Replying...')}
                  {soundPhase === 'connecting' && (ar ? 'جاري فتح الاتصال المباشر...' : 'Opening direct link...')}
                </div>

                <div className="flex gap-2">
                  {soundPhase === 'waiting_reply' && lastOfferBytesRef.current && (
                    <button
                      type="button"
                      onClick={handleSoundRepeatOffer}
                      className="arcade-btn-primary flex-1 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>{ar ? 'إعادة بث النغمة' : 'Replay Tone'}</span>
                    </button>
                  )}
                  {soundPhase === 'connecting' && lastAnswerBytesRef.current && (
                    <button
                      type="button"
                      onClick={handleSoundRepeatReply}
                      className="arcade-btn-primary flex-1 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>{ar ? 'إعادة الرد' : 'Replay Reply'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      stopAllMedia();
                      setFeedback('');
                    }}
                    className="arcade-btn flex-1 py-2.5 rounded-xl text-xs font-bold"
                  >
                    {ar ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Camera Scanner */}
        {offerCode && !status.connected && tab === 'qr' && (
          <div className="text-center space-y-2">
            <p className="text-sm font-bold">{ar ? '1. خلي صاحبك يصوّر هالمربع' : '1. Your friend scans this square'}</p>
            <QrCanvas value={inviteLink || offerCode} size={232} />
            {flightFile && (
              <button
                type="button"
                onClick={async () => {
                  const res = await shareFlightFile(flightFile);
                  if (res !== 'cancelled')
                    setMsg(ar ? 'لما يفتح الملف بيطلعله مربع. صوّره من هون.' : 'When they open the file a square appears. Scan it here.');
                }}
                className="arcade-btn w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" style={{ color: 'var(--arcade-cool)' }} />
                {ar ? 'ما عنده الألعاب؟ ابعتله ياها مع الدعوة' : 'No games on their phone? Send them with the invitation'}
              </button>
            )}
            <p className="text-sm font-bold pt-1">{ar ? '2. صوّر المربع يلي طلع عنده' : '2. Scan the square on their phone'}</p>
            {!scanning && (
              <button type="button" onClick={() => startScanner('answer')} className="arcade-btn-primary w-full py-3 rounded-xl text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer">
                <Camera className="w-4 h-4" />
                {ar ? 'افتح الكاميرا' : 'Open the camera'}
              </button>
            )}
          </div>
        )}
        {scanning && (
          <div className="space-y-2 text-center">
            <div className={`relative rounded-2xl overflow-hidden bg-black border-2 ${scanning === 'answer' ? 'aspect-video' : 'aspect-[4/3]'}`} style={{ borderColor: 'var(--arcade-primary)' }}>
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-y-4 left-1/2 -translate-x-1/2 aspect-square border-2 border-white/70 rounded-2xl pointer-events-none" />
            </div>
            <button
              type="button"
              onClick={stopCamera}
              className="arcade-btn w-full py-2.5 rounded-xl text-xs font-bold"
            >
              {ar ? 'إلغاء الكاميرا' : 'Close Camera'}
            </button>
          </div>
        )}

        {/* === CAMERA === */}
        {!scanning && !status.connected && tab === 'qr' && !offerCode && !answerCode && (
          <div className="space-y-3 -order-1">
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" disabled={busy} onClick={handleCreateOffer} className="arcade-btn-primary py-5 px-3 rounded-2xl flex flex-col items-center gap-2 text-sm font-black cursor-pointer">
                <QrCode className="w-8 h-8" />
                {ar ? 'أنا بعزم' : 'I invite'}
              </button>
              <button type="button" disabled={busy} onClick={() => startScanner('offer')} className="arcade-btn py-5 px-3 rounded-2xl flex flex-col items-center gap-2 text-sm font-black cursor-pointer">
                <Camera className="w-8 h-8" style={{ color: 'var(--arcade-cool)' }} />
                {ar ? 'أنا معزوم' : 'I join'}
              </button>
            </div>
            <p className="text-xs arcade-muted leading-relaxed text-center">
              {ar
                ? 'بالطيارة: واحد يشغّل نقطة الاتصال والثاني يشبك عليها. بالبيت: نفس الراوتر بيكفي حتى لو النت مقطوع.'
                : 'On a plane: one phone turns on its hotspot, the other joins it. At home the same router is enough, even with no internet.'}
            </p>
          </div>
        )}
        {answerCode && !status.connected && tab === 'qr' && (
          <div className="text-center space-y-2">
            <p className="text-sm font-bold">{ar ? 'خلي صاحبك يصوّر هالمربع من جواله' : 'Your friend scans this square'}</p>
            <QrCanvas value={answerCode} size={250} />
            <p className="text-xs arcade-muted">{ar ? 'تأكد إنك على نفس الواي فاي أو نقطة الاتصال.' : 'Make sure you are on the same Wi-Fi or hotspot.'}</p>
          </div>
        )}

        {/* === TAB 3: COMPACT CODE / LINK FALLBACK === */}
        {!scanning && !status.connected && tab === 'code' && (
          <div className="space-y-3">
            {!offerCode && !answerCode && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreateOffer}
                    className="arcade-btn-primary py-3.5 px-3 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-xs font-black"
                  >
                    <Link2 className="w-6 h-6" />
                    <span>{ar ? 'إنشاء غرفة' : 'Host Room'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOneTapPaste}
                    className="arcade-btn py-3.5 px-3 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-xs font-black"
                  >
                    <ClipboardPaste className="w-6 h-6" style={{ color: 'var(--arcade-cool)' }} />
                    <span>{ar ? 'لصق كود' : 'Paste Code'}</span>
                  </button>
                </div>

                <div className="arcade-well rounded-2xl p-2 flex items-center gap-1.5">
                  <input
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && manualInput.trim()) handleProcessCode(manualInput);
                    }}
                    placeholder={ar ? 'الصق الكود أو اضغط Ctrl+V...' : 'Paste code or Ctrl+V...'}
                    className="flex-1 bg-transparent border-0 outline-none px-2 py-1.5 text-xs min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="arcade-btn p-2 rounded-xl shrink-0"
                    title={ar ? 'قراءة صورة QR' : 'Read QR image'}
                  >
                    <ImagePlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!manualInput.trim() || busy}
                    onClick={() => handleProcessCode(manualInput)}
                    className="arcade-btn-primary px-3 py-1.5 rounded-xl text-xs font-black shrink-0"
                  >
                    {ar ? 'اتصال' : 'Go'}
                  </button>
                </div>
              </>
            )}

            {offerCode && (
              <div className="arcade-well rounded-2xl p-3.5 space-y-2.5 text-center">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(offerCode, 'offer')}
                    className="arcade-btn-primary flex-1 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    {copiedKey === 'offer' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{ar ? 'نسخ كود الغرفة' : 'Copy Code'}</span>
                  </button>
                  {inviteLink && (
                    <button
                      type="button"
                      onClick={() => shareText(inviteLink, 'link')}
                      className="arcade-btn px-3 py-2.5 rounded-xl"
                      title={ar ? 'مشاركة رابط' : 'Share link'}
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleOneTapPaste}
                  className="arcade-btn w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <ClipboardPaste className="w-4 h-4" style={{ color: 'var(--arcade-cool)' }} />
                  <span>{ar ? 'لصق رد صديقك' : 'Paste Friend Reply'}</span>
                </button>
              </div>
            )}

            {answerCode && (
              <div className="arcade-well rounded-2xl p-3.5 space-y-2.5 text-center">
                <button
                  type="button"
                  onClick={() => copyText(answerCode, 'answer')}
                  className="arcade-btn-primary w-full py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5"
                >
                  {copiedKey === 'answer' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{ar ? 'نسخ كود الرد' : 'Copy Reply Code'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick same-device 2-tab link */}
        {more && tab !== 'near' && !status.connected && <div className="arcade-panel rounded-2xl p-3 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold">
            <Layers className="w-4 h-4 arcade-accent shrink-0" />
            <span>{ar ? 'نفس الجهاز (تبويبان)' : 'Same device (2 tabs)'}</span>
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={handleHostTabs} className="arcade-btn px-2.5 py-1 rounded-lg font-bold text-[11px]">
              {ar ? 'مضيف' : 'Host'}
            </button>
            <button type="button" onClick={handleJoinTabs} className="arcade-btn px-2.5 py-1 rounded-lg font-bold text-[11px]">
              {ar ? 'انضمام' : 'Join'}
            </button>
          </div>
        </div>}

        {status.connected && (
          <button type="button" onClick={onClose} className="arcade-btn-primary w-full py-3.5 rounded-2xl text-sm font-black cursor-pointer">
            {ar ? 'يلا نلعب' : 'Let’s play'}
          </button>
        )}

        {/* Honest crisp note about IPv6 mobile hotspots */}
        {(offerCode || answerCode) && !status.connected && (
          <p className="text-[11px] arcade-muted text-center leading-relaxed">
            {ar
              ? 'ما شبك؟ اعكسوا الأدوار: يلي مشغّل نقطة الاتصال هو يعزم. وبعض الراوترات بتعزل الأجهزة عن بعض، ساعتها استعملوا نقطة اتصال جوال.'
              : 'Not linking? Swap: the phone with the hotspot invites. Some routers keep devices apart; use a phone hotspot then.'}
          </p>
        )}

        {feedback && (
          <p
            className="text-xs font-bold text-center"
            style={{ color: feedbackTone === 'warn' ? 'var(--arcade-warn)' : 'var(--arcade-cool)' }}
          >
            {feedback}
          </p>
        )}
      </div>
    </div>
  );
};
