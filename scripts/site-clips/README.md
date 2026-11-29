# Website screens and clips

revisely.app's home is one frame: a slideshow of seven slides, each a line or two and a phone, then
a Revo section and a small footer (`docs/index.html`, `docs/assets/site.css`, `docs/assets/site.js`).
Each phone shows a picture (`docs/assets/img/slides/`, light and dark), and three of them play a loop
over it (`docs/assets/clips/`). Everything shown comes from the demo accounts, never a real user's data.

| Slide | Light | Dark |
| --- | --- | --- |
| 1 Pitch | Home in Indigo, Crimson and Jade, fanned | the same, dark |
| 2 Today | Home | Home |
| 3 Time and record | loop `recite`: the mic's menu, Record, then the stopwatch over Al-Mulk while it records | loop `session-dark`: a revision session's controls with the Recite mic, then the stopwatch |
| 4 Search | loop `search`: the mic hears Ayat al-Kursi's opening, two results with their cards, and Al-Baqarah 255 opens on its page | still: the results |
| 5 Activity | loop `activity`: the month, October, then Insights' coverage by surah and Gaps | still: October |
| 6 Widgets | still: the Home Screen with Today, the next prayer and the Qibla (the 1.0.4 store capture) | the same picture |
| 7 Offline | still: Al-Mulk's opening page, with the Recite mic in the bar | the same, dark |

Translations and prayer times with the Qibla were slides 5 and 7 until Nov 18 2026. Majd's rule for the store and the
site: they aren't selling points, widgets are, so Widgets took their place. Their pictures and the translations loop
were removed.

