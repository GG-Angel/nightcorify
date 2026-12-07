# Nightcorify

Real-time nightcore, slowed, and reverb for the audio and video in your browser tab.

## Installation

**Prerequisites:** Bun (use the version in `package.json`) and Node.js 22.18 or later.

### 1. Build the extension

```sh
bun install --frozen-lockfile
bun run build
```

### 2. Load the extension in your browser

#### Chrome 120+

1. Go to `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select `.output/chrome-mv3`.

#### Firefox 128+

1. Go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `.output/firefox-mv3/manifest.json`.

#### Safari 17+ on macOS

1. Make a macOS app with the Xcode [Safari Web Extension packager](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari):

   ```sh
   xcrun safari-web-extension-packager .output/safari-mv3 \
     --project-location .output/safari-project \
     --app-name Nightcorify --bundle-identifier dev.nightcorify.Nightcorify \
     --macos-only --swift --no-prompt
   ```

   For an older version of macOS, set the macOS deployment target of both Xcode targets. For example, use macOS 14 for Safari 17.

2. Run the app.
3. Enable **Nightcorify** in **Safari → Settings → Extensions**.

## Development

Install dependencies with `bun install --frozen-lockfile`.

| Command              | Description                                                            |
| -------------------- | ---------------------------------------------------------------------- |
| `bun run dev`        | starts the WXT development build                                       |
| `bun run build`      | checks the types and builds the Chrome, Firefox, and Safari extensions |
| `bun run test:unit`  | runs the unit tests                                                    |
| `bun run test`       | builds the extensions and runs the browser tests                       |
| `bun run test:build` | checks the build outputs after a build                                 |
| `bun run test:all`   | runs the unit, browser, and build-output tests                         |

> [!NOTE]
> If Chrome is not installed, run `bun run playwright install chrome` before running the browser tests.

### Source layout

- `src/entrypoints/` contains the WXT build inputs and composes the popup and options page.
- To add an options section, register its view in `src/entrypoints/options/sections/options-sections.ts`. The first entry is the default, and each section ID is its URL hash.
- `src/features/` groups player, effects controls, presets, and skins. Each feature keeps its React hooks in `hooks/`. Preset persistence is in `src/features/presets/preset-storage.ts`.
- `src/domain/` contains shared settings, state, and validation. `src/audio/` contains media selection and audio processing. Neither depends on feature code.
- `src/components/` and `src/assets/` contain shared UI and styles. `src/extension/` contains browser API adapters.

## Privacy

- Nightcorify gets access only to the tab where you open the popup.
- It does not record audio or send browsing or audio data to a different location.
- The browser keeps your presets and your skin on your computer.

## Licenses

The Hatsune Miku art (Crypton), the pixel cat (stratoavis), and the pixel fonts (Sunnexo) are for non-commercial use only. Credits and licenses are in [`THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt).
