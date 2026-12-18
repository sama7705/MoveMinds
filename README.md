# MoveMinds

Gesture-controlled learning app for children aged 6–10 and their teachers (CS484 HCI project).
The code and some identifiers still use the earlier spelling "MoveMind" (e.g. `movemind.db`, `MM-` user IDs). Built from the
`MoveMind — HCI Phase 1` Figma export and PDF frames.

## Quick start (clone and run)

Repository (private): https://github.com/sama7705/MoveMinds. You must be invited as a
collaborator to clone it (see `CONTRIBUTING.md`).

Requirements: **Git**, **Node.js 20+** (tested 22.17), **Python 3.11+** (tested 3.13), **Chrome or
Edge**, a **webcam**; optional Bluetooth adapter. Tested on Windows 11. The first start needs
internet (npm/pip packages and the MediaPipe models).

```powershell
git clone https://github.com/sama7705/MoveMinds.git
cd MoveMinds

# Terminal 1 - backend (http://localhost:8000)
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m tools.init_db            # optional: creates an empty database (no personal data)
uvicorn app.main:app --port 8000

# Terminal 2 - frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in Chrome or Edge and allow the camera. Add `?dev=1` for developer
mouse mode, or `?sim=1` for a simulated hand (no webcam needed).

- **Database:** SQLite at `backend/data/movemind.db`, created automatically and **never committed**.
  `python -m tools.init_db --reset` gives you a fresh empty one.
- **Settings:** see `backend/.env.example` and `frontend/.env.example` (all optional).
- **Models:** MediaPipe WASM is copied from `node_modules` on `npm run dev/build`; the hand and pose
  `.task` models download from Google at runtime. DollarPy templates are in
  `backend/app/gesture_templates/` (committed). Later features (YOLO etc.) list their model downloads
  in their own section.
- **Tests:** `cd backend && python -m pytest` and `cd frontend && npm test`.
- **Private data never in Git:** database, raw recordings (`backend/recordings/`), registered faces,
  experiment data, `.env` files, model weights (`*.pt`). See `.gitignore`.

### Demo accounts (anonymous, for demonstrations only)

```powershell
cd backend
$env:MOVEMIND_DB = "data/demo.db"           # keeps the demo apart from your real database
python -m tools.init_db --reset --demo
uvicorn app.main:app --port 8000            # same terminal, so MOVEMIND_DB applies
```

| User ID | Name | Role | PIN | Context |
|---|---|---|---|---|
| MM-ADM1 | Demo Admin | admin | 2468 | — |
| MM-TCH1 | Demo Teacher | teacher | 1357 | Teacher of Student A and B |
| MM-STDA | Student A 🦊 | student | — | Mint theme |
| MM-STDB | Student B 🐼 | student | — | Sun theme |

The PINs are demo values only. Create a real admin with
`python -m tools.init_db --admin "Name" --pin 1234` and choose your own PIN.
Teachers and admins sign in at `http://localhost:5173/teacher` (link on the home screen).

**Documentation map:** `INSTALL.md` (all dependencies, optional features) · `MANUAL_TESTING.md`
(real webcam / object / face / AR / experiment steps, verification levels) · `docs/TA_DEMO_GUIDE.md`
(demo per requirement) · `docs/TRACEABILITY.md` (requirement → code → test → evidence) ·
`docs/HEURISTIC_EVALUATION.md` · `evaluation/EXPERIMENT_PROTOCOL.md` · `MORNING_HANDOVER.md`
(what is done and what needs people).

See `CONTRIBUTING.md` for the branch workflow, `PROJECT_STATUS.md` for requirement status and
`docs/TASK_DISTRIBUTION.md` for who works on which branch and files.

## Overview

