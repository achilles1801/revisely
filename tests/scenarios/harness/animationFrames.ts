// An animation on the JavaScript driver runs on frame time, as on a phone. React Native's TimingAnimation reads Date.now()
// for each frame, and the scenario clock (harness/clock) stands Date still, so such an animation never ended: a sheet with
// a text field, which slides on that driver (SHEET-2), never finished closing. Each frame's one reading is the time since
// the animation's first frame, on the real clock; everything else, its end callback included, still reads the scenario
// clock.
//
// Applied to each copy of React Native: afterEnv's (screens rendered on their own) and each cold start's (OpenApp.boot
// loads every module afresh with jest.resetModules).

const PATCHED = Symbol.for('revisely.scenarios.animationFrames');

type Timing = { prototype: { onUpdate: (this: { _startTime: number }) => void; [PATCHED]?: true } };

export function runAnimationsOnFrameTime(load: (path: string) => unknown): void {
  const TimingAnimation = (load('react-native/Libraries/Animated/animations/TimingAnimation') as { default: Timing }).default;
  const proto = TimingAnimation.prototype;
  if (proto[PATCHED]) return;
  proto[PATCHED] = true;
  // Its first frame after it (re)starts, on the real clock.
  const firstFrame = new WeakMap<object, { startTime: number; real: number }>();
  const onUpdate = proto.onUpdate;
  proto.onUpdate = function (this: { _startTime: number }) {
    let first = firstFrame.get(this);
    if (!first || first.startTime !== this._startTime) {
      first = { startTime: this._startTime, real: performance.now() };
      firstFrame.set(this, first);
    }
    const scenarioNow = Date.now;
    const frame = this._startTime + (performance.now() - first.real);
    Date.now = () => {
      Date.now = scenarioNow;
      return frame;
    };
    try {
      return onUpdate.call(this);
    } finally {
      Date.now = scenarioNow;
    }
  };
}
