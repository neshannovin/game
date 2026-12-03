# TIDEBREAK — Archipelago Defense

A real-time naval defense and conquest game for Android. Defend your islands, hunt enemy fleets with drones, interceptors and cruise missiles, capture enemy fortresses, and unleash the **Tidebreak**, a tsunami shockwave that turns the ocean against your enemies.

- 🌊 A WebGL ocean shader that reacts to combat: explosions light the water and shockwaves physically ripple the surface
- 💥 A layered effects system: fireballs, sparks, burning debris, water columns, sinking wrecks, Kelvin wakes
- 🎯 6 weapons + the Tidebreak ultimate, 7 enemy classes including the LEVIATHAN boss
- 🏝️ 8 campaign sectors with day / dusk / night / storm conditions and islands you can capture
- 🔧 8 upgrade tracks, a salvage economy, chain-combo scoring, 3-star ratings
- 🔊 100% procedural graphics and audio: **no asset files**, runs offline, under 200 KB of code

![Ocean shader — day, dusk, night, storm](docs/previews/ocean-shader-moods.jpg)

*Real frames of the game's ocean shader (rendered offscreen with `tools/render_ocean.py`) in four mission moods. Islands, ships and effects are drawn on top during play.*

See **[docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)** for the full design.

## Play it right now (no install)

```bash
npx http-server www -p 8080     # or: python3 -m http.server -d www 8080
```
Open `http://localhost:8080` and play with mouse or touch. Keys: `1–6` weapons, `Space` = Tidebreak, `P` = pause.

## Build the Android APK

Requirements: Node 18+, JDK 17, Android Studio (or just the Android SDK).

```bash
npm install
npm run android:add      # generates android/ and sets landscape + immersive fullscreen
npm run android:build    # → android/app/build/outputs/apk/debug/app-debug.apk
```
To get a signed release for Google Play: `npm run android:open`, then *Build → Generate Signed Bundle (AAB)* in Android Studio.

## Publish on GitHub (recommended)

1. Create an empty repo at https://github.com/new (for example `tidebreak`).
2. In this folder:
   ```bash
   git init && git add . && git commit -m "TIDEBREAK v1.0"
   git branch -M main
   git remote add origin https://github.com/<you>/tidebreak.git
   git push -u origin main
   ```
3. **Automatic APK builds:** the `Build Android APK` workflow runs on every push. Download the APK from the *Actions → run → Artifacts* section. If you push a tag (`git tag v1.0.0 && git push --tags`), the APK is attached to a GitHub Release.
4. **Playable web link:** in *Settings → Pages*, set *Source* to **GitHub Actions**. The game will then be live at `https://<you>.github.io/tidebreak/`. On Android Chrome, use *Add to Home screen* to install it as a fullscreen app that works offline.

## Project structure

```
www/                 the game (also the Android web bundle)
  index.html         screens + HUD
  css/style.css      glass UI
  js/data.js         ALL balance data: weapons, enemies, upgrades, sectors
  js/ocean.js        WebGL ocean shader
  js/game.js         engine: simulation, AI, combat, particles, rendering
  js/audio.js        procedural WebAudio sound
  js/main.js         UI controller, input, campaign map, armory
docs/GAME_DESIGN.md  design document
tools/smoke-test.js  headless bot that plays every sector (CI test + balance check)
tools/render_ocean.py  offscreen shader compile + preview render (Mesa EGL)
tools/android-config.js  Android landscape/immersive configuration
.github/workflows/   APK build + GitHub Pages deploy
```

## Tuning

All numbers live in `www/js/data.js`. After a change, run `node tools/smoke-test.js` to see whether a bot can still win each sector, how long each fight lasts, and the HQ health left at the end.

## License

MIT © XOPERT
