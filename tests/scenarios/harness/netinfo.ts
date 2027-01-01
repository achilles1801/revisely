// @react-native-community/netinfo for scenarios: the phone's connection, set by
// the scenario (Phone.goOffline / goOnline). The state lives on globalThis so it
// survives jest.resetModules (a cold start of the app keeps the phone's network).

type Listener = (s: { isConnected: boolean; isInternetReachable: boolean | null; type: string }) => void;

interface Net {
  online: boolean;
  /** How many of NetInfo's next internet checks fail, the phone connected all along (failInternetChecks). */
  failing?: number;
  listeners: Set<Listener>;
}

const g = globalThis as unknown as { __scenarioNet?: Net };
export const net: Net = (g.__scenarioNet ??= { online: true, listeners: new Set() });

function state(reachable: boolean | null = net.online && !net.failing) {
  return {
    isConnected: net.online,
    isInternetReachable: reachable,
    type: net.online ? 'wifi' : 'none',
    details: null,
  };
}

export function setOnline(online: boolean): void {
  net.online = online;
  net.failing = 0;
  for (const l of [...net.listeners]) l(state());
}

/** One of NetInfo's internet checks, and what it says. */
function check(): void {
  const ok = net.online && !net.failing;
  if (net.failing) net.failing -= 1;
  for (const l of [...net.listeners]) l(state(ok));
}

/**
 * NetInfo's next `times` internet checks fail (its own request, on iOS) while the phone stays connected and the servers
 * answer. The first fails now; the rest as the app asks (`refresh`). Infinity: Wi-Fi without internet; 0: it passes again.
 */
export function failInternetChecks(times: number): void {
  net.failing = times;
  check();
}

const NetInfo = {
  fetch: async () => state(),
  // As on iOS: "not known" while the new check is on its way, then its answer.
  refresh: async () => {
    for (const l of [...net.listeners]) l(state(net.online ? null : false));
    await new Promise((r) => setTimeout(r, 50));
    check();
    return state();
  },
  addEventListener(listener: Listener) {
    net.listeners.add(listener);
    // NetInfo calls a new listener with the current state.
    Promise.resolve().then(() => net.listeners.has(listener) && listener(state()));
    return () => {
      net.listeners.delete(listener);
    };
  },
  useNetInfo: () => state(),
  configure: () => undefined,
};

export default NetInfo;
module.exports = { __esModule: true, default: NetInfo, ...NetInfo, setOnline, failInternetChecks, net };
