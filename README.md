<div align="center">

# 🕹️ Pong.az

### Classic Pong in a glowing HD arena — glossy paddles, light trails, sparks and a predictive AI opponent

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)]()
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)]()
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)]()
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[**▶ Live Demo**](https://goshgarhasanov.github.io/pong.az/)

</div>

---

## Overview

**Pong.az** is the arcade classic in a lit, glossy arena: an ice-blue table with moving spotlights, glowing paddles and ball trails, impact shockwaves and confetti. Fonts: *Racing Sans One*, *Russo One* and *Exo 2*. Built with **pure HTML, CSS and vanilla JavaScript** — no frameworks, no build step. Installable as a PWA.

<p align="center">
  <img src="assets/screenshots/01-menu.png" width="49%" alt="Main menu" />
  <img src="assets/screenshots/03-play.png" width="49%" alt="In game" />
  <img src="assets/screenshots/02-settings.png" width="49%" alt="Settings" />
  <img src="assets/screenshots/05-win.png" width="49%" alt="Victory screen" />
</p>

## Features

- 🤖 **Predictive AI** — uses alpha-beta-style trajectory prediction to anticipate the ball, not just chase it.
- ✨ **Juicy game feel** — particle sparks on impact and screen-shake on scoring.
- 🔊 **Web Audio sound** — synthesized effects, no audio files needed.
- ✨ **HD arena design** — glossy 3D-shaded paddles, glowing ball trail, shockwaves, sparks, confetti, custom icon set.
- 👥 **Two-player mode** on one device — keyboard (A/D vs ←/→) or split-screen touch.
- 📱 **PWA** — installable and offline-capable (`manifest.webmanifest`).

## Tech Stack

Pure **HTML5 Canvas + CSS3 + vanilla JavaScript** with the **Web Audio API**. Zero dependencies.

## Run Locally

```bash
git clone https://github.com/goshgarhasanov/pong.az.git
cd pong.az
python3 -m http.server 8000   # → http://localhost:8000
```

## Controls

| Action | Keys |
|---|---|
| Move paddle | `A` `D` or `←` `→`, mouse drag, touch |
| Two players | Player 1: `A` `D` · Player 2: `←` `→` |
| Start / pause | `Space` or `P` (`Esc` pauses) |
| Sound on/off | `M` |

First to the target score (5 / 7 / 11 / 21) wins.

## License

[MIT](LICENSE) © Goshgar Hasanzadeh

---

## ☕ Support

If this project is useful to you, you can support me with a coffee — thank you!

**[☕ kofe.al/goshgarhasanov](https://kofe.al/goshgarhasanov)**
