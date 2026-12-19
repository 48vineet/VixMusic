# VixMusic

VixMusic is a modern, responsive music streaming web app built with Next.js. It uses YouTube Music discovery and playback APIs, with support for synchronized lyrics, account libraries, local playlists, Spotify playlist imports, Last.fm scrobbling, and audio enhancements.

## Features

- Browse the YouTube Music home feed, charts, releases, moods, genres, and search results
- Stream tracks through a persistent desktop or mobile player
- Queue, shuffle, repeat, mute, and seek controls
- Full-player view with synchronized lyrics and provider selection
- Equalizer presets, custom EQ bands, normalization, and crossfades
- Sign in with a Google device-code flow
- Sync and browse YouTube Music liked tracks and history
- Local liked tracks, listening history, playlists, and listening stats
- Import Spotify playlists and match tracks against YouTube Music
- Scrobble playback to Last.fm
- Desktop sidebar, mobile navigation, and responsive layouts

## Tech Stack

- [Next.js 16](https://nextjs.org/) with the App Router
- [React 19](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Zustand](https://zustand.docs.pmnd.rs/) for player state
- [youtubei.js](https://github.com/LuanRT/YouTube.js) and the YouTube Music InnerTube APIs
- [Lucide React](https://lucide.dev/) icons
- AES-GCM encrypted, HTTP-only session cookies

## Requirements

- Node.js 20.9 or newer
- npm 10 or newer
- Internet access for YouTube Music, lyrics, and optional integrations

## Getting Started

1. Clone the repository:

   ```bash
   git clone https://github.com/harshal20m/archivetune-web.git
   cd archivetune-web
   ```

2. Install dependencies:

   ```bash
   npm ci
   ```

3. Create the local environment file:

   ```bash
   cp .env.example .env.local
   ```

   On Windows PowerShell, use:

   ```powershell
   Copy-Item .env.example .env.local
   ```

4. Configure at least `AUTH_SECRET` in `.env.local`:

   ```bash
   AUTH_SECRET=replace-with-a-random-secret
   ```

   Generate a strong secret:

   ```bash
   openssl rand -base64 32
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `AUTH_SECRET` | Recommended in all environments | Encrypts session cookies containing YouTube OAuth tokens. |
| `YOUTUBE_CLIENT_ID` | For your own OAuth app | Google OAuth device-flow client ID. |
| `YOUTUBE_CLIENT_SECRET` | For your own OAuth app | Google OAuth device-flow client secret. |
| `YOUTUBE_SERVER_TOKEN` | Optional | Server-side refresh token used by specific player flows. |
| `YOUTUBEI_API_KEY` | Optional | Overrides the built-in YouTube InnerTube API key. |
| `YOUTUBEI_VISITOR_DATA` | Optional | Overrides visitor data used for InnerTube requests. |
| `YOUTUBEI_PO_TOKEN` | Optional | Proof-of-origin token used for playback. |
| `YOUTUBEI_SIGNATURE_TIMESTAMP` | Optional | Override for the YouTube signature timestamp. |
| `BETTERLYRICS_API_KEY` | Optional | API key for the BetterLyrics provider. |

The app includes fallback values for several YouTube configuration fields, but setting `AUTH_SECRET` and your own OAuth credentials is strongly recommended for production deployments.

## YouTube Sign-In

The `/login` page uses Google's device authorization flow:

1. Start the app and open `/login`.
2. VixMusic requests a verification code.
3. Open the displayed Google verification URL.
4. Enter the code and approve access.
5. VixMusic stores the encrypted session in an HTTP-only cookie.

To configure sign-in with your own Google OAuth app, create a desktop or TV-device OAuth client in Google Cloud Console and provide `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`.

## Local Data and Privacy

VixMusic stores supported personal data in the browser:

- Liked tracks: `at_liked`
- Listening history: `at_history`
- Local playlists: `at_playlists`
- Audio and EQ preferences
- Last.fm API and session credentials

Local storage can be cleared from the browser's site-data settings. YouTube OAuth session tokens are encrypted and stored in an HTTP-only cookie; the code never requests or stores the user's Google password directly.

Last.fm credentials are stored locally in the browser and are used only for Last.fm scrobbling requests.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js in development mode with webpack. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production server. |
| `npm run lint` | Run ESLint. |

Other repository scripts under `scripts/` are diagnostic and integration helpers for InnerTube, PO tokens, stream behavior, and YouTube metadata.

## Main Routes

| Route | Purpose |
| --- | --- |
| `/` | Personalized YouTube Music home feed |
| `/explore` | Discovery and browse content |
| `/search` | Search for songs and music |
| `/charts` | Music charts |
| `/new-releases` | Newly released music |
| `/moods` | Moods and genre browsing |
| `/library` | Liked tracks, history, and local playlists |
| `/stats` | Local listening statistics |
| `/import` | Spotify playlist import |
| `/settings` | Audio settings and Last.fm configuration |
| `/login` | YouTube account sign-in |

## API Routes

The server-side API routes in `app/api/` handle authentication, YouTube Music requests, stream resolution, lyrics lookup, library access, Spotify import, and playback metadata.

Notable groups include:

- `/api/auth/*` - device login, session, and logout
- `/api/innertube/*` - browse, search, next, and player requests
- `/api/library/yt` - YouTube Music liked tracks and history
- `/api/stream` - audio stream resolution and Range proxying
- `/api/lyrics` - combined BetterLyrics, LRCLIB, and KuGou lookup
- `/api/spotify/import` - server-assisted Spotify embed parsing

## Deployment

VixMusic can be deployed to any Node.js hosting platform that supports Next.js 16.

For Vercel:

1. Import the GitHub repository.
2. Add the environment variables used by the deployment.
3. Set a strong, persistent `AUTH_SECRET`.
4. Configure your OAuth credentials and callback/domain settings.
5. Deploy with the existing `vercel.json` configuration.

The included Vercel configuration enables Next.js framework detection, sets route function durations, and adds common security headers.

## Production Notes

- Stream and InnerTube endpoints should be monitored because upstream YouTube behavior can change.
- Set a stable, private `AUTH_SECRET`; changing it invalidates encrypted sessions.
- Browser storage is device-local and is not a cloud backup.
- Use region-appropriate OAuth and YouTube API credentials.
- Spotify import depends on public embed metadata and may vary if Spotify changes its page format.

## Contributing

Contributions are welcome.

1. Create a focused branch.
2. Make a complete, minimal change.
3. Run `npm run lint`.
4. Run `npm run build`.
5. Open a pull request with the behavior, test coverage, and screenshots if the UI changed.

## Disclaimer

VixMusic is an independent project and is not affiliated with YouTube, YouTube Music, Google, Spotify, Last.fm, or any associated content providers. Respect applicable terms of service and copyright requirements when using the app.
