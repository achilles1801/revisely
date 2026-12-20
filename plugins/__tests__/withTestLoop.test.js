// plugins/withTestLoop: Revisely Dev's builds take Firebase Test Lab's game loop (the on-device bench). The store app never
// loads the plugin. Until 1.0.5 it was plugins/withDevModules, which also linked modules-dev/ into Dev's builds alone; those
// modules are the store app's now (modules/).
const fs = require('fs');
const path = require('path');
const { withTestLoopFilter } = require('../withTestLoop');

describe('withTestLoop', () => {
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
        return config.expo.plugins.filter((p) => typeof p === 'string' && p.startsWith('./plugins/with') && /withDev|withTestLoop/.test(p));
      } finally {
        if (saved === undefined) delete process.env.APP_VARIANT;
        else process.env.APP_VARIANT = saved;
      }
    };
    expect(load()).toEqual([]);
    expect(load('dev')).toEqual(['./plugins/withDevVariant', './plugins/withTestLoop', './plugins/withDevReanimatedFlags']);
  });

  it('the store app links the photo picker and the speech module, and modules-dev/ is gone', () => {
    const root = path.join(__dirname, '..', '..');
    expect(fs.existsSync(path.join(root, 'modules-dev'))).toBe(false);
    for (const m of ['expo-image-picker', 'expo-image-loader', 'expo-speech-recognition']) {
      expect(fs.existsSync(path.join(root, 'modules', m, 'expo-module.config.json'))).toBe(true);
    }
    let config;
    jest.isolateModules(() => {
      config = require('../../app.config.js').default;
    });
    const names = config.expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    expect(names).toEqual(expect.arrayContaining(['./modules/expo-speech-recognition/app.plugin.js', './modules/expo-image-picker/app.plugin.js']));
    expect(config.expo.android.blockedPermissions).toContain('android.permission.ACCESS_FINE_LOCATION');
  });
});
