import React from 'react';
import { soundFx } from '../utils/audio';
import { Language } from '../types/arcade';

interface VirtualGamepadProps {
  lang?: Language;
  onDirection?: (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => void;
  onActionA?: () => void;
  onActionB?: () => void;
  labelA?: string;
  labelB?: string;
  alwaysShow?: boolean;
}

export const VirtualGamepad: React.FC<VirtualGamepadProps> = ({
  lang = 'en',
  onDirection,
  onActionA,
  onActionB,
  labelA = 'A',
  labelB = 'B',
  alwaysShow = false,
}) => {
  const ar = lang === 'ar';

  const triggerDir = (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT', key: string) => {
    soundFx.playBeep(450, 0.03);
    if (onDirection) {
      onDirection(dir);
    } else {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    }
  };

  const triggerA = () => {
    soundFx.playBeep(650, 0.04);
    if (onActionA) {
      onActionA();
    } else {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    }
  };

  const triggerB = () => {
    soundFx.playBeep(350, 0.04);
    if (onActionB) {
      onActionB();
    } else {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    }
  };

  return (
    <div
      className={`${alwaysShow ? 'flex' : 'flex md:hidden'} mt-2 pt-3 border-t border-dashed items-center justify-between px-3 py-1 select-none touch-none`}
      style={{ borderColor: 'var(--arcade-border)' }}
      dir="ltr"
    >
      {/* Retro D-Pad */}
      <div className="relative w-28 h-28 flex items-center justify-center">
        <button
          type="button"
          onPointerDown={() => triggerDir('UP', 'ArrowUp')}
          aria-label={ar ? 'أعلى' : 'Up'}
          className="arcade-btn absolute top-0 left-9 w-10 h-9 font-bold rounded-t flex items-center justify-center text-xs shadow touch-none"
        >
          ▲
        </button>
        <button
          type="button"
          onPointerDown={() => triggerDir('DOWN', 'ArrowDown')}
          aria-label={ar ? 'أسفل' : 'Down'}
          className="arcade-btn absolute bottom-0 left-9 w-10 h-9 font-bold rounded-b flex items-center justify-center text-xs shadow touch-none"
        >
          ▼
        </button>
        <button
          type="button"
          onPointerDown={() => triggerDir('LEFT', 'ArrowLeft')}
          aria-label={ar ? 'يسار' : 'Left'}
          className="arcade-btn absolute top-9 left-0 w-9 h-10 font-bold rounded-l flex items-center justify-center text-xs shadow touch-none"
        >
          ◄
        </button>
        <button
          type="button"
          onPointerDown={() => triggerDir('RIGHT', 'ArrowRight')}
          aria-label={ar ? 'يمين' : 'Right'}
          className="arcade-btn absolute top-9 right-0 w-9 h-10 font-bold rounded-r flex items-center justify-center text-xs shadow touch-none"
        >
          ►
        </button>
        <div
          className="w-10 h-10 rounded-full border flex items-center justify-center pointer-events-none text-[10px] arcade-muted"
          style={{ backgroundColor: 'var(--arcade-bg)', borderColor: 'var(--arcade-border)' }}
        >
          ●
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onPointerDown={triggerB}
          className="arcade-btn w-14 h-14 rounded-full font-bold text-xs shadow flex items-center justify-center touch-none px-1 text-center leading-tight"
          style={{ borderWidth: 2, borderColor: 'var(--arcade-warn)', color: 'var(--arcade-warn)' }}
        >
          {labelB}
        </button>

        <button
          type="button"
          onPointerDown={triggerA}
          className="arcade-btn-primary w-14 h-14 rounded-full font-bold text-xs shadow flex items-center justify-center touch-none px-1 text-center leading-tight"
        >
          {labelA}
        </button>
      </div>
    </div>
  );
};