| Part | Technology | Where |
|---|---|---|
| Hand cursor, dwell selection, palm scroll | MediaPipe Hand Landmarker (21 points) in the browser | `frontend/src/gesture/` |
| Body skeleton | MediaPipe Pose Landmarker lite (33 points) | `frontend/src/gesture/MediaPipePoseTracker.ts` |
| Real-time stream to the server | WebSocket `/ws/gestures` (FastAPI + Pydantic) | `frontend/src/realtime/`, `backend/app/realtime.py` |
| Movement gestures (wave, circle) | DollarPy ($P recognizer) on shoulder-normalised wrist paths | `backend/app/trajectory.py`, `dollar.py`, `classifier.py` |
| Player identification | Bluetooth: Computer Bluetooth (Bleak), Web Bluetooth, or Demo | `frontend/src/bluetooth/`, `backend/app/ble.py` |
| Context-aware learning | Deterministic level rules per player and subject; SQLite through SQLAlchemy | `frontend/src/learning/`, `backend/app/progress.py` |
| Interaction techniques | Hand-hold, body moves (MediaPipe Pose + DollarPy), object moves (YOLO11n + tracker + DollarPy), one command dispatcher | `frontend/src/interaction/`, `backend/app/strokes.py`, `vision.py` |
| Face identification + mood helper | DeepFace (SFace embeddings; expression model), local only | `backend/app/face.py`, `frontend/src/face/` |
| Eye helper (gaze) | MediaPipe Face Landmarker iris points, 9-point calibration, 4 regions, heatmap | `frontend/src/gaze/`, `backend/tools/gaze_heatmap.py` |
| AR Shape Quest | Unity 2021.3 + Vuforia image target (separate app on a second laptop) | `ar/` |
| Evaluation | Anonymous experiment logging, Excel workbooks, repeated-measures ANOVA | `backend/app/experiment.py`, `evaluation/` |

**MediaPipe.** `@mediapipe/tasks-vision` runs in the browser on one shared camera stream. The WASM
files are copied from `node_modules` into `public/mediapipe` before `dev`/`build`. The two `.task`
models are downloaded at runtime from Google's MediaPipe storage, so the first start needs
internet; set `VITE_HAND_MODEL_URL` / `VITE_POSE_MODEL_URL` to self-host them. Landmarks are
smoothed with a One-Euro filter. The cursor, dwell and scroll run locally and never wait for the
network. In hand and body mode only landmark numbers are sent to the backend. Object mode sends
small 320 px frames, and face sign-in / the mood helper send single 480 px photos, **only to the
local backend** on this computer; nothing goes to an external service and nothing is stored except
face reference photos registered with consent.

**Requirements:** Node.js 20+ (tested with 22.17), Python 3.11+ (tested with 3.13), Chrome or Edge,
a webcam, and optionally a Bluetooth adapter. Tested on Windows 11.

## Run

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173  (add ?dev=1 for developer mouse mode)
npm test             # unit tests (Vitest)
npm run build        # production build in dist/ (npm run preview serves it)
```

Start the backend first (below) for the full experience. Both run on the same PC.

Backend (optional; adds the gesture socket, SQLite progress and Computer Bluetooth):

```bash
cd backend
pip install -r requirements.txt   # fastapi, dollarpy, sqlalchemy, bleak
uvicorn app.main:app --port 8000
python -m pytest                  # backend tests
```

Use Chrome or Edge on the same Windows PC as the backend. `npm run build` makes a production build;
it talks to a backend only when `VITE_API_URL` is set.

In development the frontend connects to `ws://localhost:8000/ws/gestures` automatically. For other
setups, set `VITE_WS_URL` (or `VITE_API_URL`, which also POSTs finished sessions to `/api/sessions`)
in `frontend/.env.local`. Allowed browser origins come from `MOVEMIND_ORIGINS` (comma-separated).
The app works fully without the backend.

## Real-time gesture channel (WebSocket)

```
camera → hand + body trackers → LandmarkFeed ──► LandmarkStreamer ──► GestureSocket ══ ws ══► FastAPI /ws/gestures
           (all in the browser)        │          (~15 fps sample,     (hello, frames,          ├ validates (Pydantic)
                                       │           200 ms batches)      events, ping)           ├ per-session frame window
                                       ▼                              ◄══ ack/pong/error/gesture/movement ══ ┘ classifiers
                       cursor, dwell, palm scroll                                          (DollarPy + rule.raise_hand)
                       (never wait for the network)
```

