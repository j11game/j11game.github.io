import React, { useEffect, useState } from 'react';
import { Wifi } from 'lucide-react';
import { useLink } from '../hooks/useLink';
import { soundFx } from '../utils/audio';
import { SOLO } from '../utils/storage';
import { answer, ask, full, stopAsking, watchNear, world, type NearState } from '../utils/near';

/** The devices on the same Wi-Fi, or everybody who looks for a game: tap a name, the other one says yes, done. */
export const Nearby: React.FC<{ ar: boolean; onDown: () => void }> = ({ ar, onDown }) => {
  const [s, set] = useState<NearState | null>(null), [no, setNo] = useState(''), [all, setAll] = useState(world);
  const link = useLink();
  useEffect(() => watchNear(set, all), [all]);
  useEffect(() => {
    if (s?.down && !link.connected) onDown();
  }, [s?.down]);
  useEffect(() => {
    if (s?.ask) soundFx.tune([659, 784, 1047], 0.12, 'marimba', 0.25);
  }, [s?.ask]);
  if (link.connected && link.me === 2) return null;

  const friends = link.here.filter((i) => i).map((i) => link.names[i] || (ar ? 'صاحبك' : 'Friend'));
  if (s?.ask) {
    const who = s.ask;
    return (
      <div className="text-center space-y-4 py-3" data-ask>
        <p className="text-2xl font-black" dir="auto">{who.name}</p>
        <p className="text-base font-bold">{ar ? 'بدو يلعب معك' : 'wants to play'}</p>
        <div className="grid grid-cols-[2fr_1fr] gap-2.5">
          <button type="button" data-yes onClick={() => answer(who, true)} className="arcade-btn-primary py-5 rounded-2xl text-xl font-black cursor-pointer">{ar ? 'يلا 👍' : 'Yes 👍'}</button>
          <button type="button" onClick={() => answer(who, false)} className="arcade-btn py-5 rounded-2xl text-base font-bold cursor-pointer">{ar ? 'لا' : 'No'}</button>
        </div>
      </div>
    );
  }
  if (s?.wait) return (
    <div className="text-center space-y-4 py-5" data-wait-friend>
      <Wifi className="w-14 h-14 mx-auto animate-pulse arcade-accent" />
      <p className="text-lg font-black" dir="auto">{s.wait.name}</p>
      <p className="text-sm font-bold arcade-muted">{ar ? 'خليه يكبس «يلا»' : 'Ask them to press Yes'}</p>
      <button type="button" onClick={stopAsking} className="arcade-btn px-6 py-2 rounded-xl text-sm font-bold cursor-pointer">{ar ? 'إلغاء' : 'Cancel'}</button>
    </div>
  );
  return (
    <div className="space-y-3" data-near>
      {friends.length > 0 && <p className="text-center text-base font-black" dir="auto">✅ {friends.join(' + ')}</p>}
      {!full() && (
        <>
          {SOLO && !link.connected && (
            <div className="grid grid-cols-2 gap-2">
              {[false, true].map((w) => (
                <button key={String(w)} type="button" data-world={w} aria-pressed={w === all} onClick={() => setAll(w)} className={`${w === all ? 'arcade-btn-primary' : 'arcade-btn'} py-2.5 rounded-xl text-sm font-black cursor-pointer`}>
                  {w ? (ar ? '🌍 كل العالم' : '🌍 The world') : ar ? '🏠 نفس الواي فاي' : '🏠 Same Wi-Fi'}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-2 max-h-[45vh] overflow-y-auto">
            {s?.list.map((d) => (
              <button key={d.id} type="button" data-device onClick={() => ask(d)} className={`arcade-btn-primary w-full ${s.list.length > 4 ? 'py-3 text-base' : 'py-5 text-xl'} px-4 rounded-2xl font-black cursor-pointer active:scale-95 transition-transform`} dir="auto">{d.name}</button>
            ))}
          </div>
          {!s?.list.length && !friends.length && (
            <div className="text-center space-y-2 py-4">
              <Wifi className="w-14 h-14 mx-auto animate-pulse arcade-accent" />
              <p className="text-base font-black">{all ? (ar ? 'ما في حدا عم يستنى هلأ' : 'Nobody is waiting right now') : ar ? 'افتحوا «أنا وياه» عالجهاز التاني' : 'Open “Me & you” on the other device'}</p>
              {all && <p className="text-sm font-bold arcade-muted">{ar ? 'سكّر الشباك وكمّل لعب. اسمك بيضل مبيّن ربع ساعة، وبيطلعلك إذا حدا بدو يلعب' : 'Close this and play on. Your name stays here for 15 minutes, and you will see it when somebody wants to play'}</p>}
            </div>
          )}
          <div className="arcade-well rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="text-center">
              <p className="text-[11px] font-bold arcade-muted">{ar ? 'رقمك' : 'Your number'}</p>
              <p className="text-2xl font-black font-num tracking-widest" data-code>{s?.code || '····'}</p>
            </div>
            <label className="text-center">
              <span className="block text-[11px] font-bold arcade-muted">{ar ? 'ما طلع اسمه؟ اكتب رقمه' : 'Not listed? Type their number'}</span>
              <input
                value={no} inputMode="numeric" maxLength={4} dir="ltr" data-number
                onChange={(e) => {
                  // Arabic keyboards write their own digits
                  const v = e.target.value.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/\D/g, '');
                  setNo(v.length === 4 ? '' : v);
                  if (v.length === 4 && v !== s?.code) ask({ id: v, name: v });
                }}
                className="w-28 bg-transparent border-b-2 outline-none text-center text-2xl font-black font-num tracking-widest" style={{ borderColor: 'var(--arcade-primary)' }}
              />
            </label>
          </div>
          {s?.say && <p className="text-center text-sm font-bold" style={{ color: 'var(--arcade-warn)' }}>{s.say === 'missing' ? (ar ? 'ما في حدا بهالرقم' : 'Nobody has this number') : ar ? 'ما زبطت، جربوا مرة تانية' : 'That did not work, try again'}</p>}
        </>
      )}
    </div>
  );
};
