// Revisely Dev only (app.config.js loads this plugin only with APP_VARIANT=dev; handbook/dev-stack.md).
//
// Firebase Test Lab's game-loop intent filter on the main activity, so Test Lab's phones can run the on-device bench
// without signing in (src/lib/onDevice/testLoop). Nothing sends that intent outside Test Lab.
// Until 1.0.5 this was plugins/withDevModules, which also linked modules-dev/ (Revo's mic, the account picture) into Dev's
// builds alone; those modules moved to modules/ for the store app in 1.0.5's native batch.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const TEST_LOOP = 'com.google.intent.action.TEST_LOOP';

/** The manifest with Test Lab's game-loop intent filter on the main activity (its own filter, as Test Lab asks). */
function withTestLoopFilter(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const filters = activity['intent-filter'] ?? [];
  const has = filters.some((f) => (f.action ?? []).some((a) => a.$['android:name'] === TEST_LOOP));
  if (!has) {
    activity['intent-filter'] = [
      ...filters,
      {
        action: [{ $: { 'android:name': TEST_LOOP } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': 'application/javascript' } }],
      },
    ];
  }
  return manifest;
}

function assertDev(bundleId) {
  if (!bundleId || !bundleId.endsWith('.dev')) {
    throw new Error(`withTestLoop is for Revisely Dev only (package ${bundleId}).`);
  }
}

function withTestLoop(config) {
  return withAndroidManifest(config, (cfg) => {
    assertDev(cfg.android && cfg.android.package);
    cfg.modResults = withTestLoopFilter(cfg.modResults);
    return cfg;
  });
}

module.exports = withTestLoop;
module.exports.withTestLoopFilter = withTestLoopFilter;
