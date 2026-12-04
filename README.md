<div align="center">

# Nightcorify

Real-time nightcore, slowed, and reverb for the audio and video in your browser tab.

</div>

## Installation

You must have Node.js 22.18 or later.

### Step 1 - Build the extension

```sh
npm ci
npm run build
```

### Step 2 - Load the extension in your browser

| Browser             | Procedure                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome 120+         | Go to `chrome://extensions`. Set **Developer mode** to on. Click **Load unpacked** and select `.output/chrome-mv3`.                           |
| Firefox 128+        | Go to `about:debugging#/runtime/this-firefox`. Click **Load Temporary Add-on** and select `.output/firefox-mv3/manifest.json`.                |
| Safari 17+ on macOS | Make a macOS app from `.output/safari-mv3` with Xcode (see below). Run the app. Enable **Nightcorify** in **Safari → Settings → Extensions**. |

> Firefox does not include the Pitch Shift effect. Speed, Preserve pitch, and the other effects are available. Presets keep their saved Pitch Shift settings.

Distortion is off by default. Preamp boosts the signal before distortion, from 0 to +24 dB, without changing the dry signal. Drive sets the Tone.js distortion amount, Tone sets the low-pass cutoff on the distorted signal, and Mix blends it with the original signal. You can move Distortion like any other effect in the chain.

EQ is off by default. Drag the low shelf, mid bell, or high shelf on the graph to change frequency and gain. Use the fields below the graph for exact values, shelf slope, or bell Q. Turning EQ off keeps its band settings. You can move EQ like any other effect in the chain.

<details>

<summary>Make the Safari app</summary>

Use the Xcode [Safari Web Extension packager](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari):

```sh
xcrun safari-web-extension-packager .output/safari-mv3 \
  --project-location .output/safari-project \
  --app-name Nightcorify --bundle-identifier dev.nightcorify.Nightcorify \
  --macos-only --swift --no-prompt
```

For an older version of macOS, set the macOS deployment target of the two Xcode targets. For example, use macOS 14 for Safari 17.

</details>

## Development

| Command             | Description                                                                         |
| ------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`       | starts the WXT development build                                                    |
| `npm run build`     | checks the types and builds the Chrome, Firefox, and Safari extensions              |
| `npm run test:unit` | runs the unit tests                                                                 |
| `npm test`          | checks the three build outputs and runs the extension in a temporary Chrome profile |

Run `npm run build` before `npm test`.

### Source layout

| Location           | Responsibility                                                           |
| ------------------ | ------------------------------------------------------------------------ |
| `src/entrypoints/` | WXT startup files and the popup document                                 |
| `src/mix/`         | Mix settings, built-in presets, and state used by the popup and player   |
| `src/audio/`       | Media playback, audio routing, and effect tuning                         |
| `src/tab-player/`  | Tab injection, browser messages, and per-site playback mode              |
| `src/popup/`       | Popup startup, mix synchronization, status, controls, presets, and skins |
| `tests/`           | Unit tests grouped by source module and browser specs grouped by feature |

## Privacy

Nightcorify gets access only to the tab where you open the popup. It does not record audio. It does not send browsing data or audio data to a different location. The browser keeps your presets and your skin on your computer.

## Licenses

The Hatsune Miku art (Crypton), the pixel cat (stratoavis), and the pixel fonts (Sunnexo) are for non-commercial use only. Credits and licenses are in [`THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt).
