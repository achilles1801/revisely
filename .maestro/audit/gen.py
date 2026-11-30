#!/usr/bin/env python3
"""Generates the redesign audit's capture flows (branch audit/redesign only, never merged): the steps the app walks
through (src/lib/e2e/auditSteps.ts) and the Maestro flows that tap through them and take the screenshots."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

def go(name, tab, screen=None, params=None, acts=()):
    return {'name': name, 'tab': tab, 'screen': screen, 'params': params, 'acts': list(acts)}
S = lambda tap, name, *more: {'sheet': tap, 'name': name, 'more': list(more)}   # tap, shot, more…, close
SC = lambda n: {'scroll': n}                                                   # n swipes, a shot after each
W = lambda tap, name, seen: {'tap': tap, 'name': name, 'seen': seen}          # tap, until `seen` shows, then shot
T = lambda tap, name=None: {'tap': tap, 'name': name}                          # tap then shot (no close)
TX = lambda text, name=None: {'taptext': text, 'name': name}
LP = lambda id_, name: {'longpress': id_, 'name': name}
TYPE = lambda id_, text, name: {'type': id_, 'text': text, 'name': name}
SET = lambda page: dict(tab='Home', screen='Settings', params={'page': page})
DAY = '2026-11-03'

HOME = [
  go('home', 'Home', acts=[S('today-change', 'jump-juz', T('pill-surah', 'jump-surah'), T('pill-page', 'jump-page'))]),
  go('home2', 'Home', acts=[S('next-prayer-line', 'prayer-times', T('pill-qibla', 'prayer-qibla'))]),
  go('home3', 'Home', acts=[S('help-button-home', 'help-home')]),
  go('settings', 'Home', 'Settings', {}, [SC(1)]),
  go('account', **SET('account'), acts=[S('account-milestones', 'account-badges'), S('account-picture-button', 'account-picture-menu')]),
  go('account-details', **SET('accountDetails'), acts=[S('settings-name', 'account-name-sheet')]),
  go('set-revision', **SET('revision')),
  go('set-reminders', **SET('reminders')),
  go('set-prayer', **SET('prayer')),
  go('prayer-calc', 'Home', 'PrayerCalculation', None, [SC(1), ]),
  go('prayer-calc-menu', 'Home', 'PrayerCalculation', None, [S('prayer-method', 'prayer-method-menu')]),
  go('prayer-notif', 'Home', 'PrayerNotifications', None, [S('prayer-alert-fajr', 'prayer-alert-sheet')]),
  go('athan-voice', 'Home', 'AthanVoice', {}, []),
  go('set-mushaf', **SET('mushaf'), acts=[SC(1)]),
  go('set-mushaf-2', **SET('mushaf'), acts=[S('mushaf-edition-row', 'mushaf-picker'), S('settings-check-level', 'check-level-sheet')]),
  go('set-revo', **SET('revo')),
  go('set-storage', **SET('storage'), acts=[S('mushaf-offline-row', 'mushaf-offline-menu')]),
  go('set-appearance', **SET('appearance'), acts=[S('settings-language', 'language-sheet'), S('settings-home-background', 'home-background-sheet')]),
  go('set-help', **SET('help'), acts=[TX('Send feedback', 'feedback-sheet')]),
  go('set-help-2', **SET('help'), acts=[TX('Report a problem', 'report-sheet')]),
  go('set-about', **SET('about'), acts=[S('settings-recite-check-notice', 'recite-notice-sheet')]),
  go('set-testing', **SET('testing'), acts=[SC(1)]),
  go('set-testing-2', **SET('testing'), acts=[S('settings-scheduled-reminders', 'scheduled-reminders'), S('settings-reset-data', 'reset-sheet')]),
  go('memorized', 'Home', 'Memorization', {}, [T('memorized-juz-1', 'memorized-juz1')]),
  go('memorized-2', 'Home', 'Memorization', {}, [T('memorized-mode-surah', 'memorized-surahs'), T('memorized-mode-hizb', 'memorized-hizb')]),
  go('plan', 'Home', 'PlanEdit', None, [SC(1)]),
  go('plan-2', 'Home', 'PlanEdit', None, [S('plan-quota', 'plan-quota-sheet')]),
  go('plan-3', 'Home', 'PlanEdit', None, [SC(2), S('plan-create', 'plan-builder')]),
  go('plan-4', 'Home', 'PlanEdit', None, [SC(2), S('plan-saved-plans', 'saved-plans')]),
  go('plan-day', 'Home', 'PlanDayEdit', {'dayIndex': 0, 'initialPages': list(range(542, 562))}, [S('day-pick', 'plan-day-picker')]),
]
MORE = [
  go('activity', 'ActivityTab', acts=[SC(2)]),
  go('activity-2', 'ActivityTab', acts=[S('help-button-activity', 'help-activity')]),
  go('activity-edit', 'ActivityTab', acts=[SC(2), S('activity-edit-sections', 'sections-sheet')]),
  go('month', 'ActivityTab', 'ActivityMonth', None, [S('calendar-day-2026-11-02', 'month-day')]),
  go('day', 'ActivityTab', 'ActivityDay', {'date': DAY}, [SC(2)]),
  go('day-add', 'ActivityTab', 'ActivityDay', {'date': DAY}, [S('day-add', 'day-add-menu')]),
  go('day-revised', 'ActivityTab', 'ActivityDay', {'date': DAY}, [T('day-add'), S('sheet-action-revised', 'add-revised')]),
  go('day-memorized', 'ActivityTab', 'ActivityDay', {'date': DAY}, [T('day-add'), S('sheet-action-memorized', 'add-memorized')]),
  go('day-note', 'ActivityTab', 'ActivityDay', {'date': DAY}, [T('day-add'), S('sheet-action-note', 'add-note')]),
  go('listen-back', 'ActivityTab', 'ActivityDay', {'date': DAY}, [T('recording-open-.*', 'listen-back-1')]),
  go('all', 'ActivityTab', 'ActivityAll', {}, [S('filter-range', 'all-range')]),
  go('strength', 'ActivityTab', 'PagesByStrength'),
  go('last-revised', 'ActivityTab', 'LastRevised', {}, [S('last-revised-unit', 'last-revised-unit-menu')]),
  go('sec-coverage', 'ActivityTab', 'ActivitySection', {'section': 'coverage'}, [S('juz-tile-28', 'juz-sheet')]),
  go('sec-consistency', 'ActivityTab', 'ActivitySection', {'section': 'consistency'}, [SC(1)]),
  go('sec-gaps', 'ActivityTab', 'ActivitySection', {'section': 'gaps'}, [SC(1)]),
  go('sec-weak', 'ActivityTab', 'ActivitySection', {'section': 'weak'}),
  go('sec-memorization', 'ActivityTab', 'ActivitySection', {'section': 'memorization'}),
  go('sec-pace', 'ActivityTab', 'ActivitySection', {'section': 'pace'}),
  go('ramadan-page', 'ActivityTab', 'ActivityRamadan'),
  go('read', 'Read', acts=[SC(1)]),
  go('search', 'Read', 'QuranSearch', {}, [TYPE('search-input', 'mercy', 'search-results')]),
  go('reader', 'Read', 'QuranReader', {'pageNumber': 379}, [T('reader-background', 'reader-controls'), TX('Audio options', 'audio-options')]),
  go('reader-2', 'Read', 'QuranReader', {'pageNumber': 379}, [{'longpresspoint': '50%,40%', 'name': 'verse-menu'}, T('verse-menu-translation', 'verse-sheet')]),
  go('reader-help', 'Read', 'QuranReader', {'pageNumber': 379}, [T('reader-background'), S('help-button-reader', 'help-reader')]),
  go('session', 'Home', 'ActiveRevision', {}, [S('session-pages', 'session-pages-sheet'), ]),
  go('session-2', 'Home', 'ActiveRevision', {}, [T('timer-chip-idle', 'session-timer')]),
  go('revo', 'Home', acts=[T('revo-button', 'revo-1')]),
  go('whats-new', **SET('about'), acts=[T('settings-whats-new', 'whats-new-1'), TX('Next', 'whats-new-2'), TX('Next', 'whats-new-3'), TX('Next', 'whats-new-4'), TX('Next', 'whats-new-5'), TX('Next', 'whats-new-6')]),
]
BEGINNER = [
  go('b-home', 'Home'),
  go('b-learn', 'Home', 'LearnSurah', {'sura': 112}, [SC(1), T('learn-step-without', 'b-learn-2'), T('learn-step-recite', 'b-learn-3')]),
  go('b-surahs', 'Home', 'YourSurahs'),
  go('b-settings', 'Home', 'Settings', {}),
  go('b-activity', 'ActivityTab', acts=[SC(1)]),
]
PT = lambda point, name: {'tappoint': point, 'name': name}
# What the first walks' taps didn't open, at the end so the other lists keep their numbers.
EXTRA = [
  go('x-jump', 'Home', acts=[T('today-summary', 'jump-juz'), T('pill-surah', 'jump-surah'), T('pill-page', 'jump-page')]),
  go('x-account', **SET('account'), acts=[PT('50%,20%', 'account-picture-menu')]),
  go('x-memorized', 'Home', 'Memorization', {}, [T('memorized-mode-chapter', 'memorized-surahs')]),
  go('listen-back', 'ActivityTab', 'ListenBack', {'recordingId': 'newest'}),
  go('x-reader', 'Read', 'QuranReader', {'pageNumber': 379}, [T('reader-background'), T('timer-chip-idle', 'timer-sheet')]),
  go('x-audio', 'Read', 'QuranReader', {'pageNumber': 379}, [T('reader-background'), TX('Audio options'), TX('Reciter', 'reciter-list')]),
  go('x-licences', **SET('about'), acts=[TX('.*[Ll]icen[cs]es.*', 'licences')]),
  go('x-end', 'Home'),
]
# The boards that were built (Nov 29): 3, 10, 12, 13, 14, 15 and the small fixes.
BUILT = [
  go('n-jump', 'Home', acts=[W('today-summary', 'jump-juz', 'jump-sheet'), W('pill-page', 'jump-page', 'jump-page-wheel')]),
  go('n-prayer', 'Home', acts=[W('next-prayer-line', 'prayer-times', 'prayer-sheet'), SC(1)]),
  go('n-qibla', 'Home', acts=[W('next-prayer-line', None, 'prayer-sheet'), W('pill-qibla', 'prayer-qibla', 'qibla-body'), SC(1)]),
  go('n-help', 'Home', acts=[W('help-button-home', 'help-home', 'help-topic-home.today'), SC(1)]),
  go('n-settings', 'Home', 'Settings', {}, [SC(1)]),
  go('n-account', **SET('account')),
  go('n-account-details', **SET('accountDetails')),
  go('n-revision', **SET('revision')),
  go('n-reminders', **SET('reminders')),
  go('n-prayer-set', **SET('prayer')),
  go('n-mushaf', **SET('mushaf'), acts=[SC(2)]),
  go('n-revo', **SET('revo')),
  go('n-storage', **SET('storage'), acts=[SC(1)]),
  go('n-appearance', **SET('appearance')),
  go('n-help-set', **SET('help')),
  go('n-about', **SET('about')),
  go('n-testing', **SET('testing'), acts=[SC(2)]),
  go('n-prayer-notif', 'Home', 'PrayerNotifications'),
  go('n-athan', 'Home', 'AthanVoice', {}),
  go('n-plan', 'Home', 'PlanEdit', None, [SC(2), T('plan-create', 'plan-builder'), SC(1)]),
  go('n-read', 'Read', acts=[SC(1)]),
  go('n-end', 'Home'),
]
# The last two (Nov 29): the sheets' feet and Revo's memory switch; the prayer sheet with a next prayer today.
FEET = [
  go('f-prayer', 'Home', acts=[W('next-prayer-line', 'feet-prayer', 'prayer-sheet'), SC(1)]),
  go('f-alert', 'Home', acts=[W('next-prayer-line', None, 'prayer-sheet'), W('prayer-row-dhuhr-sound', 'feet-alert', 'prayer-alert-sheet')]),
  go('f-help', 'Home', acts=[W('help-button-home', 'feet-help', 'help-topic-home.today')]),
  go('f-menu', **SET('appearance'), acts=[W('settings-home-background', 'feet-menu', 'home-background-sheet')]),
  go('f-pages', 'Home', 'ActiveRevision', {}, [PT('50%,30%', 'f-controls'), W('session-pages', 'feet-pages', 'session-pages-sheet')]),
  go('f-end', 'Home'),
]
OPTIN = [
  go('r-optin', **SET('revo'), acts=[W('revo-settings-switch', 'feet-optin', 'revo-turn-on')]),
]
MEMORY = [
  go('m-revo', **SET('revo'), acts=[TX('Memory.*', 'feet-revo-memory')]),
]
LISTS = [('home', HOME), ('more', MORE), ('beginner', BEGINNER), ('extra', EXTRA), ('built', BUILT), ('feet', FEET), ('optin', OPTIN), ('memory', MEMORY)]
steps, starts = [], {}
for key, lst in LISTS:
    starts[key] = len(steps)
    steps += lst

ts = ['// Generated by .maestro/audit/gen.py (branch audit/redesign only, never merged).',
      'export interface AuditStep { name: string; tab: string; screen?: string; params?: object }',
      'export const AUDIT_STEPS: AuditStep[] = [']
for s in steps:
    o = {'name': s['name'], 'tab': s['tab']}
    if s['screen']: o['screen'] = s['screen']
    if s['params'] is not None: o['params'] = s['params']
    ts.append('  ' + json.dumps(o) + ',')
ts.append('];')
open(f'{ROOT}/src/lib/e2e/auditSteps.ts', 'w').write('\n'.join(ts) + '\n')

def y(s): return json.dumps(s)
out = []
def emit(ind, line): out.append('  ' * ind + line)
def shot(name):
    emit(0, '- waitForAnimationToEnd:'); emit(2, 'timeout: 2500')
    emit(0, f'- takeScreenshot: "{name}-${{THEME}}"')
def tap_id(i):
    emit(0, '- tapOn:'); emit(2, f'id: {y(i)}'); emit(2, 'optional: true'); emit(2, 'retryTapIfNoChange: false'); emit(2, 'waitToSettleTimeoutMs: 500')
def act(a, name):
    if 'sheet' in a:
        tap_id(a['sheet']); shot(a['name'])
        for m in a['more']: act(m, name)
        emit(0, '- tapOn:'); emit(2, 'point: "50%,8%"'); emit(2, 'optional: true')
        emit(0, '- waitForAnimationToEnd:'); emit(2, 'timeout: 2000')
    elif 'scroll' in a:
        for i in range(a['scroll']):
            emit(0, '- swipe:'); emit(2, 'start: "50%,78%"'); emit(2, 'end: "50%,22%"'); emit(2, 'duration: 600')
            shot(f'{name}-s{i + 1}')
    elif 'tap' in a:
        tap_id(a['tap'])
        if a.get('seen'):
            emit(0, '- extendedWaitUntil:'); emit(2, 'visible:'); emit(3, f'id: {y(a["seen"])}'); emit(2, 'timeout: 8000'); emit(2, 'optional: true')
        if a['name']: shot(a['name'])
    elif 'taptext' in a:
        emit(0, '- tapOn:'); emit(2, f'text: {y(a["taptext"])}'); emit(2, 'optional: true'); emit(2, 'retryTapIfNoChange: false'); emit(2, 'waitToSettleTimeoutMs: 500')
        if a['name']: shot(a['name'])
    elif 'tappoint' in a:
        emit(0, '- tapOn:'); emit(2, f'point: "{a["tappoint"]}"'); emit(2, 'optional: true'); shot(a['name'])
    elif 'type' in a:
        tap_id(a['type'])
        emit(0, '- inputText: ' + y(a['text'])); shot(a['name'])
        emit(0, '- pressKey: Enter'); shot(a['name'] + '-2')
    elif 'longpresspoint' in a:
        emit(0, '- longPressOn:'); emit(2, f'point: "{a["longpresspoint"]}"'); emit(2, 'optional: true'); shot(a['name'])

for key, lst in LISTS:
    out = ['# Generated by .maestro/audit/gen.py (branch audit/redesign only): the audit\'s walk, one pass in the theme on show.',
           'appId: com.revisionbuddy.app', '---']
    for k, s in enumerate(lst):
        n = starts[key] + k + 1
        emit(0, '- runFlow:'); emit(2, 'file: audit-next.yaml'); emit(2, 'env:'); emit(3, f'N: "{n}"')
        shot(s['name'])
        for a in s['acts']: act(a, s['name'])
    open(f'{ROOT}/.maestro/subflows/audit-{key}.yaml', 'w').write('\n'.join(out) + '\n')
print(starts, len(steps))
json.dump(starts, open(f'{ROOT}/.maestro/audit/starts.json', 'w'))
