# Nightcorify

A TypeScript browser extension that turns the current tab into a live nightcore mixer. Its TechnoNeko2000 and webcore-inspired popup is styled like a Win9x keygen window, with Crypton's Hatsune Miku art, a pixel cat by stratoavis, and Sunnexo's pixel fonts. Credits and licenses are in `src/public/THIRD_PARTY_NOTICES.txt`; the art and fonts are licensed for non-commercial use only.

Open the toolbar popup on a page playing audio or video. Pick a preset such as **Nightcore** (1.26x, +4 semitones) or **Slowed** (0.84x, −3 semitones, 28% reverb) from the list or flip through them with ◀ ▶, then adjust speed, pitch, and each effect in the chain. **Save as…** keeps the current mix as your own preset, and ☰ switches the skin. Use the **FX** button to turn the effects off and restore the player's previous speed and pitch behavior. The mix keeps running when the popup closes and resets on page reload.

Nightcorify uses the main page's HTML audio/video player, so video and audio speed change together. For YouTube or SoundCloud, use the track or video page rather than an embedded player on another site. Independent pitch uses the bundled [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS) AudioWorklet. Reverb uses [Tone.js](https://tonejs.github.io/). Lo-fi (bit depth, sample rate, and hiss) runs in its own small AudioWorklet. If the browser blocks audio effects until you interact with the page, click the page once.

Streams the browser won't let Web Audio read (for example, some cross-origin or protected streams) keep playing with native speed and the nearest available pitch: unchanged or linked to speed. The popup reports when this happens. If a site changes an already-connected player to a protected source, reload the tab to return audio routing to the site.

## Install a development build

Requires Node.js 22.18+.

```sh
npm ci
npm run build
```

| Browser             | Load the extension                                                                                                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome 120+         | Open `chrome://extensions`, turn on **Developer mode**, and **Load unpacked** from `.output/chrome-mv3`.                                                                    |
| Firefox 128+        | Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `.output/firefox-mv3/manifest.json`.                                             |
| Safari 17+ on macOS | Package `.output/safari-mv3` as a macOS app with Xcode, then run it and enable **Nightcorify** in **Safari → Settings → Extensions**. Allow access to the site if prompted. |

For Safari, use Xcode's [Safari Web Extension packager](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari):

```sh
xcrun safari-web-extension-packager .output/safari-mv3 \
  --project-location .output/safari-project \
  --app-name Nightcorify --bundle-identifier dev.nightcorify.Nightcorify \
  --macos-only --swift --no-prompt
```

If you're building for an older version of macOS, set both Xcode targets' macOS deployment target accordingly (for example, macOS 14 for Safari 17).

## Development

- `npm run dev` starts the WXT development build. `npm run build` type-checks and builds all three targets.
- `npm test` checks the three build outputs and runs the unpacked extension in a temporary profile using an installed, current Google Chrome. Run the build first. The tests use generated audio, not external services.

The extension requests access only to the tab where you open the popup. It doesn't record audio or send browsing or audio data anywhere. Your presets and skin are stored locally in the browser.
