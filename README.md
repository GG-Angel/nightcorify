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

## Presets

**Save as** always creates a new preset, even if the name is already in use.
**Save** updates only the selected preset. The picker and export list show a
muted number after each duplicate name in the same mode. **Export presets**
keeps each selected preset as a separate record with its original name in the
version 2 JSON file.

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

| Location           | Responsibility                                    |
| ------------------ | ------------------------------------------------- |
| `src/entrypoints/` | WXT startup files. File names set the built names |
| `src/popup/`       | React popup and its feature modules               |
| `src/bridge/`      | Messages between the popup and the page           |
| `src/audio/`       | Media playback and audio effects                  |
| `src/model/`       | Shared settings, state, and presets               |
| `src/lib/`         | Small shared helpers                              |
| `tests/`           | Unit, browser component, and extension tests      |

In `src/popup/`, `App.tsx` assembles the popup. Use `components/` for UI outside
the feature folders, `hooks/` for popup-level hooks, `lib/` for non-React logic,
and `styles/` for base styles. Keep feature-specific files in `presets/` or
`skins/`. Put each React component in its own file. When a component has
several private subcomponents, keep them together in a folder named after the
parent component. For a component with props, declare a separate type or
interface named after the component, such as `SliderProps`.

## Privacy

- Nightcorify gets access only to the tab where you open the popup.
- It does not record audio or send browsing or audio data to a different location.
- The browser keeps your presets and your skin on your computer.

## Licenses

The Hatsune Miku art (Crypton), the pixel cat (stratoavis), and the pixel fonts (Sunnexo) are for non-commercial use only. Credits and licenses are in [`THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt).
