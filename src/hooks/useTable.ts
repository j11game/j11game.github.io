import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { btManager } from '../utils/bluetooth';
import { resumes } from '../utils/near';
import { useLink } from './useLink';

/** Games in progress between the two phones, so leaving to the lobby and coming back loses nothing. */
const TABLE = 'pp_table', kept: Record<string, unknown> = resumes ? JSON.parse(localStorage.getItem(TABLE) || '{}') : {};

/**
 * One table for all linked devices. The host's phone holds the game and shows it to the other one;
 * the guest only says what they want to do. `act` runs on the host for both of them.
 */
export function useTable<S extends object>(
  id: string,
  state: S,
  setState: Dispatch<SetStateAction<S>>,
  open: () => S,
  home: () => S,
  act: (type: string, payload: any, seat: number) => void
) {
  const { connected, me, seat, here, names, sits, calm, off, abroad, left } = useLink(), host = !connected || me === 1;
  const doing = useRef(act), was = useRef(false), old = useRef<S | null>(null);
  doing.current = act;
  useEffect(() => {
    if (connected && host) {
      old.current = state;
      setState((kept[id] as S) || open());
    } else if (connected) btManager.send({ game: id, type: 'JOIN' });
    else if (was.current) {
      delete kept[id];
      setState(home());
    }
    was.current = connected;
  }, [connected, host]);
  useEffect(() => {
    if (!connected || !host || old.current === state) return;
    kept[id] = state;
    // The host may come back after a reload, see near.ts
    localStorage.setItem(TABLE, JSON.stringify({ [id]: state }));
    btManager.send({ game: id, type: 'STATE', payload: state });
  }, [state, connected, host]);
  useEffect(
    () =>
      btManager.listen(id, ({ type, payload, seat: from }) => {
        if (type === 'STATE') !host && setState(payload as S);
        else if (host && type === 'JOIN') setState((s) => ({ ...s }));
        else if (host) doing.current(type, payload, from || 1);
      }),
    [host]
  );
  const ask = (type: string, payload?: unknown) => (host ? doing.current(type, payload, 0) : void btManager.send({ game: id, type, payload }));
  return { linked: connected, host, seat: connected ? seat : 0, here, names, sits, calm, off, abroad, left, ask };
}

/** Where the persons sit at a table for four: the first two `apart` places from each other, then the free places. */
export const chair = (person: number, apart: number) => (person === 1 ? apart : person === 2 ? 3 - apart : person);
