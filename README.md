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
bun run --filter @nightcorify/extension build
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
| `apps/marketplace` | the Next.js website for sharing presets and skins       |
| `packages/formats` | the settings model and the preset and skin file formats |
| `packages/ui`      | the pixel desktop theme, fonts, and shared components   |

Run these commands from the repository root:

| Command                   | Description                                                    |
| ------------------------- | -------------------------------------------------------------- |
| `bun run dev:extension`   | starts the WXT development build                               |
| `bun run dev:marketplace` | starts the marketplace website at `http://localhost:3000`      |
| `bun run typecheck`       | checks the types of every workspace                            |
| `bun run build`           | checks the types and builds the extensions and the marketplace |
| `bun run lint`            | runs the Biome linter                                          |
| `bun run format`          | formats supported files with Biome                             |
| `bun run check`           | checks lint and formatting with Biome, as in CI                |
| `bun run test:unit`       | runs the unit tests                                            |
| `bun run test`            | builds the extensions and runs the browser tests               |
| `bun run test:build`      | checks the build outputs after a build                         |
| `bun run test:all`        | runs the unit, browser, and build-output tests                 |

> [!NOTE]
> If Chrome is not installed, run `bun run playwright install chrome` before running the browser tests.

### Marketplace

The marketplace needs Docker for its PostgreSQL database and its RustFS object storage.

1. Copy `apps/marketplace/.env.example` to `apps/marketplace/.env`. Set `BETTER_AUTH_SECRET` to the output of `openssl rand -base64 32`, and fill in the other empty values. In `DATABASE_URL`, replace `CHANGE_ME` with the value of `POSTGRES_PASSWORD`. `RESEND_API_KEY` is an API key from [Resend](https://resend.com/api-keys), which sends the verification and password reset emails.
2. Start the database and the object storage, then apply the migrations:

   ```sh
   docker compose up -d --wait
   bun run --filter @nightcorify/marketplace db:migrate
   ```

3. Run `bun run dev:marketplace`.

The RustFS console is at `http://localhost:9001/rustfs/console/`. Sign in with `RUSTFS_ACCESS_KEY` and `RUSTFS_SECRET_KEY` from the `.env` file.

The `onboarding@resend.dev` sender in `RESEND_EMAIL_FROM` delivers only to the email address of your Resend account. To send to other addresses, verify a domain in Resend and use a sender on that domain.

To sign in with Google, Discord, or GitHub, create an app with that provider and put its client ID and secret in the `.env` file. The website does not start while any of these values is empty. If you do not need a provider, use any text as its values. Sign-in with that provider then fails.

| Provider | Create the app in                                                                                            | Callback URL                                      |
| -------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Google   | [Google Cloud Console](https://console.cloud.google.com/apis/credentials), as a web application OAuth client | `http://localhost:3000/api/auth/callback/google`  |
| Discord  | [Discord Developer Portal](https://discord.com/developers/applications), under OAuth2                        | `http://localhost:3000/api/auth/callback/discord` |
| GitHub   | [GitHub developer settings](https://github.com/settings/developers), as an OAuth App                         | `http://localhost:3000/api/auth/callback/github`  |

`bun run build` also needs this `.env` file.

## Privacy

- Nightcorify gets access only to the tab where you open the popup.
- It does not record audio or send browsing or audio data to a different location.
- The browser keeps your presets and skins on your computer.

## Licenses

The Hatsune Miku art (Crypton), the pixel cat (stratoavis), and the pixel fonts (Sunnexo) are for non-commercial use only. Credits and licenses are in [`THIRD_PARTY_NOTICES.txt`](apps/extension/public/THIRD_PARTY_NOTICES.txt).
