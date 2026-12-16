const fs = require('fs');
const os = require('os');
const path = require('path');
const { build, lostTapsOf, reasonOf } = require('../../../.maestro/scripts/attempts');

// run.sh's results for one platform: attempts.tsv and each attempt's folder.
function results(files, tsv) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'attempts-')), 'ios');
  for (const rel of files) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), '');
  }
  fs.writeFileSync(path.join(dir, 'attempts.tsv'), tsv.map((row) => row.join('\t')).join('\n') + '\n');
  return dir;
}

describe('attempts.json', () => {
  it('counts the taps tap-to-open found lost and tapped again, per attempt', () => {
    const dir = results(
      [
        '09-revo/run/2026-11-15_1/09-revo/takeScreenshot/lost-tap-1-revo-button.png',
        '09-revo/run/2026-11-15_1/09-revo/takeScreenshot/lost-tap-2-revo-button.png',
        '09-revo/run/2026-11-15_1/09-revo/takeScreenshot/r4-sheet.png',
        '09-revo-attach/run/2026-11-15_2/09-revo-attach/takeScreenshot/a1-sheet.png',
      ],
      [
        ['09-revo', 'America/Chicago', '0', 'passed', '700', '09-revo'],
        ['09-revo-attach', 'America/Chicago', '0', 'passed', '400', '09-revo-attach'],
      ],
    );
    expect(lostTapsOf(path.join(dir, '09-revo'))).toBe(2);
    const out = build(dir, {});
    expect(out.flows.find((f) => f.flow === '09-revo').attempts[0].lostTaps).toBe(2);
    // None: no field, as before.
    expect(out.flows.find((f) => f.flow === '09-revo-attach').attempts[0]).not.toHaveProperty('lostTaps');
  });
});

// Maestro's report of run 46259014914's first attempt said only "Unknown error". The words are from its commands.json.
describe('why an attempt failed, when Maestro’s report says only "Unknown error"', () => {
  const OPENURL =
    'kotlin.Unit java.lang.IllegalStateException: An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=60):\nSimulator device failed to open revisely://e2e/sign-in-b?on=1.\nOperation timed out\n';
  const command = (name, sequenceNumber, status, message) => ({ command: { [name]: {} }, metadata: { status, sequenceNumber, ...(message ? { error: { message } } : {}) } });
  function attempt(report, commands) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attempt-'));
    fs.writeFileSync(path.join(dir, 'report.xml'), `<testsuites><testsuite><testcase><failure>${report}</failure></testcase></testsuite></testsuites>`);
    if (commands !== undefined) {
      const at = path.join(dir, 'run/2026-11-29_121052/27-sign-in-b');
      fs.mkdirSync(at, { recursive: true });
      fs.writeFileSync(path.join(at, 'commands.json'), typeof commands === 'string' ? commands : JSON.stringify(commands));
    }
    return dir;
  }

  it('the failed command and Maestro’s words for it', () => {
    const dir = attempt('Unknown error', [command('launchAppCommand', 4, 'COMPLETED'), command('openLinkCommand', 21, 'FAILED', OPENURL)]);
    expect(reasonOf(dir)).toBe(
      'Unknown error: openLink: An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=60): Simulator device failed to open revisely://e2e/sign-in-b?on=1. Operation timed out',
    );
  });

  it('of a runFlow and the command that failed in it, the command', () => {
    const dir = attempt('Unknown error', [command('runFlowCommand', 2, 'FAILED', 'the subflow'), command('openLinkCommand', 5, 'FAILED', OPENURL), command('tapOnElement', 6, 'PENDING')]);
    expect(reasonOf(dir)).toContain('openLink: An error was encountered');
  });

  it('300 characters at most, as any reason', () => {
    expect(reasonOf(attempt('Unknown error', [command('openLinkCommand', 1, 'FAILED', 'x'.repeat(900))]))).toHaveLength(300);
  });

  it.each([
    ['no commands.json', undefined],
    ['one that can’t be read', '{not json'],
    ['one with no failed command', [command('launchAppCommand', 4, 'COMPLETED')]],
  ])('%s: "Unknown error", as before', (_, commands) => {
    expect(reasonOf(attempt('Unknown error', commands))).toBe('Unknown error');
  });

  it('any other failure keeps the report’s own words', () => {
    const dir = attempt('Element not found: Id matching regex: email-submit', [command('tapOnElement', 64, 'FAILED', 'something else')]);
    expect(reasonOf(dir)).toBe('Element not found: Id matching regex: email-submit');
  });
});
