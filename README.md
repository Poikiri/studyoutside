# Study Outside

A little background companion for study sessions: it times how long you've
been working, chimes on an interval (church bells by default), matches an
ambient soundscape to the weather where you are, and can pop up your own
motivational messages.

## Running it

```bash
npm start
```

This launches:
- A sun icon in the menu bar (macOS) showing elapsed time, with a menu for
  pause/resume/reset/settings/quit.
- A small round speaker widget (bottom-right corner by default, draggable,
  right-click for quick actions, double-click to open Settings) that mutes
  or unmutes **ambient sound only** — chimes and system sound are unaffected.
- A Settings window (menu bar → Settings…) for chime sound/interval/volume,
  ambient sound mode (auto-by-weather or manual) and volume, motivational
  message list/interval, widget position, and launch-at-login.

## How it's built

- **Electron**, plain JS/HTML/CSS — no framework, no build step.
- **All sound is synthesized at runtime** with the Web Audio API
  (`src/renderer/shared/audio-engine.js`) — noise generators, filters, and
  additive-synthesis bells. Nothing is downloaded or bundled, so there's
  nothing to license.
- **Weather**: [Open-Meteo](https://open-meteo.com) (free, no API key).
  Location comes from the OS (`navigator.geolocation`, if you grant
  permission) or falls back to a coarse IP-based lookup via
  [ipwho.is](https://ipwho.is) — also free, no key.
- **Settings** persist to a JSON file in Electron's per-app data directory
  (`~/Library/Application Support/studyoutside/settings.json` on macOS).

### Weather → soundscape mapping

| Condition | Soundscape |
|---|---|
| Clear, daytime | Gurgling stream + birdsong |
| Clear, nighttime | Night crickets |
| Partly cloudy / breezy overcast | Wind through leaves |
| Overcast, calm | Soft breeze |
| Fog | Misty hush |
| Drizzle | Light drizzle |
| Rain / rain showers | Steady rain |
| Snow | Snowy hush |
| Thunderstorm | Rain + distant thunder rumbles |

## Known limitations

- **Precise OS location on macOS requires a signed, packaged app.** Running
  from source (`npm start`) with an unsigned dev build of Electron usually
  can't get a macOS location permission prompt — it will silently fail and
  fall back to the IP-based location instead, which is city-level accuracy.
  This resolves itself once the app is packaged and signed (e.g. with
  `electron-builder`), which isn't set up yet.
- No packaging/auto-update yet — right now it only runs via `npm start`.
- Windows/Linux tray icons aren't platform-tested; the menu-bar title trick
  (icon + elapsed-time text) is macOS-only, so Windows/Linux show the elapsed
  time in the tray tooltip and context menu instead.
