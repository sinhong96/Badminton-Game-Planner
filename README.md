# 🏸 Badminton Game Planner

A simple, self-contained web app for organizing casual badminton sessions — add players, auto-generate fair doubles matchups across multiple courts, track scores, and see rankings.

**Live app:** [badminton-game-planner.vercel.app](https://badminton-game-planner.vercel.app/)

## Features

- Add/edit/remove players with skill levels
- Auto-generate balanced doubles matchups across multiple games and courts
- Court-style match cards with a net divider — winning side is highlighted
- Score tracking and a rankings table
- Mobile-friendly (works great as an "Add to Home Screen" app on iPhone)

## How to use

**1. Add your players** on the Players tab — name, sex, and skill level (1.0–7.0).

<img src="screenshots/players-empty.png" width="360" alt="Empty players tab"> <img src="screenshots/players-list.png" width="360" alt="Players list with 6 players added">

**2. Go to Setup** and choose the number of games and courts, then tap **Generate Matches**. The app builds a fair doubles schedule and shows each match as a mini court — two players above the net, two below.

<img src="screenshots/match-schedule.png" width="360" alt="Generated match schedule with net-split court cards">

**3. Tap a match card** to enter the score. The winning side is highlighted in green, right on the side of the court that actually won.

<img src="screenshots/scored-match-card.png" width="360" alt="Scored match card with winning side highlighted in green">

**4. Check the Rankings tab** to see who's leading based on wins and points.

<img src="screenshots/rankings.png" width="360" alt="Rankings table">

## Usage (local)

Just open `index.html` in a browser — no build step, no install, no dependencies. All data is stored locally in your browser.

## Project structure

- `index.html` — the app (HTML, CSS, and JS all in one file)
- `legacy/` — an earlier version of the app, kept for reference
- `screenshots/` — images used in this README
