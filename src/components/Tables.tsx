import React, { useEffect, useRef, useState } from 'react';
import { soundFx } from '../utils/audio';
import { btManager, isCalm } from '../utils/bluetooth';
import { ask, know, mates, openTable, sendAway, stopAsking, watchTables, whoIs, type Near, type NearState, type Sit } from '../utils/near';

/**
 * Open tables. While somebody plays against the computer, real players may take the chairs of the computer players in the middle
 * of the game; when they leave, the computer goes on for them. If the owner of the table leaves, the others go on against the computer.
 */
const GATE = 'pp_gate', TOLD = 'pp_gate_told';
/** The open tables were offered once since the page was opened */
let offered = false;
type Sheet = 'new' | 'rules' | 'look' | 'tables' | number | null;
interface At { game?: string; sheet: Sheet; setSheet: (s: Sheet) => void; linked: boolean; abroad: boolean; host: boolean; seat: number; here: number[]; names: string[]; /** The free chairs: p a partner, o an opponent */ free: string }

export function useDoor({ game, sheet, setSheet, linked, abroad, host, seat, here, names, free }: At) {
  // 0 everybody may come in, 1 friends, 2 nobody
  const [gate, setGate] = useState(() => Number(localStorage.getItem(GATE) || 0));
  const [news, setNews] = useState<((ar: boolean) => string) | null>(null), was = useRef<{ here: number[]; host: boolean } | null>(null);
  // The names as last seen: they are wanted when somebody is gone already
  const live = useRef(names);
  if (names.length) live.current = names;
  const say = (fn: (ar: boolean) => string, up = true) => (setNews(() => fn), soundFx.tune(up ? [659, 784, 1047] : [784, 587], 0.12, 'marimba', 0.25));
  const show = game && host && gate < 2 && (!linked || abroad) && free ? `${game}:${free}` : '';
  useEffect(() => {
    openTable(show, gate === 1);
    if (!show || gate || localStorage.getItem(TOLD) || !navigator.onLine) return;
    localStorage.setItem(TOLD, '1');
    setNews(() => (ar: boolean) => (ar ? 'طاولتك مفتوحة: أي لاعب بيقدر يفوت محل الكمبيوتر. بتغيّرها من 🌍' : 'Your table is open: players may take the place of a computer player. Change it at 🌍'));
  }, [show, gate]);
  // Who leaves the game leaves the table; the others play on
  useEffect(() => () => openTable('', false), []);

  useEffect(() => {
    if (!news) return;
    const t = window.setTimeout(() => setNews(null), 5200);
    return () => window.clearTimeout(t);
  }, [news]);
  useEffect(() => {
    const old = was.current, name = (p: number) => live.current[p];
    was.current = linked && abroad ? { here, host } : null;
    if (!was.current) {
      if (old && !old.host) say((ar) => (ar ? 'انقطع الوصل مع الطاولة، كمّل مع الكمبيوتر 🤖' : 'The table is gone, go on with the computer 🤖'), false);
      else if (old) say((ar) => (ar ? `${name(old.here.at(-1)!) || 'اللاعب'} طلع، والكمبيوتر بيكمّل عنه 🤖` : `${name(old.here.at(-1)!) || 'The player'} left, the computer goes on 🤖`), false);
      return;
    }
    const came = here.find((p) => p !== seat && !old?.here.includes(p)), gone = old?.here.find((p) => !here.includes(p));
    if (came !== undefined) say((ar) => (host ? (ar ? `👤 ${name(came) || 'لاعب'} فات يلعب معكم ⏳` : `👤 ${name(came) || 'A player'} came in ⏳`) : ar ? '👤 صرت عالطاولة. العب قبل ما يخلص الرمل ⏳' : '👤 You are at the table. Play before the sand is through ⏳'));
    else if (gone !== undefined) say((ar) => (ar ? `${name(gone) || 'لاعب'} طلع، والكمبيوتر بيكمّل عنه 🤖` : `${name(gone) || 'A player'} left, the computer goes on 🤖`), false);
  }, [linked, abroad, here.join()]);

  // Somebody plays right now: offered once, and never in the middle of a window
  const idle = !!game && !linked && !sheet;
  useEffect(() => {
    if (!idle || offered || !navigator.onLine) return;
    const stop = watchTables(game!, (list) => {
      if (!list.length || offered) return;
      offered = true;
      setSheet('tables');
    });
    // Later the others are asked about this table instead
    const t = window.setTimeout(stop, 20_000);
    return () => (window.clearTimeout(t), stop());
  }, [idle]);

  return { news, gate, setGate: (n: number) => (localStorage.setItem(GATE, String(n)), setGate(n)) };
}