**1.0.5's pictures and loops** (Nov 18 2026) come from the E2E build (`.maestro/scripts/build-ios.sh`) on an iPhone 17
Pro Max simulator against the emulators (`.maestro/scripts/emulators.sh`), not from production: a new account signed up
with `.maestro/subflows/new-account.yaml`, then `functions/scripts/seed-screenshots.js` pointed at the emulators
(`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `GCLOUD_PROJECT=demo-revisely`) and
`.maestro/scripts/seed-recite-takes.js`, the reader's mic on with `revisely://e2e/recite-live?on=1`, the app's clock at 9:41
(`revisely://e2e/clock?at=…`), and the accent set on the account in the Firestore emulator. The E2E build fetches no
page images or translations, so the pages shown (42, 50, 542–545, 562, 563, 604, from the public bucket) were put in
the app's `Documents/mushaf/full/`, and Saheeh International's Al-Baqarah and Al Imran in its translation store, before
recording. Its status line was hidden for the capture (bundled with a local change; it isn't in the repository).

A slide with no dark loop shows its dark picture: `data-clip-dark` is simply left out.

## Pictures

```bash
python3 scripts/site-clips/slides.py --captures ~/Documents/revisely-today-mocks/site-105/captures \
  --stills <dir of the site's stills> --posters <dir where cut.py wrote the loops>
```

`python3 scripts/site-clips/stills.py` puts the Home screenshot (`store/screenshots/raw/01-home.png`, a
bare capture: the 1.0.4 store set has headlines) into the phone in `docs/assets/img/og.png`, the link
preview.

writes `docs/assets/img/slides/<name>.webp` at 600×1304 (the loops' size; about 1 MB for all 22).
The list of which picture comes from where is `SCREENS` in `slides.py`:

- **Store captures**: the store previews session's 1320×2868 captures of the screenshots account
  (`screenshots@revisely.app`, seeded by that session's `seed-screenshots.js`: today Juz 28,
  "Starts at Al-Mujadila"), so the site and the App Store listing match.
- **Stills**: `xcrun simctl io <udid> screenshot` of the same account, for screens the store set
  doesn't have: the Prayer sheet on Times and on Qibla (`flows/prayer.yaml`, `flows/qibla.yaml`,
  with the simulator's location set to Chicago), search results in dark, and Al-Mulk's first page
  (`revisely://read?page=562`), light and dark.
- **Posters**: for a slide with a loop, the frame the loop starts from, which `cut.py` writes as
  `<name>.jpg`. The page starts the loop at that moment (`data-t-light` / `data-t-dark` in
  `docs/index.html`, the same number as `--poster` below) and shows it only once it is there, so
  nothing jumps.

## Loops

Recorded on an iPhone 17 Pro Max simulator (a clone of one that already has the screenshots
account's session, so nobody types a password), with the status bar at 9:41
(`xcrun simctl status_bar <udid> override --time 9:41 --batteryState charged --batteryLevel 100
--wifiBars 3 --cellularBars 4`) and Metro from a `develop` checkout with `--no-dev --minify`.
Sentry stays off on simulators.

1. `scripts/site-clips/take.sh <udid> scripts/site-clips/flows/<flow>.yaml raw/<name>.mp4` records
   the simulator while Maestro runs the flow. `search`, `translations` and `activity` start from
   Home (translations from the reader on Ayat al-Kursi); `session` is recorded with the phone in
   dark to make `session-dark`. A stopwatch started in a session is discarded afterwards, so nothing
   is logged. `recite` (light) is cut from the store previews' iOS tour footage: the stopwatch
   and a recording running over Al-Mulk.
2. `cut.py` turns a take into a loop: simctl writes a frame only when the screen changes, so it
   rebuilds a steady 30 fps copy, shortens every still stretch to `--hold`, keeps (`--keep`) or drops
   (`--drop`) stretches, and cross-fades the end into the first frame. It writes `<name>.mp4`
   (H.264), `<name>.webm` (VP9) and `<name>.jpg`, 600 px wide. The page's loops:

   ```bash
   cd scripts/site-clips
   python3 cut.py raw/recite.mp4 out recite --start 9.0 --end 50 --hold 1.4 --drop 11.6-13.4 --drop 18.5-29.0 \
     --drop 32.0-37.6 --keep 37.6-50 --fade 0.5 --poster 13.5
   python3 cut.py raw/session-dark.mp4 out session-dark --start 9.7 --end 32.4 --hold 1.5 --keep 18.5-28.4 \
     --drop 21.0-27.0 --fade 0.5 --poster 3.2 --vp9-crf 43
   python3 cut.py raw/search.mp4 out search --start 11.0 --drop 16.0-17.4 --hold 1.9 --fade 0.5 --poster 7.6 --vp9-crf 43
   python3 cut.py raw/activity.mp4 out activity --start 9.3 --hold 1.6 --fade 0.5 --poster 3.0
   ```

   A ticking clock never looks still to the freeze detection, hence `--keep` around the stopwatch.
   `--vp9-crf` is raised when the WebM comes out heavier than the MP4 (search's did at 38).
3. Copy the `.mp4` and `.webm` into `docs/assets/clips/` and the `.jpg` into the posters folder for
   `slides.py`. The loops are 0.4–1.2 MB each; a visitor downloads one only when its slide is
   showing, and none with Reduce Motion on until they press play.

## Revo

The Revo section plays the app's What's new "Revo moment", in a light and a dark take
(`data-clip-light` / `data-clip-dark` on `#revo-screen`). It comes from the Revo session's recordings
of the moment in the app (iPhone 17 Pro Max simulator, 1320×2868, Indigo, an account named Maryam
with Revo off; the README in `~/Documents/revisely-today-mocks/whats-new/revo-intro/video/` says how
they were made). The page's take was made from the `revo-moment-preview-*-1320x2868.mp4` files,
which end on the settled card with no loop fade:

```bash
V=~/Documents/revisely-today-mocks/whats-new/revo-intro/video
python3 scripts/site-clips/revo.py --light $V/revo-moment-preview-light-1320x2868.mp4 \
  --dark $V/revo-moment-preview-dark-1320x2868.mp4 --hold 1.5 --fade 0.6 --poster 4.8
```

It writes `docs/assets/clips/revo-{light,dark}.{mp4,webm,jpg}` at the page's size, about 21 s:
the "Meet Revo" card stays 1.5 s longer than in the recording, so it can be read, then fades into
the first frame, so the loop has no seam. The poster is the "Revo" wordmark at 4.8 s, which is what
a visitor with Reduce Motion sees until they press play; the end card would show Turn on Revo and
Later as buttons that do nothing on a web page. Update the picture's `alt` in `docs/index.html` if
the moment changes.

## Recite (dev.revisely.app until the release)

The Recite section (mistake detection) shows four phones: the page following a take, a mark's card, a remembered
mistake after the take, and Test me (`docs/assets/img/recite/`, light and dark). They are Revisely Dev's own screens
from E2E flow `18-recite-live` on iOS (An-Naml 23–24 from the E2E build's recorded take), not the demo account. The
light set is any run's; the dark set needs the same flow with the phone in dark from the start (a throwaway branch
whose flow switches to Dark after its first relaunch, run by hand: `gh workflow run e2e.yml --ref <branch>
-f platform=ios -f flows='18-*'`). Then:

```bash
gh run download <light run> -p 'e2e-ios-screens-*' -D /tmp/light
gh run download <dark run> -p 'e2e-ios-screens-*' -D /tmp/dark
python3 scripts/site-clips/recite.py \
  --light "$(find /tmp/light -type d -name takeScreenshot)" --dark "$(find /tmp/dark -type d -name takeScreenshot)"
```

It writes 600×1304 WebPs, with the slideshow's 9:41 status bar in place of the test clock's and the E2E build's
clock line painted out. The section's first set came from runs 43997254931 (light) and 44219247050 (dark), Nov 17
2026. If the screens change in the app, update the pictures' `alt` in `docs/index.html` and Arabic in
`strings-site.js`.

## Share image

`python3 scripts/site-clips/stills.py` puts the App Store Home screenshot
(`store/screenshots/01-home.png`) into the phone in `docs/assets/img/og.png`, the link preview. Run
it again whenever that screenshot is retaken.

The words on its left are part of the picture: the app's line (Majd: "yes lock it in"), "Even one verse counts." with
"counts." in Indigo (#624BD5), and under it "Closer to the Qur’an, every day. Free on iPhone." (a session's wording,
not Majd's). They are SF Pro, drawn in Chrome over the old words cleared to the ground: the headline 68 px bold, line height
70 px, letter spacing −0.04em, left 88 px, top 353 px; the line under it 26 px, #6B7280, letter spacing −0.005em, left
88 px, top 517 px. The old words drawn this way land on the old picture's own pixels, so the settings are the original's.

Use `font-family: system-ui`. Chrome doesn't know `-apple-system`, so it draws Helvetica without a word: the picture was
Helvetica from Nov 28 to Nov 29 2026, described here as SF Pro.