- One socket per game round (`useRealtimeSession` in GameplayPage), with a fresh session ID. The
  server rejects frames whose `sessionId` does not match the connection's `hello`.
- Messages carry compact landmark arrays only (21 × [x,y,z] hand, 33 × [x,y,z,visibility] body,
  4 decimals, about 2 KB per frame). No camera images are sent, and the schema rejects extra fields.
- Heartbeat: ping every 5 s; the client reconnects after 15 s of silence, and the server closes
  idle sockets after 20 s. Reconnection uses exponential backoff (1 s to 8 s, with jitter) and the
  same session ID.
- While offline, landmark frames are dropped, not queued. Up to 20 app events
  (`question.shown`, `answer`) are held and sent once the session is welcomed.
- Backend gesture events reach the app through `useGestureEvents(cb)` and appear in the dev
  diagnostics panel. Each event has a `score`: DollarPy similarity in 0–1, or `null` for rules.

## Movement classification (DollarPy)

DollarPy 0.1.1 implements the **$P point-cloud recognizer**, not $1. It ignores stroke order and
direction and does not rotate strokes. Its score is `max((2 − distance) / 2, 0)`, a similarity, not
a probability.

Pipeline, per session and per wrist (`backend/app/trajectory.py`, `dollar.py`, `classifier.py`):

1. Only fresh body frames are used. The wrist (15/16) is expressed relative to the shoulder
   midpoint, divided by shoulder width, so distance to the camera does not matter. Frames with
   visibility under 0.5 are skipped.
2. Segmentation: a movement starts above 1.0 shoulder-widths/s. It ends after 300 ms below
   0.5 sw/s, after 400 ms with the wrist lost, or at 2.5 s (it is then split and marked continued).
3. Still ends are trimmed and the path is smoothed. Movements shorter than 350 ms or 0.8 sw are
   ignored.
4. `dollarpy.Recognizer` runs once per class (`wave`, `circle`, `reject.vertical`), with 32
   resampled points.
5. Accept only if: best class is not `reject.*`, score ≥ `min_score`, margin over the runner-up
   ≥ `min_margin`, and a wave has ≥ 2 horizontal direction reversals (so one swipe is not a wave).
6. Duplicate suppression: a split continuous movement emits once, then a 1.5 s refractory applies
   per hand.

| Gesture | Source |
|---|---|
| `wave_left` / `wave_right` | DollarPy `wave`, named by **which hand** waved ($P cannot see direction) |
| `draw_circle` | DollarPy `circle`, either hand, either direction |
| `raise_hand` | `rule.raise_hand` posture rule (wrist above shoulder), not DollarPy |

Every segment also produces a `movement` message: recognised, rejected, suppressed or ignored,
with the reason. These show in the diagnostics panel and in the developer page `/dev/gestures`.

**Templates** (`backend/app/gesture_templates/templates.json`): 29 in total. **13 are real webcam
recordings** of one adult (10 wave, 3 circle; listed in `real_selection.json`). **16 are synthetic**
(6 wave, 6 circle, 4 reject.vertical), made by `tools/make_templates.py`. Each template records its
`source`. The synthetic-only originals are kept as `templates.synthetic.json`.

**Thresholds** (`calibration.json`): min_score 0.42, min_margin 0.15, with at least 2 reversals for a
wave. They were chosen on held-out **real** validation recordings (`recordings/val_real`, disjoint
from the template files):

| Real webcam validation (one adult) | Result |
|---|---|
| Right-hand waves recognised | 32 / 68 (47%) |
| Non-gesture movements wrongly accepted | 5 / 364 (all as `wave_left`) |
| Circles | 0 / 3 recognised |
| Left-hand waves | 1 example only, cannot be judged |

These numbers are not accuracy on children. DollarPy results are shown in the Gesture Lab only; they do
not control the student app.

To record real templates:

```bash
MOVEMIND_RECORD_DIR=recordings uvicorn app.main:app --port 8000   # every segment saved as JSON
python -m tools.add_template recordings/<file>.json --label wave  # stored with source "recorded"
python -m tools.calibrate                                         # re-tune thresholds
```

