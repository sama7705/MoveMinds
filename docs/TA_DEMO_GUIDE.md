# MoveMinds: TA Demonstration Guide (every assessment requirement)

About 25 minutes in total. Each block says **what to show**, **the exact steps**, **what to say**
and **the honest status** (see `MANUAL_TESTING.md` for the verification levels). Never present a
simulated test as a real-webcam result.

## Before the TA arrives (15 min)

- [ ] `INSTALL.md` §1–§3 done on the demo laptop (YOLO weights and DeepFace weights present).
- [ ] Demo database: `cd backend; $env:MOVEMIND_DB = "data/demo.db"; python -m tools.init_db --reset --demo`
- [ ] Backend: `$env:PYTHONIOENCODING = "utf-8"; uvicorn app.main:app --port 8000` (same terminal).
      For AR with the backend: add `--host 0.0.0.0`.
- [ ] Frontend: `cd frontend; npm run dev` (development build: the gesture toast shows DollarPy evidence).
- [ ] Chrome/Edge at `http://localhost:5173`, camera allowed, good front lighting, a ball on the table.
- [ ] A consenting team member already registered for face sign-in (or register live in block 6).
- [ ] Unity project open with the printed `8q9pe` card (only if the AR app has been built; see block 3).
- [ ] Open in tabs: `PROJECT_STATUS.md`, `docs/phase2/Scenarios.md`, `docs/HEURISTIC_EVALUATION.md`,
      `evaluation/MoveMinds_Experiment.xlsx`.
- [ ] Mood/eye helpers Off, technique = Hand-hold (Comfort) at the start.

## Requirement-by-requirement

| Block | Requirement | Time |
|---|---|---|
| 1 | Phase 2: scenarios, PACT, survey + critical analysis, Figma → implemented UI | 2 min |
| 2 | Bluetooth UserID, socket programming, context CRUD + context awareness (req. 1, 2) | 4 min |
| 3 | AR: several virtual objects on a physical surface (req. 3) | 3 min |
| 4 | Skeleton: MediaPipe + DollarPy → GUI action (P2, req. 5) | 3 min |
| 5 | Object: YOLO detection/tracking + DollarPy → GUI action (req. 4, 5) | 3 min |
| 6 | Face identification + registration (req. 6) | 3 min |
| 7 | Facial expression adaptation (req. 7) | 2 min |
| 8 | Gaze: calibration, 4 regions, highlight, heatmap (req. 8) | 3 min |
| 9 | Experiment with 5 users, logging, workbook, ANOVA (req. 9, 10) | 2 min |
| 10 | Heuristic evaluation and fixes (req. 11) | 1 min |

### 1. Phase 2 documents

Show `docs/phase2/Scenarios.md` (conceptual + concrete; S3–S9 in the 8 stages: initial state →
objective → interaction → detection → recognition → application action → feedback → outcome),
`PACT.md`, `Questionnaires.md` + `evaluation/MoveMinds_Survey.xlsx` (empty response sheets,
COUNTIF counts, critical-analysis table). **Say:** the survey findings are *pending*: no responses
are invented. The Figma frames are the 7 implemented pages.

### 2. Bluetooth, socket, context CRUD

1. Player pill → **Computer Bluetooth** → **📡 Scan** → choose a device → new player (or **Demo (no hardware)**).
2. Point out the WebSocket: `http://localhost:8000/api/realtime` (status of `/ws/gestures`).
3. Context CRUD (README → "Context CRUD demonstration"): Teacher sign-in (MM-TCH1 / demo PIN) →
   create a question → assign to Student A → "Open student view" → Student A sees only that
   content in the Mint theme; Student B sees different content.
Status: verified in the browser and by `test_context.py::test_full_crud_scenario`.
4. Camera integration: one shared stream for every feature; Comfort → **Camera ⏸ Turn off** stops all camera
   features at once, **▶ Turn on** (click) restarts it.

### 3. AR Shape Quest (Unity + Vuforia)

If the team has built it (MANUAL_TESTING §6): card on the table → 3 shapes stand on it → move the
camera (they stay anchored) → wrong tap shakes and names the shape → right tap jumps, star +1 →
cover the card → "Card lost". **If it has not been built**, say so plainly and show the code
(`ar/MoveMindsAR/Assets/MoveMindsAR/Scripts/ShapeQuestAR.cs`) and `ar/README.md`.
Status: implemented; compiled only against stand-ins; **not run**.

