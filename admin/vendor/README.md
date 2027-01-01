# Libraries the console carries

Unchanged files from npm, loaded only by the videos page (`/videos`) when a sound is added to a video.

| File | Package | Licence |
|---|---|---|
| `mediabunny.min.mjs` | `mediabunny@1.66.8`, `dist/bundles/mediabunny.min.mjs` | MPL-2.0 |
| `mediabunny-aac-encoder.min.mjs` | `@mediabunny/aac-encoder@1.66.8`, `dist/bundles/mediabunny-aac-encoder.min.mjs` | MPL-2.0, with FFmpeg's AAC encoder (LGPL-2.1) built in |

mediabunny reads and writes mp4 and mov files in the browser. The encoder is used only where the browser can't make AAC
sound itself. To update: `npm pack` both at the same version, copy the two files, and change the versions here.
