import { useEffect, useState } from 'react';
import { btManager } from '../utils/bluetooth';

const SOLO = [0];

/** Live state of the link between two to four devices. `me` is 1 for the host and 2 for guests, `seat` counts everybody from 0. */
export function useLink() {
  const [s, set] = useState(btManager.status);
  useEffect(() => btManager.onStatus(set), []);
  return { connected: s.connected, me: (s.role === 'guest' ? 2 : 1) as 1 | 2, seat: s.connected ? s.me : 0, here: s.connected ? s.here : SOLO, names: s.names, sits: s.sits, whos: s.whos, calm: s.calm, off: s.off, abroad: Boolean(s.abroad), /** The others left, it was not me */ left: s.peerLabel === 'Disconnected', lost: s.lost };
}