### 4. Skeleton technique (MediaPipe + DollarPy)

1. Comfort → "How do you want to play?" → **🧍 Body moves** (or `?technique=skeleton`). Pill shows it.
2. Categories: swipe right/left (highlight moves), swipe up (subject opens).
3. Quiz: swipe to an answer, swipe up to choose, swipe up for next, slow circle → "Question repeated".
4. Point at the toast: move name → action, and "DollarPy shape: line_h · distance …".
5. Show a rejected move ("🤔 I didn't catch that…") and that returning the arm does not count twice.
6. Optional: `/dev/gestures` lists every movement with its DollarPy class and rejection reason.
**Say:** DollarPy ($P) gives the *shape*; the *direction* comes from the ordered trajectory (DollarPy
alone cannot tell left from right; test `test_dollarpy_alone_cannot_tell_left_from_right`).
Status: simulated body in the browser + automated tests; real webcam only if the team did MANUAL_TESTING §1.

### 5. Object technique (YOLO + DollarPy)

1. Comfort → **⚽ Object moves**. Hold the ball up: the preview shows box, label, confidence and track ID; pill "tracking sports ball".
2. Same moves as block 4 with the ball; a **slow** circle repeats the question.
3. Put a second ball in view: the locked ID keeps control.
Status: real YOLO11n on a drawn moving disc in the browser + automated tests; real object only if MANUAL_TESTING §2 was done.

### 6. Face identification

1. Teacher page → a student card → **Register face**: consent checkbox required → Take photo → Check it works.
2. Student app → Player → **📷 Who am I?** → known student → their profile/context opens.
3. A registered teacher → name shown, **PIN still required**.
4. An unregistered (consenting) person → "Unknown User"; nothing opens.
5. Delete face photos (confirmation).
**Say:** photos stay in `backend/registered_faces/` (gitignored, local), SFace embeddings via DeepFace,
cosine distance ≤ 0.55; face ID never grants staff access alone.
Status: sample photo as camera frame + tests; real people only if MANUAL_TESTING §3 was done.

### 7. Expression adaptation

Comfort → **Mood helper** On (pill appears) → in a quiz hold a clear smile / frown for ~6 s →
praise / calm theme + supportive sentence; angry → Hint / Break / I'm OK. Switch off → original theme.
**Say:** uncertain observations, 3-of-4 agreement + 15 s cooldown, nothing stored, never affects scores.

### 8. Gaze

Comfort → **Eye helper** On → **⭐ Calibrate** (9 stars) → look at one quarter for 10 s → it glows →
**🗺️ Gaze map** (heat overlay + region %) → (dev) **Save map data** →
`python -m tools.gaze_heatmap gaze-….json --image screenshot.png` (lab `Heatmap.ipynb` KDE).
**Say:** approximate, not a measure of interest or understanding; blinks and missing faces are discarded.

### 9. Experiment and statistics

Show `evaluation/EXPERIMENT_PROTOCOL.md` (within-subjects, counterbalanced, consent, scripts,
recording sheet), open `?participant=P99` to show the logging badge, then the workbook (yellow =
manual, blue = from logs, grey = formulas; Summary, charts, ANOVA sheet) and
`python -m evaluation.anova`. **If the 5 sessions have been run**, show the real report.
**If not, say so**: the workbook and report are empty templates; their formulas were checked
against scipy with generated test values only.

### 10. Heuristic evaluation

Show `docs/HEURISTIC_EVALUATION.md`: Nielsen's 10 heuristics, severity 0–4 (Lec11), 13 findings
with evidence, 9 fixed and re-checked (e.g. the scroll tip that covered "Let's Play!", feedback for
unrecognised moves, the camera-helper indicator). Say that it was one evaluator and that more passes
are planned with the blank form.

## Evidence checklist (save outside the repository)

| # | Evidence | From |
|---|---|---|
| 1 | Toast with DollarPy shape after a real body swipe | Block 4 |
| 2 | YOLO preview with box, label, confidence, ID | Block 5 |
| 3 | "Who am I?" known / unknown / PIN still required | Block 6 |
| 4 | Calm theme after a sad expression; restored after Off | Block 7 |
| 5 | Gaze glow + gaze map + `heatmap.png` | Block 8 |
| 6 | AR shapes on the card from two angles | Block 3 |
| 7 | Filled workbook Summary/ANOVA + `anova_report.md` (only real data) | Block 9 |
