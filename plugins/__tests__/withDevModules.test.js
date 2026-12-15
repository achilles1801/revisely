// plugins/withDevModules: Revisely Dev's builds link modules-dev/ (native code not yet in the store app) through
// autolinking's search path. The store app never loads the plugin. Recite on the phone left it for the store app in 1.0.5
// (plugins/withReciteEngine).
const { devPodfile, devSettingsGradle, withTestLoopFilter } = require('../withDevModules');
const { enginePodfile } = require('../withReciteEngine');

// The lines that matter in Expo SDK 54's bare template (expo-template-bare-minimum 54.0.54).
const PODFILE = `prepare_react_native_project!

target 'Revisely Dev' do
  use_expo_modules!

  if ENV['EXPO_USE_COMMUNITY_AUTOLINKING'] == '1'
    config_command = ['node', '-e', "process.argv=['', '', 'config'];require('@react-native-community/cli').run()"];
  end
end
`;

const SETTINGS = `extensions.configure(com.facebook.react.ReactSettingsExtension) { ex ->
  if (System.getenv('EXPO_USE_COMMUNITY_AUTOLINKING') == '1') {
    ex.autolinkLibrariesFromCommand()
  } else {
    ex.autolinkLibrariesFromCommand(expoAutolinking.rnConfigCommand)
  }
}
expoAutolinking.useExpoModules()

rootProject.name = 'Revisely Dev'
`;

describe('withDevModules', () => {
  it('puts modules-dev on the Podfile’s autolinking path, and no longer adds ONNX Runtime’s pod', () => {
    const out = devPodfile(PODFILE);
    expect(out).toContain("  use_expo_modules!(searchPaths: [File.join(__dir__, '..', 'modules-dev')])");
    expect(out).not.toContain('ReviselyOnnxRuntime');
    expect(out.match(/use_expo_modules!/g)).toHaveLength(1);
    expect(devPodfile(out)).toBe(out);
  });

  it('and plugins/withReciteEngine’s pod line lands after it, whichever plugin runs first', () => {
    const pod = "  pod 'ReviselyOnnxRuntime', :podspec => File.join(__dir__, '..', 'modules', 'recite-engine', 'ios', 'ReviselyOnnxRuntime.podspec.json')";
    for (const out of [enginePodfile(devPodfile(PODFILE)), devPodfile(enginePodfile(PODFILE))]) {
      expect(out).toContain("  use_expo_modules!(searchPaths: [File.join(__dir__, '..', 'modules-dev')])");
      expect(out.match(/pod 'ReviselyOnnxRuntime'/g)).toHaveLength(1);
      expect(out.indexOf(pod)).toBeGreaterThan(out.indexOf('use_expo_modules!'));
    }
  });

  it('sets the search path in settings.gradle before Expo’s modules are linked', () => {
    const out = devSettingsGradle(SETTINGS);
    const set = out.indexOf("expoAutolinking.searchPaths = [new File(rootDir, '../modules-dev').absolutePath]");
    expect(set).toBeGreaterThan(-1);
    expect(set).toBeLessThan(out.indexOf('expoAutolinking.useExpoModules()'));
    expect(out.match(/expoAutolinking\.useExpoModules\(\)/g)).toHaveLength(1);
    expect(devSettingsGradle(out)).toBe(out);
  });

  it('adds Test Lab’s game-loop intent filter to the main activity, once, beside the launcher’s', () => {
    const manifest = () => ({
      manifest: {
        application: [
          {
            $: { 'android:name': '.MainApplication' },
            activity: [
              {
                $: { 'android:name': '.MainActivity' },
                'intent-filter': [
                  { action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] },
                ],
              },
            ],
          },
        ],
      },
    });
    const out = withTestLoopFilter(manifest());
    const filters = out.manifest.application[0].activity[0]['intent-filter'];
    expect(filters).toHaveLength(2);
    expect(filters[1]).toEqual({
      action: [{ $: { 'android:name': 'com.google.intent.action.TEST_LOOP' } }],
      category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      data: [{ $: { 'android:mimeType': 'application/javascript' } }],
    });
    expect(withTestLoopFilter(out).manifest.application[0].activity[0]['intent-filter']).toHaveLength(2);
  });

  it('fails the build when the templates change shape, never links half', () => {
    expect(() => devPodfile('target "x" do\nend\n')).toThrow(/use_expo_modules!/);
    expect(() => devSettingsGradle('rootProject.name = "x"\n')).toThrow(/useExpoModules/);
  });

  it('is loaded for Revisely Dev only', () => {
    const load = (variant) => {
      const saved = process.env.APP_VARIANT;
      if (variant) process.env.APP_VARIANT = variant;
      else delete process.env.APP_VARIANT;
      try {
        let config;
        jest.isolateModules(() => {
          config = require('../../app.config.js').default;
        });
        return config.expo.plugins.filter((p) => typeof p === 'string' && p.startsWith('./plugins/withDev'));
      } finally {
        if (saved === undefined) delete process.env.APP_VARIANT;
        else process.env.APP_VARIANT = saved;
      }
    };
    expect(load()).toEqual([]);
    expect(load('dev')).toEqual(['./plugins/withDevVariant', './plugins/withDevModules']);
  });
});
