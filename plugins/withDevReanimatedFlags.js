// Revisely Dev only (app.config.js loads this plugin only with APP_VARIANT=dev; handbook/dev-stack.md, "Native code in
// Revisely Dev only").
//
// Reanimated's static flags are compiled into its native code. Its Android build reads them from the root package.json
// ("reanimated.staticFeatureFlags"), which the store app shares, so a flag set there would move the store app's
// fingerprints. This sets them for Revisely Dev's Android build alone: the root build.gradle hands Reanimated's CMake
// build the flags once more, after Reanimated's own, and the last one given wins.
//
// The flag on trial (Dec 2026, the Android lag): ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS. Without it every animation frame
// on Android, even of opacity or a transform, goes through a commit of the whole shadow tree on the UI thread; with it
// those props are set on the views directly.
const fs = require('fs');
const path = require('path');
const { withProjectBuildGradle } = require('expo/config-plugins');

const DEV_FLAGS = { ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS: true };
const MARK = '// Revisely Dev: Reanimated static flags (plugins/withDevReanimatedFlags.js)';
const PROJECT = 'react-native-reanimated';

/** Reanimated's own flags file: every flag it knows, with its default. */
function defaultFlags(projectRoot) {
  const file = path.join(projectRoot, 'node_modules', PROJECT, 'src', 'featureFlags', 'staticFlags.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** The flags as Reanimated's build passes them to CMake: "[NAME:true][OTHER:false]". A flag it doesn't know is an error. */
function flagsArgument(defaults, overrides) {
  for (const name of Object.keys(overrides)) {
    if (!(name in defaults)) throw new Error(`withDevReanimatedFlags: this Reanimated has no static flag ${name}.`);
  }
  return Object.entries({ ...defaults, ...overrides })
    .map(([name, value]) => `[${name}:${String(value)}]`)
    .join('');
}

/** The root build.gradle with the flags handed to Reanimated's CMake build (once). The build stops if Reanimated isn't there. */
function withFlagsGradle(contents, argument) {
  if (contents.includes(MARK)) return contents;
  return `${contents.trimEnd()}

${MARK}
def reviselyReanimatedFlagsSet = false
subprojects { sub ->
    if (sub.name == '${PROJECT}') {
        reviselyReanimatedFlagsSet = true
        sub.afterEvaluate {
            sub.android.defaultConfig.externalNativeBuild.cmake.arguments "-DREANIMATED_FEATURE_FLAGS=${argument}"
        }
    }
}
gradle.projectsEvaluated {
    if (!reviselyReanimatedFlagsSet) {
        throw new GradleException("withDevReanimatedFlags: no project ${PROJECT} to set the flags on.")
    }
}
`;
}

function assertDev(bundleId) {
  if (!bundleId || !bundleId.endsWith('.dev')) {
    throw new Error(`withDevReanimatedFlags is for Revisely Dev only (package ${bundleId}).`);
  }
}

function withDevReanimatedFlags(config) {
  return withProjectBuildGradle(config, (cfg) => {
    assertDev(cfg.android && cfg.android.package);
    if (cfg.modResults.language !== 'groovy') throw new Error('withDevReanimatedFlags: the root build.gradle is not Groovy.');
    const argument = flagsArgument(defaultFlags(cfg.modRequest.projectRoot), DEV_FLAGS);
    cfg.modResults.contents = withFlagsGradle(cfg.modResults.contents, argument);
    return cfg;
  });
}

module.exports = withDevReanimatedFlags;
module.exports.DEV_FLAGS = DEV_FLAGS;
module.exports.flagsArgument = flagsArgument;
module.exports.withFlagsGradle = withFlagsGradle;
module.exports.defaultFlags = defaultFlags;
