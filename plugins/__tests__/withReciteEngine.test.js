// plugins/withReciteEngine: Recite on the phone in both apps (1.0.5). ONNX Runtime's pod comes from the module's own
// podspec, after Expo's modules; the rest is autolinking's (modules/recite-engine).
const fs = require('fs');
const path = require('path');
const { enginePodfile } = require('../withReciteEngine');

const PODFILE = `prepare_react_native_project!

target 'Revisely' do
  use_expo_modules!

  config = use_native_modules!(config_command)
end
`;
const POD = "  pod 'ReviselyOnnxRuntime', :podspec => File.join(__dir__, '..', 'modules', 'recite-engine', 'ios', 'ReviselyOnnxRuntime.podspec.json')";

describe('withReciteEngine', () => {
  it('adds ONNX Runtime’s pod from the module, right after Expo’s modules, once', () => {
    const out = enginePodfile(PODFILE);
    expect(out).toContain(`  use_expo_modules!\n  # Recite on the phone: ONNX Runtime (plugins/withReciteEngine)\n${POD}\n`);
    expect(enginePodfile(out)).toBe(out);
    expect(() => enginePodfile("target 'Revisely' do\nend\n")).toThrow('no `use_expo_modules!`');
  });

  it('names a podspec that is there, pinned by SHA-256', () => {
    const spec = path.join(__dirname, '..', '..', 'modules', 'recite-engine', 'ios', 'ReviselyOnnxRuntime.podspec.json');
    expect(JSON.parse(fs.readFileSync(spec, 'utf8')).source.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is loaded for both apps, not inside Revisely Dev’s list', () => {
    const config = fs.readFileSync(path.join(__dirname, '..', '..', 'app.config.js'), 'utf8');
    const at = config.indexOf('"./plugins/withReciteEngine"');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(config.indexOf('...(DEV'));
  });
});
