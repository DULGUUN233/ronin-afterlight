# Naruto vs. Sasuke / Afterlight

A standalone 2D Naruto fan fighting game with animated Naruto and Sasuke sprites. Open `index.html` in a modern browser, keeping the `assets` folder and `sprites.js` alongside it. No installation or build step required.

For a local server, run `python -m http.server 4173 --bind 127.0.0.1` from this folder and open http://127.0.0.1:4173.

## Controls

| Key | Action |
| --- | --- |
| A / D or left / right arrows | Move |
| W or up arrow | Jump |
| S or down arrow | Hold guard |
| J | Quick strike |
| K | Heavy attack |
| L | Rasengan burst (40 chakra) |
| Shift | Dash toward rival; briefly invulnerable |
| Escape | Pause / resume |
| Enter | Start / rematch / resume |

Play as Naruto and defeat Sasuke in 90 seconds. If time expires, the fighter with more health wins. Chakra regenerates and increases on successful attacks. Sasuke uses a lightning projectile. Touch controls appear on mobile. The game automatically pauses when the window loses focus. Sound is optional and initially off.

Character sprites come from Naruto Shippuden: Naruto vs. Sasuke (Nintendo DS), ripped by Neimad and hosted on Sprite Database. Full sources and attribution are in `assets/CREDITS.md`. The rooftop and chakra effects are drawn with Canvas 2D. All runtime assets are local; no external requests or dependencies are needed.

`python prepare-sprites.py` regenerates the transparent atlases and `sprites.js` from the original source sheets (requires Pillow). `node test.cjs` runs the combat and animation mapping checks. `browser-test.cjs` exercises the running game through an isolated Chrome debugging session on port 9224.


## Six-fighter / Usion version

The roster includes Naruto, Sasuke, Sakura, Kakashi, Itachi, and Rock Lee. Select your own fighter and CPU opponent in local practice. In Usion multiplayer each participant locks in their own fighter; both must confirm before the host starts. Mirror matches are supported. The host reports match results once.

Mobile: the left joystick moves; up jumps and down guards. Four right-side buttons trigger strike, heavy, dash, and jutsu. Multiple touches work together. Portrait puts controls below the arena; landscape overlays them at the lower corners.

`python build-usion.py` creates **dist/usion/index.html**, a self-contained HTML with six sprite atlases and portraits embedded. Upload through Usion AI Creator's publish flow; the platform injects its SDK. `usion-service.json` contains the two-player platform-relay registration settings. The local preview runs CPU practice without the SDK.

The adapter registers room, player, action, realtime, and reconnect handlers, including solo-to-room promotion. The first platform player simulates combat. Guest inputs are validated against the roster, numbered, and acknowledged. State is sent at 20 Hz. Lost heartbeats or disconnected/backgrounded hosts suspend play. Checkpoints and local saves support rejoin; no host migration is attempted.

Validation: `node test.cjs`, `node browser-test.cjs`, and `node tests/multiplayer.cjs`. Browser tests expect isolated Chrome debugging on localhost:9224 and the game server on localhost:4173. The multiplayer test uses a **test-only Usion SDK transport double** in two browser windows, with 150 ms delay and 10% packet loss. It does not prove production deployment or real phone-to-phone connectivity. This version has **not been published or registered on Usion**.
