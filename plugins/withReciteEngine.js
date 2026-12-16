// Recite on the phone (modules/recite-engine), in both apps since 1.0.5 (Majd, Dec 15 2026: "on device recite for 1.0.5
// is the way"). Autolinking links the module itself; its ONNX Runtime comes from the module's own podspec
// (ios/ReviselyOnnxRuntime.podspec.json: Microsoft's NuGet package, pinned by SHA-256), which CocoaPods can only take from
// the Podfile. Android takes ONNX Runtime from Maven Central in the module's build.gradle, and Recite's pack stays out of
// Android's backups through plugins/withAndroidBackupRules. Before 1.0.5 this line was Revisely Dev's alone
// (plugins/withDevModules).
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARK = 'Recite on the phone: ONNX Runtime (plugins/withReciteEngine)';

/** The Podfile with ONNX Runtime's pod after Expo's modules. Throws if it can't place it. */
function enginePodfile(text) {
  if (text.includes(MARK)) return text;
  // Expo's own line: since 1.0.5 no other plugin changes it (plugins/withDevModules, which added Dev's search path, is gone).
  const line = /^(\s*)use_expo_modules!.*$/m;
  const m = text.match(line);
  if (!m) throw new Error('withReciteEngine: no `use_expo_modules!` line in the Podfile. Update plugins/withReciteEngine.js.');
  const indent = m[1];
  const spec = "File.join(__dir__, '..', 'modules', 'recite-engine', 'ios', 'ReviselyOnnxRuntime.podspec.json')";
  return text.replace(line, (found) => [found, `${indent}# ${MARK}`, `${indent}pod 'ReviselyOnnxRuntime', :podspec => ${spec}`].join('\n'));
}

function withReciteEngine(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      fs.writeFileSync(file, enginePodfile(fs.readFileSync(file, 'utf8')));
      return cfg;
    },
  ]);
}

module.exports = withReciteEngine;
module.exports.enginePodfile = enginePodfile;
