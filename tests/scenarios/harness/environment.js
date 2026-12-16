// The test environment of the scenarios: React Native's, plus a way to set the
// phone's time zone. Jest gives each test file its own copy of process.env, so
// TZ set there never reaches Node; this sets the real one, which Node applies at
// once to Date and Intl.
const path = require('path');
const preset = require('jest-expo/jest-preset');
const Base = require(preset.testEnvironment);
const BaseEnvironment = Base.default ?? Base;

class ScenarioEnvironment extends BaseEnvironment {
  constructor(config, context) {
    super(config, context);
    const original = process.env.TZ;
    this.global.__setTimeZone = (zone) => {
      if (zone === undefined) {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
      } else {
        process.env.TZ = zone;
      }
    };
    this.liveTimers = trackTimers(this.global);
  }

  async teardown() {
    // A timer a file leaves pending dies with it. Before Dec 10 2026 one fired in the next file's time, in a torn-down
    // module registry: the Recite speed check's 20 s wait (src/lib/onDevice/speedCheck.ts, IDLE_MS) after a take threw
    // "You are trying to `import` a file after the Jest environment has been torn down" 18 times in one CI shard.
    for (const [handle, clear] of this.liveTimers) clear(handle);
    this.liveTimers.clear();
    await super.teardown();
  }
}

/** Wraps a test file's setTimeout and setInterval to keep its pending ones (handle → how to clear it). */
function trackTimers(global) {
  const live = new Map();
  const { setTimeout: later, clearTimeout: cancel, setInterval: every, clearInterval: stop } = global;
  global.setTimeout = function setTimeout(fn, ms, ...args) {
    const handle = later(
      (...a) => {
        live.delete(handle);
        return typeof fn === 'function' ? fn(...a) : undefined;
      },
      ms,
      ...args,
    );
    live.set(handle, cancel);
    return handle;
  };
  global.clearTimeout = function clearTimeout(handle) {
    live.delete(handle);
    return cancel(handle);
  };
  global.setInterval = function setInterval(fn, ms, ...args) {
    const handle = every(fn, ms, ...args);
    live.set(handle, stop);
    return handle;
  };
  global.clearInterval = function clearInterval(handle) {
    live.delete(handle);
    return stop(handle);
  };
  return live;
}

module.exports = ScenarioEnvironment;