`python -m tools.make_templates` regenerates the synthetic set and keeps recorded templates.

## Player identification (Bluetooth)

The **👤 Player** pill in the header opens *Player & device*.

- **Pairing:** a grown-up clicks **Find device…**, which opens Chrome's own Bluetooth chooser
  (`requestDevice({ acceptAllDevices: true })`), and picks a BLE device. This is the only control
  that needs a physical click: browsers open the chooser only after a real click, tap or key, and
  a hand-hold cannot do it. The app explains this if someone tries with a hand-hold.
- **Linking:** an unlinked device is given to an existing player, or to a new player picked from
  an animal avatar. A new player gets a generated UserID (`MM-XXXX`). Device-to-player links and
  profiles (UserID, name, avatar, last seen, games played) are stored in this browser's
  localStorage. Devices are matched by `device.id`, an opaque per-site ID, not the MAC address.
- **Recognition:** when a linked device connects, its player loads. The player's UserID is
  attached to the `/ws/gestures` session context and to `POST /api/sessions` (`userId`).
- **Reconnecting after a reload:** Chrome reconnects silently only when
  `navigator.bluetooth.getDevices()` exists (behind
  `chrome://flags/#enable-web-bluetooth-new-permissions-backend`). Otherwise the grown-up picks
  the same device again and the player loads automatically.
- **Drops:** a dropped link is retried 3 times (1, 2, 4 s) with the player kept. After that,
  **↻ Reconnect** (a hand-hold) retries without the chooser.
- **Errors:** unsupported browser, insecure page, Bluetooth off, policy block, cancelled
  chooser, denied permission and connection failures each get a plain-language message.
