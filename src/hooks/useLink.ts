import { useEffect, useState } from 'react';
import { btManager } from '../utils/bluetooth';

/** Live state of the link between two phones. The host is player 1, the guest player 2. */
export function useLink() {
  const [s, set] = useState(btManager.status);
  useEffect(() => btManager.onStatus(set), []);
  return { connected: s.connected, me: (s.role === 'guest' ? 2 : 1) as 1 | 2 };
}