const Box: React.FC<{ ar: boolean; close: () => void; children: React.ReactNode }> = ({ ar, close, children }) => (
  <div className="fixed inset-0 z-[45] flex items-center justify-center bg-black/70 p-3" dir={ar ? 'rtl' : 'ltr'} onClick={close}>
    <div role="dialog" className="arcade-mother-board rounded-3xl p-4 w-full max-w-md max-h-full overflow-y-auto space-y-3 text-center" onClick={(e) => e.stopPropagation()}>{children}</div>
  </div>
);

/** Who plays right now, and who may come to my table */
export const Tables: React.FC<{ ar: boolean; game: string; linked: boolean; door: { gate: number; setGate: (n: number) => void }; close: () => void }> = ({ ar, game, linked, door, close }) => {
  const [{ list, s }, set] = useState<{ list: Near[]; s?: NearState }>({ list: [] }), [people, setPeople] = useState(mates), [calm, setCalm] = useState(isCalm);
  useEffect(() => watchTables(game, (all, now) => set({ list: all, s: now })), [people]);
  const go = (d: Near, sit: Sit) => (soundFx.playBeep(620, 0.05, 'triangle'), ask(d, sit));
  const mark = (id: string, k: number) => (know(id, '', k), setPeople(mates()));
  if (s?.wait) return (
    <Box ar={ar} close={() => {}}>
      <p className="text-3xl animate-pulse">🃏</p>
      <p className="text-lg font-black" dir="auto" data-entering>{s.wait.name}</p>
      <p className="text-sm font-bold arcade-muted">{ar ? 'عم نقعدك عالطاولة…' : 'Taking your seat…'}</p>
      <button type="button" onClick={stopAsking} className="arcade-btn px-6 py-2 rounded-xl text-sm font-bold">{ar ? 'إلغاء' : 'Cancel'}</button>
    </Box>
  );
  return (
    <Box ar={ar} close={close}>
      {!linked && (
        <>
          <h3 className="text-xl font-extrabold">{list.length ? (ar ? '🌍 ناس عم تلعب هلأ' : '🌍 Playing right now') : ar ? '🌍 العب مع ناس' : '🌍 Play with people'}</h3>
          {list.length > 0 && <p className="text-xs font-bold arcade-muted">{ar ? 'بتقعد محل الكمبيوتر وبتكمّل معهم. شو بدك تكون؟' : 'You take the chair of a computer player. What do you want to be?'}</p>}
          <div className="space-y-2 max-h-[38vh] overflow-y-auto">
            {list.map((d) => (
              <div key={d.id} data-table className="arcade-well rounded-2xl p-2 flex items-center gap-2">
                <b className="flex-1 min-w-0 truncate text-start" dir="auto">{d.name}</b>
                {([['p', ar ? '🤝 شريك' : '🤝 Partner'], ['o', ar ? '⚔️ خصم' : '⚔️ Opponent']] as [Sit, string][]).map(([sit, text]) => d.open!.split(':')[1].includes(sit) && (
                  <button key={sit} type="button" data-sit={sit} onClick={() => go(d, sit)} className="arcade-btn-primary px-3 py-2.5 rounded-xl text-sm font-black">{text}</button>
                ))}
              </div>
            ))}
          </div>
          {s?.say && <p className="text-sm font-bold" style={{ color: 'var(--arcade-warn)' }}>{ar ? 'حدا سبقك عالكرسي أو انقطع الوصل. جرّب مرة تانية' : 'Somebody was faster, or the line broke. Try again'}</p>}
          {!list.length && <p className="text-sm font-bold arcade-muted">{!navigator.onLine || s?.down ? (ar ? 'بدها إنترنت. العب مع الكمبيوتر عبين ما يرجع' : 'This needs the internet. Play against the computer until it is back') : door.gate === 2 ? (ar ? 'ما في حدا عم يلعب هلأ' : 'Nobody plays right now') : ar ? 'ما في حدا هلأ. العب مع الكمبيوتر، وأول واحد بيجي بيفوت معك' : 'Nobody right now. Play against the computer, the first one who comes joins you'}</p>}
        </>
      )}
      <div className="space-y-1.5">
        <p className="text-sm font-extrabold">{ar ? 'مين بيقدر يفوت على طاولتي؟' : 'Who may come to my table?'}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {(ar ? ['الكل', '⭐ رفقاتي', 'ولا حدا'] : ['Everybody', '⭐ Friends', 'Nobody']).map((t, i) => (
            <button key={i} type="button" data-gate={i} aria-pressed={door.gate === i} onClick={() => door.setGate(i)} className={`${door.gate === i ? 'arcade-btn-primary' : 'arcade-btn'} py-2 rounded-xl text-xs font-extrabold`}>{t}</button>
          ))}
        </div>
        <p className="text-[11px] font-bold arcade-muted">{ar ? 'بيشوفوا بس اسمك وعلم بلدك' : 'They only see your name and your flag'}</p>
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-extrabold">{ar ? 'إذا غيرك طوّل بدوره؟' : 'When others take long?'}</p>
        <div className="grid grid-cols-2 gap-1.5">
          {(ar ? ['⏳ ساعة رملية', '☕ عراحته'] : ['⏳ Hourglass', '☕ No hurry']).map((t, i) => (
            <button key={i} type="button" data-calm={i} aria-pressed={calm === Boolean(i)} onClick={() => (btManager.setCalm(Boolean(i)), setCalm(Boolean(i)))} className={`${calm === Boolean(i) ? 'arcade-btn-primary' : 'arcade-btn'} py-2 rounded-xl text-xs font-extrabold`}>{t}</button>
          ))}
        </div>
        <p className="text-[11px] font-bold arcade-muted">{calm ? (ar ? 'ما عندك مشكلة يطوّلوا. وإنت بيوقف عدّادك بس إذا هنن كمان قبلوا' : 'They may take their time. Yours stops only when they agree too') : ar ? 'إذا خلص الرمل بيلعب الكمبيوتر عنه' : 'When the sand is through, the computer plays for them'}</p>
      </div>
      {people.length > 0 && (
        <div className="space-y-1 max-h-[24vh] overflow-y-auto">
          {people.map((m) => (
            <div key={m.id} data-mate={m.k} className="flex items-center gap-1.5 text-sm font-bold">
              <span className={`flex-1 min-w-0 truncate text-start ${m.k < 0 ? 'line-through opacity-50' : ''}`} dir="auto">{m.name}</span>
              {([[1, '⭐', ar ? 'رفيقي' : 'Friend'], [-1, '🚫', ar ? 'احظره' : 'Block']] as const).map(([k, icon, text]) => (
                <button key={k} type="button" aria-label={text} title={text} aria-pressed={m.k === k} onClick={() => mark(m.id, m.k === k ? 0 : k)} className={`${m.k === k ? 'arcade-btn-primary' : 'arcade-btn opacity-70'} px-2.5 py-1 rounded-lg`}>{icon}</button>
              ))}
            </div>
          ))}
        </div>
      )}
      <button type="button" data-close onClick={close} className="arcade-btn w-full py-2.5 rounded-2xl font-extrabold">{linked ? (ar ? 'كمّل اللعبة' : 'Back to the game') : ar ? 'كمّل مع الكمبيوتر 🤖' : 'Go on with the computer 🤖'}</button>
    </Box>
  );
};

