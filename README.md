# Nightcorify

Real-time nightcore, slowed, and reverb for the audio and video in your browser tab.

<p align="center">
  <img src="docs/nightcorify-hero.png" alt="Nightcorify in Ramune with Nightcore active" />
</p>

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
3. Click **Load unpacked** and select `apps/extension/.output/chrome-mv3`.

#### Firefox 128+

1. Go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `apps/extension/.output/firefox-mv3/manifest.json`.

#### Safari 17+ on macOS

1. Make a macOS app with the Xcode [Safari Web Extension packager](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari):

   ```sh
   xcrun safari-web-extension-packager apps/extension/.output/safari-mv3 \
     --project-location apps/extension/.output/safari-project \
     --app-name Nightcorify --bundle-identifier dev.nightcorify.Nightcorify \
     --macos-only --swift --no-prompt
   ```

   For an older version of macOS, set the macOS deployment target of both Xcode targets. For example, use macOS 14 for Safari 17.

2. Run the app.
3. Enable **Nightcorify** in **Safari → Settings → Extensions**.

## Development

Install dependencies with `bun install --frozen-lockfile`.

The repository is a Bun workspace:

| Folder             | Contents                                                |
| ------------------ | ------------------------------------------------------- |
| `apps/extension`   | the WXT browser extension and its tests                 |
| `packages/formats` | the settings model and the preset and skin file formats |
| `packages/ui`      | the pixel desktop theme, fonts, and shared components   |

Run these commands from the repository root:

| Command                 | Description                                                            |
| ----------------------- | ---------------------------------------------------------------------- |
| `bun run dev:extension` | starts the WXT development build                                       |
| `bun run typecheck`     | checks the types of every workspace                                    |
| `bun run build`         | checks the types and builds the Chrome, Firefox, and Safari extensions |
| `bun run lint`          | runs the Biome linter                                                  |
| `bun run format`        | formats supported files with Biome                                     |
| `bun run check`         | checks lint and formatting with Biome, as in CI                        |
| `bun run test:unit`     | runs the unit tests                                                    |
| `bun run test`          | builds the extensions and runs the browser tests                       |
| `bun run test:build`    | checks the build outputs after a build                                 |
| `bun run test:all`      | runs the unit, browser, and build-output tests                         |

> [!NOTE]
> If Chrome is not installed, run `bun run playwright install chrome` before running the browser tests.

### Local SonarQube

1. Start SonarQube with `docker compose up -d sonarqube`.
2. Open <http://127.0.0.1:9000>, sign in with `admin` / `admin`, and set a new password when prompted.
3. Run `bun run sonar:setup` and enter the new password. The helper creates the `nightcorify` project if needed and saves its analysis token to `.env.local`.
4. Run `bun run sonar` and view the results in the local SonarQube UI.

## Privacy

- Nightcorify gets access only to the tab where you open the popup.
- It does not record audio or send browsing or audio data to a different location.
- The browser keeps your presets and skins on your computer.

## Licenses

The Hatsune Miku art (Crypton), the pixel cat (stratoavis), and the pixel fonts (Sunnexo) are for non-commercial use only. Credits and licenses are in [`THIRD_PARTY_NOTICES.txt`](apps/extension/public/THIRD_PARTY_NOTICES.txt).
