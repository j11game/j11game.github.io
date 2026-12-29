import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Palette, X } from 'lucide-react';
import { soundFx } from '../utils/audio';
import { CardFace } from './CardRenderer';
import { BACKS, chooseDeck, DECKS, useCards } from './decks';

/** One button in every card game: other drawings and other backs, seen before they are chosen. */
export const DeckPicker: React.FC<{ ar: boolean }> = ({ ar }) => {
  const [open, setOpen] = useState(false), { deck, back } = useCards();
  const choose = (next: Parameters<typeof chooseDeck>[0]) => {
    soundFx.playCardFlip();
    chooseDeck(next);
  };
  const ring = (on: boolean) => `rounded-xl p-2 cursor-pointer transition ${on ? 'ring-2 ring-[var(--arcade-primary)] bg-[var(--arcade-surface-alt)]' : 'opacity-80 hover:opacity-100'}`;
  return (
    <>
      <button type="button" data-decks onClick={() => setOpen(true)} className="arcade-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold" aria-label={ar ? 'شكل الورق' : 'Card style'}>
        <Palette className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{ar ? 'شكل الورق' : 'Cards'}</span>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setOpen(false)} dir={ar ? 'rtl' : 'ltr'}>
          <div className="arcade-mother-board rounded-3xl p-4 max-w-lg w-full space-y-3 max-h-full overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{ar ? 'اختار شكل الورق' : 'Choose your cards'}</h3>
              <button type="button" onClick={() => setOpen(false)} className="arcade-btn w-9 h-9 rounded-xl flex items-center justify-center" aria-label={ar ? 'إغلاق' : 'Close'}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DECKS.map((d) => (
                <button key={d.id} type="button" data-pick={d.id} onClick={() => choose({ deck: d.id })} className={ring(deck === d.id)}>
                  <div className="flex justify-center" dir="ltr" data-deck={d.id}>
                    {([['S', 1], ['H', 12], ['D', 7]] as const).map(([suit, value], i) => (
                      <div key={suit} className="card-front w-14 sm:w-16 aspect-[100/136] rounded-md" style={{ transform: `rotate(${i * 9 - 9}deg) translateY(${i === 1 ? -3 : 2}px)`, marginInline: -5 }}>
                        <CardFace suit={suit} value={value} deck={d.id} />
                      </div>
                    ))}
                  </div>
                  <div className="text-xs font-extrabold mt-2">{ar ? d.ar : d.en}</div>
                </button>
              ))}
            </div>
            <div className="flex justify-between gap-1">
              {Array.from({ length: BACKS }, (_, i) => (
                <button key={i} type="button" onClick={() => choose({ back: i })} data-back={i} className={ring(back === i)} aria-label={`${ar ? 'ظهر' : 'Back'} ${i + 1}`}>
                  <div className="card-back-pattern w-11 sm:w-14 aspect-[100/136] rounded-md" />
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
