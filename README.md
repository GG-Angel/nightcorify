<div align="center">

# Nightcorify

Real-time nightcore, slowed, and reverb for the audio and video in your browser tab.

</div>

Nightcorify uses the published SoundTouchJS phase vocoder for pitch and Tone.js for tape, delay, and reverb. A preset change briefly fades to unshifted audio while the pitch processor adjusts.

Nightcorify starts in **Speed-linked** mode with **Preserve pitch** on. Turn it off to let pitch follow speed. When the player supports independent pitch, use **Pitch method** below the pitch control to select **Independent** or switch back.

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

| Command         | Description                                                                  |
| --------------- | ---------------------------------------------------------------------------- |
| `npm run dev`   | starts the WXT development build                                             |
| `npm run build` | checks the types and builds the Chrome, Firefox, and Safari extensions       |
| `npm test`      | checks the three builds and runs the extension in a temporary Chrome profile |

Run `npm run build` before `npm test`. The tests use an installed, current Google Chrome. They use generated audio to check for pops and gaps during preset changes. They do not use external services.

## Privacy

Nightcorify gets access only to the tab where you open the popup. It does not record audio. It does not send browsing data or audio data to a different location. The browser keeps your presets and your skin on your computer.

## Licenses

The Hatsune Miku art (Crypton), the pixel cat (stratoavis), and the pixel fonts (Sunnexo) are for non-commercial use only. Credits and licenses are in [`THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt).
