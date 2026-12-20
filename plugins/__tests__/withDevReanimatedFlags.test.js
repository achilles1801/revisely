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

// fingerprint.config.js: the flags count toward Revisely Dev's Android fingerprint alone. A plugin in the config counts
// toward both platforms', and a moved iPhone fingerprint cuts a Dev iPhone off its updates until a new build is installed.
describe('the flags and the fingerprints', () => {
  const load = (variant) => {
    const saved = process.env.APP_VARIANT;
    if (variant) process.env.APP_VARIANT = variant;
    else delete process.env.APP_VARIANT;
    try {
      let config;
      jest.isolateModules(() => {
        config = require('../../fingerprint.config.js');
      });
      return config;
    } finally {
      if (saved === undefined) delete process.env.APP_VARIANT;
      else process.env.APP_VARIANT = saved;
    }
  };
  const hashedConfig = (plugins) => JSON.stringify({ name: 'Revisely Dev', plugins });

  it('Revisely Dev: the config is hashed without the plugin, its file is ignored, and Android’s own source carries the flags', () => {
    const dev = load('dev');
    const hook = dev.fileHookTransform;
    const without = hashedConfig(['expo-font', './plugins/withDevVariant', './plugins/withTestLoop']);
    expect(hook({ type: 'contents', id: 'expoConfig' }, hashedConfig(['expo-font', './plugins/withDevVariant', './plugins/withTestLoop', './plugins/withDevReanimatedFlags']), true)).toBe(without);
    expect(hook({ type: 'contents', id: 'expoConfig' }, hashedConfig(['./plugins/withDevReanimatedFlags', 'expo-font', './plugins/withDevVariant', './plugins/withTestLoop']), true)).toBe(without);
    expect(dev.ignorePaths).toContain('plugins/withDevReanimatedFlags.js');

    const android = hook({ type: 'contents', id: 'rncoreAutolinkingConfig:android' }, '{"dependencies":{}}', true);
    expect(android).toBe('{"dependencies":{}}\nreanimatedStaticFlags:[["ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS",true]]');
    // iPhone's own source, and every other one, are hashed as they are.
    expect(hook({ type: 'contents', id: 'rncoreAutolinkingConfig:ios' }, '{"dependencies":{}}', true)).toBe('{"dependencies":{}}');
    expect(hook({ type: 'contents', id: 'rncoreAutolinkingConfig' }, '{}', true)).toBe('{}');
    expect(hook({ type: 'file', filePath: 'package.json' }, Buffer.from('{}'), true).toString()).toBe('{}');
  });

  it('the store app has no such hook and ignores nothing new', () => {
    const store = load(undefined);
    expect(store.fileHookTransform).toBeUndefined();
    expect(store.ignorePaths).not.toContain('plugins/withDevReanimatedFlags.js');
  });
});