/** One player at the table: a friend, or somebody to send away */
export const Who: React.FC<{ ar: boolean; place: number; name: string; host: boolean; close: () => void }> = ({ ar, place, name, host, close }) => {
  const id = whoIs(place), act = (k: number | undefined, out: boolean) => () => {
    if (k !== undefined) know(id, name, k);
    if (out) host ? sendAway(place) : place || btManager.disconnect();
    close();
  };
  return (
    <Box ar={ar} close={close}>
      <h3 className="text-xl font-extrabold" dir="auto">👤 {name}</h3>
      {id && <button type="button" data-star onClick={act(1, false)} className="arcade-btn w-full py-2.5 rounded-xl font-extrabold">⭐ {ar ? 'ضيفه لرفقاتي' : 'Add to my friends'}</button>}
      {host && <button type="button" data-out onClick={act(undefined, true)} className="arcade-btn w-full py-2.5 rounded-xl font-extrabold">🚪 {ar ? 'طلّعه من الطاولة' : 'Send away'}</button>}
      {id && <button type="button" data-block onClick={act(-1, true)} className="arcade-btn w-full py-2.5 rounded-xl font-extrabold">🚫 {ar ? 'احظره، ما يرجع يلعب معي' : 'Block, never again'}</button>}
      <button type="button" onClick={close} className="arcade-btn-primary w-full py-2.5 rounded-xl font-extrabold">{ar ? 'كمّل اللعبة' : 'Back to the game'}</button>
    </Box>
  );
};
