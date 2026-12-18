# MoveMinds: Manual Testing Guide (real webcam, real objects, real people)

Everything below **must be done by the team with real hardware and consenting people**. Nothing
in this file has been done yet: every "Result" box is empty on purpose. Fill each box only with
what you actually observed, and save the evidence named in each section.

## Verification levels used in this project

| Level | Meaning |
|---|---|
| **Implemented** | Code exists and type-checks/compiles |
| **Simulated-tested** | Automated tests and/or a browser run with simulated input (scripted hand/body, a drawn object or a public sample photo as the camera frame) |
| **Physically verified** | Done with a real webcam / real object / real person / real phone, with evidence saved |
| **Unverified** | Not run at all |

| Feature | Implemented | Simulated-tested | Physically verified | Section |
|---|---|---|---|---|
| Hand-hold (dwell) interface, context CRUD | ✓ | ✓ | Partly (earlier informal webcam use; no formal record) | — |
| Skeleton technique: MediaPipe Pose + DollarPy | ✓ | ✓ (scripted body) | ✗ | §1 |
| Object technique: YOLO11n + tracking + DollarPy | ✓ | ✓ (drawn disc video through the real YOLO model) | ✗ | §2 |
| Face identification (known/unknown) + registration | ✓ | ✓ (public sample photo as camera frame) | ✗ | §3 |
| Facial expression adaptation (mood helper) | ✓ | ✓ (sample photo; unit tests) | ✗ | §4 |
| Gaze: calibration, 4 regions, highlight, heatmap | ✓ | ✓ (injected gaze points; Face Landmarker loaded) | ✗ | §5 |
| AR Shape Quest (Unity + Vuforia, Laptop 2) | ✓ (written; .NET type check only) | ✗ (never compiled by Unity) | ✗ | §6 |
| AR link for Laptop 2 (port 8010) | ✓ | ✓ (automated; answered on Laptop 1's own Wi-Fi address) | ✗ (no second laptop yet) | §6 |
| Experiment logging (anonymous) | ✓ | ✓ (API + summariser tests) | ✗ | §7 |
| Excel workbook + ANOVA | ✓ | ✓ (formulas and script checked with generated test values) | n/a (needs real data) | §8 |

## 0. Common preparation

1. Install as in `INSTALL.md` §1–§3 (base, object technique, face). Start the backend with
   `$env:PYTHONIOENCODING = "utf-8"` and the frontend with `npm run dev`.
2. Use Chrome or Edge at `http://localhost:5173`. Allow the camera.
3. Room: light on the face from the front, no window behind, webcam at screen height, 1.5–2 m
   distance, upper body and both arms visible.
4. For demo accounts use a separate demo database (README → Demo accounts).
5. Evidence: save screenshots/videos in a folder **outside the repository** (e.g.
   `Desktop\MoveMinds_evidence\`), named `<section>-<step>.png`. Never commit photos of people.
6. In development builds the gesture toast shows the DollarPy shape and distance: include it in
   screenshots as evidence.

---

## 1. MediaPipe + DollarPy with a real webcam (skeleton technique)

**Goal:** real arm moves are recognised by DollarPy and change the GUI.

| # | Do | Expected |
|---|---|---|
| 1.1 | Open `http://localhost:5173/?technique=skeleton`. Header pill "🧍 Body moves: swipe or circle" | Pill visible |
| 1.2 | Camera setup: raise a hand, pass "Test My Movement", read the yellow technique note | Setup passes; note lists the moves |
| 1.3 | Categories: hold the hand in front of the chest, swipe **right** (≈40 cm, ≈0.5 s) | Next card highlighted; toast "👉 Swipe right → …" with "DollarPy shape: line_h" |
| 1.4 | Swipe **left** | Previous card highlighted |
| 1.5 | Swipe **up** | The highlighted subject opens |
| 1.6 | In the quiz: swipe right/left to an answer, swipe up | Answer chosen; feedback shown |
| 1.7 | Swipe up again | Next question |
| 1.8 | Draw a slow **circle** (≈1.5 s) | "Question repeated" (and spoken if sounds are on) |
| 1.9 | Swipe right and immediately move back to the middle | Only **one** highlight step (return stroke ignored) |
| 1.10 | Raise the arm from the side to the chest, lower it | No command (arm raise/lower is not a swipe) |
| 1.11 | Make a small sloppy wave | "🤔 I didn't catch that…" or nothing; never a wrong action |
| 1.12 | Repeat 1.3–1.8 ten times each and count | Fill the table below |
| 1.13 | Optional diagnostics: `http://localhost:5173/dev/gestures` (dev build) shows each movement, its DollarPy class, score and why it was accepted/rejected | — |

Result (fill in):

| Move | Tries | Correct action | Wrong action | Nothing happened |
|---|---|---|---|---|
| Swipe right | | | | |
| Swipe left | | | | |
| Swipe up | | | | |
| Circle | | | | |

Evidence: video of 1.3–1.8 (screen + person, only with consent), screenshot of a toast with the DollarPy shape.
Pass: every move works in ≥ 8 of 10 tries and no wrong actions from 1.9/1.10.

## 2. YOLO + DollarPy with a real physical object (object technique)

**Objects:** a single-coloured ball (COCO *sports ball*), or an orange/apple, cup or bottle.
Remove other such objects from view.

| # | Do | Expected |
|---|---|---|
| 2.1 | Check `http://localhost:8000/api/vision/status` → `available: true` | — |
| 2.2 | Open `http://localhost:5173/?technique=object`, pass camera setup | Pill "⚽ Object moves: show a ball, cup, bottle or fruit" |
| 2.3 | Hold the ball still in view | Preview shows a box, label (e.g. *sports ball*), confidence and an ID; pill "tracking sports ball" |
| 2.4 | Move it out and back in | A track ID is kept or a new one starts; pill "object lost…" while it is out |
| 2.5 | Categories: move the ball right, left (≈40 cm, ≈0.7 s) | Highlight moves; toast "Object moves · DollarPy shape: line_h" |
| 2.6 | Move it up | Subject opens |
| 2.7 | Quiz: right/left to an answer, up to choose, up for next | As in §1 |
| 2.8 | Draw a **slow** circle (≈2 s) | Question repeated. A fast circle (≈1 s) is expected to fail (~10 fps detection) and should show the retry hint |
| 2.9 | Put a second ball/cup in view while moving the first | Tracking stays on the first object (locked ID) |
| 2.10 | Hold a non-target object (e.g. a book) and move it | No command |
| 2.11 | Repeat 2.5–2.8 ten times each, fill the table | — |

Result table: same as §1 (per object type if you test more than one).
Evidence: screenshot of the preview with box + label + confidence + ID; video of 2.5–2.8.
Note the lighting, the object and its colour.

## 3. Face identification with consenting participants

**Consent first:** each person (and a child's guardian) agrees in writing to face sign-in; the
student must also have guardian consent recorded on the Admin page. Use adults from the team
first. Photos stay in `backend/registered_faces/` (gitignored) and are deleted after testing.

| # | Do | Expected |
|---|---|---|
| 3.1 | `http://localhost:8000/api/face/status` → available | — |
| 3.2 | Sign in as a teacher (PIN). On a student card → **Register face** | Consent checkbox unchecked; "Take photo & register" disabled until it is ticked |
| 3.3 | Tick consent, person looks at the camera, **Take photo & register** | "Saved (1 reference photo)…" |
| 3.4 | Register 2–3 photos (slightly different head angles) | Count goes up (max 5) |
| 3.5 | **Check it works** | "Recognised as <name> (distance 0.xx)" |
| 3.6 | Student app → Player → **📷 Who am I?** with the registered person | "Hello <name>!" and their profile/context opens (theme, levels) |
| 3.7 | Same with a registered **teacher/admin** | Name shown + button to the PIN screen with the name preselected; **no access without the PIN** |
| 3.8 | A consenting person who is **not registered** | "Unknown User. Ask your teacher to register you." Nothing opens |
| 3.9 | Two people in view | "several faces" message; nothing opens |
| 3.10 | Nobody in view / camera covered | "no face" message |
| 3.11 | A photo of the registered person on a phone screen | Record what happens (no liveness check: known limitation) |
| 3.12 | Teacher: **Delete face photos** (confirm) → Who am I? again | Now Unknown User |

Result (fill in): for each person and condition the outcome and the distance shown.

| Person (anonymous) | Registered? | Lighting | Result | Distance |
|---|---|---|---|---|
| | | | | |

Evidence: screenshots of 3.5, 3.6, 3.7 (PIN still required), 3.8, with faces blurred if needed.

## 4. Facial expression adaptation (mood helper)

The mood helper reads **uncertain observations** of expression; it is not an emotion
measurement and never affects scores.

| # | Do | Expected |
|---|---|---|
| 4.1 | Comfort → **Mood helper (camera)** → On | Header pill "🙂 Mood helper on" |
| 4.2 | Start a quiz. Keep a neutral face | No change |
| 4.3 | Smile clearly for ≥ 6 s | After about 3 of 4 observations (1 frame / 1.5 s) agree: banner "Great job! Keep going! 🌟" (+ sound if on) |
| 4.4 | Look sad (frown, mouth down) for ≥ 6 s, at least 15 s after the last change | Calm blue colours + "It's okay. Take your time…" |
| 4.5 | Look angry for ≥ 6 s (after 15 s) | "This one is tricky. Want some help?" with **Hint / Break / I'm OK**. Hint greys out a wrong answer; Break pauses the game |
| 4.6 | Change expression quickly several times | **No flicker**: changes at most every 15 s |
| 4.7 | Leave the camera for > 10 s | Returns to normal |
| 4.8 | Comfort → Mood helper → Off | Banner and calm theme gone at once; the student's own theme is back; pill gone |

Result: note for each expression whether and after how many seconds the adaptation appeared,
and any wrong adaptations. Evidence: screenshots of 4.3–4.5 and 4.8.

## 5. Gaze: calibration, heatmap and highlighting (eye helper)

| # | Do | Expected |
|---|---|---|
| 5.1 | Comfort → **Eye helper (camera)** → On | Pill "👀 Eye helper on: calibrate in Comfort" |
| 5.2 | Comfort → **⭐ Calibrate**. Sit still, look at each yellow star (9 stars, ~1.8 s each) | Calibration finishes; pill "👀 Eye helper on". If the eyes are not seen: "I could not see your eyes well enough…" |
| 5.3 | Quiz page: look mostly at the **top-left** quarter for 10 s | That quarter glows softly; nothing moves |
| 5.4 | Repeat for the other three quarters | The matching quarter glows |
| 5.5 | Look around evenly for 10 s | No glow ("no clear region") |
| 5.6 | Blink a lot / close the eyes | Blinks are not counted; with too few valid samples no glow |
| 5.7 | Comfort → **🗺️ Gaze map** | Heat overlay over the real page + "Last 10 s: … valid of … samples · mostly …" |
| 5.8 | (dev build) **Save map data** → `gaze-*.json`; take a screenshot of the same page | — |
| 5.9 | `cd backend; python -m tools.gaze_heatmap <gaze-file.json> --image <screenshot.png> --out heatmap.png` | KDE heatmap over the screenshot (lab `Heatmap.ipynb` method) + region counts printed |
| 5.10 | Eye helper Off | Glow, map and pill gone |

Result: for 5.3–5.4, which quarter glowed (correct / wrong / none), with notes on glasses and lighting.
Do not describe gaze as interest or understanding. Evidence: screenshots of 5.3, 5.7, `heatmap.png`.

## 6. AR on Laptop 2 (Unity 2021.3.5f1 + Vuforia 9.8.13, printed card)

Set up with `ar/README.md`. Laptop 1 is needed only for 6.7–6.10.

| # | Do | Expected |
|---|---|---|
| 6.1 | Print `MoveMinds_AR_card_A4.pdf` at 100%; measure the picture | 270 × 189 mm |
| 6.2 | Laptop 2: scene `ShapeQuestAR` → Play → aim the webcam at the card | 3 shapes **standing on the card** + question "Tap the …!" |
| 6.3 | Move the camera / tilt the card | Shapes stay on the card |
| 6.4 | Click a wrong shape | It shakes and names itself ("That is the cube. Try again!") |
| 6.5 | Click the right shape | It jumps and spins, star +1, next question |
| 6.6 | Cover the card, click, uncover | "Point the camera at the stones card"; nothing counts; then continues |
| 6.7 | Laptop 1: `start-laptop1.bat`. Laptop 2 browser: `http://<Laptop 1 address>:8010/api/health` | `"status":"ok"` |
| 6.8 | Laptop 2 browser: the same address with port **8000** | Does **not** open (the main backend is private) |
| 6.9 | Game: **MoveMinds link** → address, `MM-STDA` → Connect | "Connected: Student A, 3 shapes."; greeting with the name |
| 6.10 | Laptop 1: teacher sets Shape Quest to Medium. Laptop 2: Connect | 4 shapes |
| 6.11 | Turn off Laptop 2's Wi-Fi, stop, Play again | Message "Cannot reach Laptop 1…"; the game still works |

Evidence: video from two angles; a wrong and a right tap; the card-lost message; both laptops for 6.9.
Also rate H-13 in `docs/HEURISTIC_EVALUATION.md` (target size, text readability).

## 7. Five-user experiment with automatic logging

Full procedure, consent and scripts: `evaluation/EXPERIMENT_PROTOCOL.md`. Quick check before the first participant: a dry run by a team member under the ID **P99** (not a participant; delete its file afterwards):

| # | Do | Expected |
|---|---|---|
| 7.1 | Open `http://localhost:5173/?participant=P99&technique=object` in a new tab | Badge bottom-left "● Experiment P99 · object · recording" |
| 7.2 | Play one Math round with object moves | `backend/sessions/P99.jsonl` appears and grows (events every 2 s) |
| 7.3 | Switch to Body moves in Comfort; play one round | Badge shows skeleton |
| 7.4 | `python -m evaluation.summarize_sessions` | One row per technique with time, correct, attempts, accepted, rejected |
| 7.5 | Open the JSONL in a text editor | Only the ID, times, moves, results, answers: **no name, image or face data** |
| 7.6 | Delete `backend/sessions/P99.jsonl`; open `?participant=off` | Badge gone |

Then run P01–P05 as in the protocol.

## 8. Excel workbook completion and ANOVA

| # | Do | Expected |
|---|---|---|
| 8.1 | After all sessions: `python -m evaluation.summarize_sessions --into evaluation/MoveMinds_Experiment.xlsx` | "N cells written" (only empty blue cells) |
| 8.2 | Open the workbook in Excel. *Participants*: role, age group, consent, date (yellow) | — |
| 8.3 | *Measurements*: Completed (1/0), Unintended commands, Feedback, Observer notes (yellow) from the recording sheets | Grey formula cells fill in (errors, rates, accuracy, satisfaction) |
| 8.4 | *Satisfaction*: S1–S5 per participant and technique (1–5) | Mean column fills in |
| 8.5 | *Summary* and *ANOVA* sheets | n, mean, SD per technique; F, df, p, partial η², decision per measure; charts update |
| 8.6 | `python -m evaluation.anova` | `evaluation/output/anova_report.md`, `descriptives.csv`, `anova_results.csv`, charts; F and p equal the workbook's ANOVA sheet |
| 8.7 | Copy the report's tables and interpretation into the course documentation, with the limitations (n = 5) | — |

Never type estimated or invented values into the workbook. A cell that was not measured stays empty.
