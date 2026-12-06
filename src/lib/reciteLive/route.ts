// Each take to where it runs (lib/reciteLive/where): the phone's engine, or the checker's server.

import type { ClipDeps, ClipSender } from './clipSender';
import type { LiveConnect } from './feed';
import { EngineBridge, localFeed } from './localFeed';
import type { PhoneTakeEnd } from './phoneTake';
import { chooseWhere, EngineInfo, wantedWhere, WhereAnswer, WhereSettings, type WhereInput } from './where';

/** The server's take line says why the take came to it (`ranWhy`; a checker that doesn't read it ignores it). */
const toServer = (server: LiveConnect, answer: WhereAnswer): LiveConnect => (start, handlers) =>
  Object.assign(server({ ...start, ranWhy: answer.why }, handlers), { ranWhere: () => answer });

export interface RouteDeps {
  server: LiveConnect;
  engine: () => EngineBridge | null;
  info: () => EngineInfo | null;
  fastEnough: () => boolean | null;
  demoted?: () => boolean;
  settings: () => WhereSettings;
  /** Open the engine in the background, for the takes after this one. */
  warm: () => void;
  /**
   * The engine once it has opened, for a take that wants the phone while none is open yet (after a cold start): its
   * rc_info, or null when there is nothing to open or it didn't open in time. Absent: such a take goes to the server.
   */
  opened?: () => Promise<EngineInfo | null>;
  /** Why no engine is open (a NotOpen), for the take's summary line. */
  notOpen?: () => string;
  onHostFrame?: (frame: Record<string, unknown>) => void;
  /** Where a take went and why; again, as `refused`, when the engine turns it down at its start. */
  onRouted?: (answer: WhereAnswer) => void;
  /** The teacher's second opinion, for an engine that asks for it (`can.clips`). */
  clips?: (hooks: Pick<ClipDeps, 'cut' | 'verdict'>) => ClipSender;
  /** This phone can send clips at the take's start: signed in and online (the engine's `clips` key promises that). */
  canClip?: () => boolean;
  /** A take that ran on the phone has ended. */
  onPhoneEnd?: (end: PhoneTakeEnd) => void;
  /** Any take, wherever it runs, has opened or closed (nothing is measured beside one). */
  onTakeOpen?: () => void;
  onTakeClose?: () => void;
}

/** rc_info said no to this take once it opened: the start frame the engine never gets. */
const NOT_OPENED = -100;

/**
 * The engine for a take that waits for it to open (a cold start: nothing has opened it yet). Its start waits, while the
 * take's audio and controls are held (localFeed), then starts the take only if the opened engine can run it. Otherwise
 * it refuses, and the take goes to the server whole, with the answer that says why (`late`).
 */
function waitingBridge(engine: EngineBridge, ready: Promise<WhereAnswer & { info: EngineInfo | null }>, late: (a: WhereAnswer) => void): EngineBridge {
  return {
    ...engine,
    start: async (frame) => {
      const a = await ready;
      if (a.on !== 'phone') {
        late({ on: a.on, why: a.why, ...(a.detail ? { detail: a.detail } : {}) });
        return { code: NOT_OPENED, error: a.why };
      }
      // Clips were asked for before it was known whether this engine takes them.
      if (a.info?.can?.clips) return engine.start(frame);
      const asked = JSON.parse(frame) as Record<string, unknown>;
      delete asked.clips;
      return engine.start(JSON.stringify(asked));
    },
  };
}

export function routedFeed(deps: RouteDeps): LiveConnect {
  const routed: LiveConnect = (start, handlers) => {
    const s = deps.settings();
    if (wantedWhere(s) !== 'server') deps.warm();
    const input = (info: EngineInfo | null): WhereInput => ({ ...s, engine: info, fastEnough: deps.fastEnough(), demoted: deps.demoted?.(), start });
    const answer = chooseWhere(input(deps.info()));
    // No engine open yet: the take waits for it to open, when this build has one to open.
    const waits = answer.why === 'no-pack' && !!deps.opened;
    const bridge = answer.on === 'phone' || waits ? deps.engine() : null;
    if (!bridge) {
      const served: WhereAnswer =
        answer.on === 'phone' || answer.why === 'no-pack' ? { on: 'server', why: 'no-pack', detail: deps.notOpen?.() } : answer;
      deps.onRouted?.(served);
      return toServer(deps.server, served)(start, handlers);
    }
    const asked: WhereAnswer = waits ? { on: 'phone', why: s.pin ? 'pin' : 'config' } : answer;
    deps.onRouted?.(asked);
    const refused = (detail: string): WhereAnswer => ({ on: 'server', why: 'refused', detail });
    let why = '';
    let lateAnswer: WhereAnswer | null = null;
    const engine = waits
      ? waitingBridge(
          bridge,
          deps.opened!().then(
            (info) => ({ ...(info ? chooseWhere(input(info)) : { on: 'server' as const, why: 'no-pack' as const, detail: deps.notOpen?.() }), info }),
            () => ({ on: 'server' as const, why: 'no-pack' as const, detail: deps.notOpen?.(), info: null }),
          ),
          (a) => {
            lateAnswer = a;
          },
        )
      : bridge;
    // Recite only follows: it has no marks for the teacher to hear. A take that waits asks for clips before it knows
    // whether the engine takes them (waitingBridge drops them from its start when it doesn't).
    const clipsOk = (waits || deps.info()?.can?.clips) && !start.follow && deps.canClip?.() === true;
    return localFeed({
      engine,
      asked,
      fallback: (s2, h) => toServer(deps.server, lateAnswer ?? refused(why))(s2, h),
      onHostFrame: deps.onHostFrame,
      onPhoneEnd: deps.onPhoneEnd,
      clips: clipsOk ? deps.clips : undefined,
      onFallback: (detail) => {
        why = detail;
        deps.onRouted?.(lateAnswer ?? refused(detail));
      },
    })(start, handlers);
  };
  return (start, handlers) => {
    let open = true;
    const closed = () => {
      if (open) deps.onTakeClose?.();
      open = false;
    };
    deps.onTakeOpen?.();
    const conn = routed(start, {
      ...handlers,
      onClose: () => {
        closed();
        handlers.onClose();
      },
    });
    const close = conn.close;
    return Object.assign(conn, {
      close: () => {
        closed();
        close.call(conn);
      },
    });
  };
}
