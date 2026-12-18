# MoveMind: demonstration checklist

## Before the presentation (do once, with mouse/keyboard)

- [ ] `cd backend && uvicorn app.main:app --port 8000`, then `cd frontend && npm run dev`
- [ ] Open `http://localhost:5173` in Chrome or Edge with internet on (MediaPipe models download at first start)
- [ ] Allow the camera when the browser asks (the one grown-up step; remembered afterwards)
- [ ] Good light, plain background, stand about 1–1.5 m from the webcam with your upper body in view
- [ ] Bluetooth on. Pick the device you will use and check it appears in a scan. If it needs pairing, pair it in Windows settings now
- [ ] Fallback: have **Demo (no hardware)** mode ready in the Player panel in case the real device is not seen
- [ ] Put the mouse and keyboard away from here on

## Live demo (hands only, about 5 minutes)

1. [ ] **Home → Let's Play!** with point-and-hold. Point out the yellow cursor and the purple ring filling
2. [ ] **Camera setup:** hand-detected status, **Test My Movement**, **Start Learning** unlocks
3. [ ] **Player:** pill → **Computer Bluetooth** → **📡 Scan** → hold on your device → **＋ New Fox**. UserID shown (`MM-XXXX`)
4. [ ] **Subject cards** show the player's level (🌱 Easy)
5. [ ] **Gameplay:** answer by holding; show green/red feedback and the star
6. [ ] **Next question by hand-hold** on **Next Question →**
7. [ ] **Pause → Keep Playing**
8. [ ] **Results:** score, stars, level message. Play a second great round to show **level up to Medium**
9. [ ] **Comfort panel:** change dwell time or bigger targets by hand
10. [ ] **Rationale page:** scroll with an open palm, then **🧪 Gesture Lab (dev)** to show live DollarPy scores and rejected movements, then **← Back**
11. [ ] **Reload the page:** the same device brings back the same player and their level (from SQLite)

## Say clearly

- Full per-requirement demo: `docs/TA_DEMO_GUIDE.md`. Body and object moves (swipes, circle) control the game; waves do not
- Chrome cannot open its Bluetooth chooser from a hand-hold (needs a trusted click), so Computer Bluetooth is the hands-free path
- DollarPy score is a similarity, not a probability. Real-webcam validation: 32/68 waves, 5/364 false accepts (one adult)
- Computer Bluetooth identifies a device by its advertising address; it does not pair. Phones with random addresses may not be recognised again
- Simulated tests (scripted hand in the browser) vs real tests (webcam recordings, real Bluetooth scan) are listed in README → Status

## Screenshots to capture as evidence

| # | Screen | What must be visible |
|---|---|---|
| 1 | Welcome | Hand cursor over **Let's Play!** with the dwell ring partly filled |
| 2 | Camera setup | Live preview with hand and body skeleton, "Hand detected", checklist ticked |
| 3 | Subject selection | Four cards with level badges and the player pill (avatar + name) |
| 4 | Gameplay, answering | Question, three answer cards, "Hold progress" |
| 5 | Gameplay, feedback | Green correct answer, star and **Next Question** with its dwell ring |
| 6 | Browser Bluetooth limit | The message after holding on **Find device…** ("Chrome only opens its Bluetooth chooser after a real click…") |
| 7 | Results | Score, stars, accuracy and the level-change card |
| 8 | Player panel, Computer Bluetooth | Scan results as cards and the linked player with UserID |
| 9 | Player panel, Demo mode | DEMO banner and demo devices (shows the hardware-free fallback) |
| 10 | Palm scrolling | Rationale page mid-scroll with the blue scroll indicator |
| 11 | Comfort settings | Dwell time / bigger targets controls |
| 12 | Gesture Lab | Recognised `wave_right` with score, and the movements table with rejected rows |
| 13 | Camera blocked | The grown-up help card (shows the documented physical-input limitation) |
| 14 | Terminal | `npm test` (60 passed), `python -m pytest` (58 passed), `npm run build` success |
| 15 | Backend docs | `http://localhost:8000/docs` listing `/api/ble/*` and `/api/players/*` (the WebSocket is not shown there) |
