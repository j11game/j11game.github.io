import { Component, type ReactNode } from 'react';
import { hurry, isReplaced } from '../utils/autoUpdate';
import { clearGameState, SOLO } from '../utils/storage';

/**
 * What breaks inside does not leave an empty page. The player goes on from the saved game, or starts a new one in case that
 * save is what breaks it, and a version without the fault opens by itself.
 */
export class Safe extends Component<{ game?: string | null; children: ReactNode }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch(e: unknown) {
    console.error(e);
    // Another tab went on to the next version and took the files of this one along
    if (isReplaced()) location.reload();
    else hurry();
  }
  render() {
    const { game, children } = this.props, lang = localStorage.getItem('retro_arcade_lang'), ar = lang ? lang === 'ar' : SOLO;
    if (!this.state.broken) return children;
    const anew = () => {
      clearGameState(game!);
      for (const k of ['pp_table', 'pp_seats']) localStorage.removeItem(k);
      location.reload();
    };
    return (
      <div data-oops dir={ar ? 'rtl' : 'ltr'} className="m-auto p-6 max-w-sm text-center space-y-3 font-bold">
        <p>{ar ? 'صار خطأ صغير 😅 لعبتك محفوظة' : 'Something went wrong 😅 Your game is saved'}</p>
        <button type="button" onClick={() => location.reload()} className="arcade-btn-primary w-full py-2.5 rounded-xl">{ar ? 'كمّل' : 'Go on'}</button>
        {game && <button type="button" data-anew onClick={anew} className="arcade-btn w-full py-2.5 rounded-xl">{ar ? 'ما زبطت؟ لعبة جديدة' : 'Still broken? New game'}</button>}
      </div>
    );
  }
}