- **Computer Bluetooth (hands-free):** the backend scans with [Bleak](https://github.com/hbldh/bleak)
  (`backend/app/ble.py`: `GET /api/ble/status`, `POST /api/ble/scan`, `POST /api/ble/seen`).
  Hold a hand on **📡 Scan for devices**. Nearby advertising devices appear as hand-hold cards
  (name or "Unnamed device", signal in dBm). Hold on one, then on a player, to link it
  (key `bleak:<address>`). On later visits a linked device is recognised automatically when its
  address is seen advertising, and that player's progress loads from SQLite. The scan only listens:
  nothing is paired and no OS security is bypassed. Limits: a device that only advertises after
  pairing must be paired once in Windows Bluetooth settings (physical step, done before the
  demo); phones and many wearables randomise their address, so they may not be recognised again;
  identification is presence only (no GATT connection, no battery, and no automatic drop detection).
- **Demo (no hardware)** is a clearly labelled mode with three simulated devices and
  *Switch off / on* to test disconnection. It never touches the radio.

Code: `src/bluetooth/` (adapter interface, Web Bluetooth adapter, demo adapter, player store,
controller) and `src/components/PlayerPanel.tsx`.

## Context-aware learning

**Context:** the player (from their Bluetooth UserID, or **Guest** when no device is
connected), the subject, the player's level and last rounds in that subject, and their comfort
settings. Comfort settings are saved with the player and restored when their device connects.

**Rules** (`src/learning/rules.ts`) are deterministic. There is no trained model. Each subject has
its own level: 🌱 Easy, 🌿 Medium or 🌳 Hard, and new players start at Easy.

| Round result | Effect |
|---|---|
| 4–5 correct ("great") twice in a row | One level harder |
| 0–2 correct ("tough") twice in a row | One level easier |
| 3 correct | Stay; both streaks reset |

Each round's five questions come from the player's level (8 per level per subject in
`questions.json`), and the 10 most recently answered questions are avoided when possible. The
level shows on the subject cards and during play. The results screen says why the level changed
(or didn't).

**Storage:**
- **Backend running:** SQLite through SQLAlchemy (`backend/app/progress.py`, file
  `backend/data/movemind.db`, or `MOVEMIND_DB`). It has three tables: `players`,
  `subject_progress` and `game_rounds`. Endpoints: `GET/PUT /api/players/{userId}` and
  `POST /api/players/{userId}/rounds`. The rules run in the app and the server stores the
  results; for each subject, the newest state wins.
- **Offline copy:** a copy per UserID stays in localStorage, so the app keeps working without the
  backend.
- **Guest progress:** kept in sessionStorage (this tab only) and never uploaded.

## Roles, teacher and admin interfaces (Phase 2)

Three roles: **student** (gestures only), **teacher** and **admin** (mouse and keyboard, PIN sign-in).
Unknown users never get privileges: anyone without a profile is a student, and only an admin can
make someone a teacher or admin. Face identification (later milestone) will never be enough on its own
to open these pages.

**Stored per student (backend `app/context.py`, SQLite):** role, teacher, guardian consent, theme,
comfort preferences, assigned subjects, a level fixed by the teacher (or adaptive), and the teacher's
own questions. The student app reads it from `GET /api/context/{userId}` and it changes what the
child sees:

- only the assigned subjects are shown, with a "Your teacher chose these activities" banner;
- the teacher's questions come first in the round, marked "📝 From your teacher";
- a fixed level overrides the adaptive level ("set by teacher");
- the theme colours and comfort settings (dwell time, large targets, sounds) are applied.

A student with no assignments sees every subject at their adaptive level.

| Page | Who | What |
|---|---|---|
| `/teacher` | teacher, admin | Students (progress, preferences, "Open student view"), My questions (create, edit, delete), Assignments (assign a question or a whole subject, fixed or adaptive level, pause, unassign) |
| `/admin` | admin | Register users (guardian consent required for students), change role/teacher/PIN, delete, school settings (name, allow Guest play) |
| Player panel → class list | students | Pick your own name from the class list (alternative to Bluetooth) |

**API (all under `/api`):** `auth/login|logout|me`, `users`, `teacher/students`,
`teacher/students/{id}/preferences`, `content`, `assignments`, `settings`, `class`, `staff`,
`context/{id}`. PINs are stored as salted PBKDF2 hashes; sign-in tokens live only in server memory, so
staff sign in again after a server restart.

### Context CRUD demonstration (14 steps)

With the demo database: sign in as Demo Teacher → My questions: create a question (Shape Quest) →
Assignments: assign it to Student A → assign Math Adventures at fixed Hard to Student B → Students:
"Open student view →" for Student A → Let's Play: only Shape Quest, Mint theme, first question is the
teacher's → Player panel: stop playing as A, choose Student B → only Math at Hard, Sun theme, no
teacher question → edit the question in My questions → Student A sees the new version, Student B
unchanged → Assignments: Unassign → restart backend and frontend → the changes are still there.
Automated version: `backend/tests/test_context.py::test_full_crud_scenario`.

## Interaction model

The student experience is camera-only. The one exception is the browser's camera permission
prompt, which a grown-up answers once; the app never fakes or bypasses it. The camera starts on
its own when the app loads.

| Hand shape | What it does |
|---|---|
| ☝️ Point (index finger out) | The fingertip moves the yellow hand cursor. Hold still on a button until the purple ring fills to choose it. |
| 🖐️ Open palm, held still for ~0.4 s | The blue ring fills and scroll mode turns on. Moving the hand up scrolls the page down and moving it down scrolls up, like dragging paper. The nearest scrollable box under the cursor scrolls (e.g. the Comfort list); otherwise the page does. Selection is off while scrolling. |
| ✊ Fist, back to pointing, or hand out of view | Scrolling stops immediately. |

There are no scroll buttons. `src/gesture/PalmScroller.ts` (with `handPose.ts`) is the single
scrolling mechanism for every page. Its tuning lives in `GESTURE.scroll` in `src/config.ts`: hold
time, steady radius, gain, dead zone and speed cap. A short "How to scroll" tip appears on long
pages until the child has scrolled once.

Development only (stripped from production builds):
- `?dev=1` or Ctrl+Shift+D: mouse moves the cursor and clicks work.
- `?sim=1`: a simulated hand and body driven from the console through `window.__movemindSim`.
- `?participant=P01`: anonymous experiment logging (`evaluation/EXPERIMENT_PROTOCOL.md`).
- `?diag=1` or Ctrl+Shift+L: diagnostics panel with live hand (21) and body (33) landmarks,
  frame rate and inference times. The raw per-frame feed is on `window.__movemindFeed`.
- `/dev/gestures`: reachable by hand-hold from the HCI Design Rationale page (**🧪 Gesture Lab
  (dev)**), with hand-hold **← Back** and **⌂ Home**; the camera keeps running. Gesture lab with the live skeleton, recognised gestures (score, distance,
  duration) and every rejected movement.

Body tracking: MediaPipe Pose Landmarker (lite) runs on the same analysis video as the hand
model. It is throttled to about 15 Hz, while the hand model runs every frame. The skeleton is
drawn on both camera previews; points below 0.5 visibility are skipped. Every analysed frame (raw
hand + body landmarks) is published on `LandmarkFeed` (`useGesture().feed`), ready for future
movement classification or streaming. A body-model failure never affects hand control.

### Gestures in the game

Three interaction techniques, chosen in Comfort → "How do you want to play?" (or `?technique=`):

| Technique | Input | Recognition |
|---|---|---|
| ✋ Hand hold (default) | Point and hold on a button; open palm to scroll | MediaPipe Hands + dwell |
| 🧍 Body moves | Arm swipes and circles | MediaPipe Pose → wrist trajectory → DollarPy ($P) shape + direction from the ordered points |
| ⚽ Object moves | Swipes and circles with a ball, fruit, cup or bottle | YOLO11n + centroid tracker → object trajectory → the same DollarPy recognizer |

Body and object moves share one vocabulary and one dispatcher (`src/interaction/commands.ts`):
👈/👉 swipe = highlight the previous/next card or answer, 👆 swipe up = open / choose / next,
🔄 circle = repeat the question, 👇 swipe down = scroll. Hand-hold keeps working in every mode.
A movement the recognizer cannot read shows "I didn't catch that…" (heuristic evaluation H-02).
Waves are recognised but not mapped to an action. Real-webcam testing of body and object moves is
still to be done (`MANUAL_TESTING.md` §1–§2).

### Camera recovery

A missing, busy or stopped camera is retried automatically every 3 s and whenever a camera is
plugged in, because hand control is not available while the camera is off. A denied permission
resumes on its own once a grown-up allows it in the browser.

## Demonstration guide

The full guide per assessment requirement is `docs/TA_DEMO_GUIDE.md`. Short version for the base app:

1. Start the backend and `npm run dev`, then open `http://localhost:5173` in Chrome/Edge and allow
   the camera once (grown-up step).
2. **Player:** hold on the player pill → **Computer Bluetooth** → **📡 Scan for devices** → hold on a
   device card → hold on **＋ New Fox** (or an existing player). The pill shows the player. Reload:
   the player comes back with no input if the device is still advertising with the same address.
   Without hardware, choose **Demo (no hardware)** and use the demo wristbands instead.
3. **Play:** **Let's Play!** → **Test My Movement** → **Start Learning** → a subject. Answer by
   pointing and holding; go on by holding **Next Question**.
4. **Adaptive level:** two rounds of 4–5 correct move that subject up a level; the results screen says why.
5. **Scroll:** open the HCI rationale page from the home screen and scroll with an open palm.
6. **Gesture Lab:** on the rationale page hold **🧪 Gesture Lab (dev)** (development only) to see
   recognised and rejected movements live; **← Back** returns.

## Known limitations (physical input)

- The browser's first camera permission prompt, and unblocking a denied camera, need a grown-up's
  mouse, touch or keyboard. Browsers do not let a page answer them.
- **Browser Bluetooth** mode: **Find device…** opens Chrome's chooser, which needs a real click.
  Use **Computer Bluetooth** mode for hands-free use.
- Devices that require OS pairing must be paired in Windows settings beforehand.
- Opening developer mode (`?dev=1`, keyboard shortcuts) is for developers, not part of the app.

## Troubleshooting

| Problem | Fix |
|---|---|
| `npm run dev` fails copying MediaPipe | Run `npm install` first (the WASM files come from `node_modules/@mediapipe/tasks-vision`) |
| Camera "in use" / black preview | Close other apps using the webcam (Teams, Zoom, Camera); the app retries every 3 s |
| Camera blocked | Click the camera icon in the address bar → Allow, then reload (grown-up step) |
| Hand not detected | More light, hand 40–80 cm from the camera, plain background |
| App says the server is offline | Start the backend on port 8000; check `http://localhost:8000/api/health` |
| CORS / WebSocket refused on another port or host | Set `MOVEMIND_ORIGINS` for the backend and `VITE_API_URL` / `VITE_WS_URL` for the frontend |
| `pip install bleak` fails | Bluetooth is optional; the API starts without it (Demo mode still works) |
| Port already in use | `uvicorn app.main:app --port 8001` and set `VITE_API_URL=http://localhost:8001`, `VITE_WS_URL=ws://localhost:8001/ws/gestures` |
| Database errors after pulling a schema change | Stop the backend, `python -m tools.init_db --reset` (deletes local progress) |
| `.venv\Scripts\activate` is blocked ("running scripts is disabled") | Once per user: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or skip activation and use `.venv\Scripts\python -m uvicorn app.main:app --port 8000` |
| `python` opens the Microsoft Store | Install Python from python.org and tick "Add python.exe to PATH", or use `py -3` instead of `python` |
| `npm` is not recognised | Install Node.js 20+ (LTS) from nodejs.org, then open a new terminal |
| Student app shows nobody / an old student after switching databases | Hold the Player pill → "Stop playing as this student"; a student the server no longer knows is cleared automatically |

## Structure

```
frontend/src
  gesture/      MediaPipe hand + pose trackers, DwellEngine, PalmScroller, OneEuroFilter, simulated hand (?sim=1)
  camera/       one shared getUserMedia stream, child/parent-friendly errors, automatic retry
  settings/     Comfort settings (dwell time, bigger targets, sounds, mirror, smoothing, dev mode)
  game/         five-question session, scoring
  learning/     context-aware level rules, per-player progress, LearningContext
  bluetooth/    adapters (Computer/Bleak, Web Bluetooth, Demo), player store, controller
  realtime/     GestureSocket, LandmarkStreamer, RealtimeContext (WebSocket client)
  data/         questions.json (shared with backend) + categories
  components/   DwellButton, HandCursor, CameraPreview, PlayerPanel, ComfortPanel…
  pages/        Welcome, CameraSetup, Category, Gameplay, Results, Rationale, GestureLab (dev only)
backend/app     FastAPI: main (health, questions, sessions), realtime (/ws/gestures), trajectory + dollar +
                classifier (DollarPy), progress (SQLite), ble (Bleak), gesture_templates/
backend/tools   template generator, add_template, calibrate, real_eval, download_models, gaze_heatmap
frontend/src/interaction  technique store, command dispatcher, gesture feedback
frontend/src/vision       object technique client (/ws/vision)
frontend/src/face, gaze   face sign-in, mood helper, eye helper
frontend/src/experiment   anonymous experiment logging (?participant=P01)
backend/app     … strokes (shared DollarPy recognizer), vision (YOLO), face, experiment
evaluation/     workbooks, ANOVA, log summariser, experiment protocol
ar/             Unity + Vuforia AR project for the second laptop (start with ar/README.md)
backend/tests   pytest suite
backend/recordings  real webcam wrist trajectories (numbers only, no images) used for templates/validation;
                    private, not in Git (tools/real_eval.py needs your own recordings)
```

## Status

Requirement status, evidence and test counts are kept in **`PROJECT_STATUS.md`** (single source of
truth) and the traceability matrix in `docs/TRACEABILITY.md`. Verification levels (implemented /
simulated-tested / physically verified / unverified) are explained in `MANUAL_TESTING.md`.

Historical real-webcam result kept for reference (DollarPy hand-wave templates, one adult, held-out
recordings): 32/68 right waves recognised, 5/364 false accepts, circles 0/3. Waves are not mapped to
any action in the game.
