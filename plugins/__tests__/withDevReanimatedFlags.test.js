// plugins/withDevReanimatedFlags: Revisely Dev's Android build alone gets Reanimated's static flags on trial. The store app
// never loads the plugin, and the root package.json (which both apps share) says nothing about them.
const path = require('path');
const { DEV_FLAGS, defaultFlags, flagsArgument, withFlagsGradle } = require('../withDevReanimatedFlags');

const ROOT = path.join(__dirname, '..', '..');

describe('withDevReanimatedFlags', () => {
  it('hands Reanimated every flag it knows, the ones on trial turned on', () => {
    const defaults = defaultFlags(ROOT);
    // The flag is still off unless asked for: once Reanimated turns it on itself, this plugin has nothing left to do.
    expect(defaults.ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS).toBe(false);
    const argument = flagsArgument(defaults, DEV_FLAGS);
    expect(argument).toContain('[ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS:true]');
    for (const [name, value] of Object.entries(defaults)) {
      if (!(name in DEV_FLAGS)) expect(argument).toContain(`[${name}:${String(value)}]`);
    }
    expect(argument).toMatch(/^(\[[A-Z_]+:(true|false)\])+$/);
  });

  it('refuses a flag this Reanimated does not have', () => {
    expect(() => flagsArgument({ A: false }, { B: true })).toThrow(/no static flag B/);
  });

  it('adds the flags to the root build.gradle once, after Reanimated’s own, and stops a build with no Reanimated', () => {
    const gradle = 'buildscript {\n}\napply plugin: "com.facebook.react.rootproject"\n';
    const out = withFlagsGradle(gradle, '[A:true]');
    expect(out.startsWith(gradle.trimEnd())).toBe(true);
    expect(out).toContain("sub.name == 'react-native-reanimated'");
    expect(out).toContain('sub.afterEvaluate');
    expect(out).toContain('cmake.arguments "-DREANIMATED_FEATURE_FLAGS=[A:true]"');
    expect(out).toContain('throw new GradleException');
    expect(withFlagsGradle(out, '[A:true]')).toBe(out);
  });

  it('is loaded for Revisely Dev only, and package.json sets no flags for the store app', () => {
    const load = (variant) => {
      const saved = process.env.APP_VARIANT;
      if (variant) process.env.APP_VARIANT = variant;
      else delete process.env.APP_VARIANT;
      try {
        let config;
        jest.isolateModules(() => {
          config = require('../../app.config.js').default;
        });
        return config.expo.plugins;
      } finally {
        if (saved === undefined) delete process.env.APP_VARIANT;
        else process.env.APP_VARIANT = saved;
      }
    };
    expect(load('dev')).toContain('./plugins/withDevReanimatedFlags');
    expect(load(undefined)).not.toContain('./plugins/withDevReanimatedFlags');
    expect(require('../../package.json').reanimated).toBeUndefined();
  });
});
