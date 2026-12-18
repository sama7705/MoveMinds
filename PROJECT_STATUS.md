# MoveMinds: Project Status

Statuses: **Complete and verified** · **Implemented, needs manual verification** · **Partially implemented** · **Incorrect** · **Missing** · **Blocked**.
"Verified" means a test was actually run; the evidence column says which kind (automated, simulated hand in browser, real webcam, real hardware).
Owners are left unassigned until the team lead decides; the proposed split is in `docs/TASK_DISTRIBUTION.md`.

Repository: https://github.com/sama7705/MoveMinds (private, verified 2026-12-18: GitHub reports `PRIVATE`, anonymous access returns 404). 12 branches pushed.

Last updated: 2026-12-18 (Milestones 1 and 2; Milestone 3 interaction pipelines).

## Assessment requirements

| # | Requirement | Course lab / lecture | Status | Evidence / notes | Branch | Depends on | Owner |
|---|---|---|---|---|---|---|---|
| P2 | Scenario | Lec3, PACT-Rev | Implemented, needs team review | `docs/phase2/Scenarios.md` (C1–C3, S1–S8 in 8 stages) | `docs/phase2-corrections` | — | — |
| P2 | PACT | Lec3, PACT-Rev.pptx | Implemented, needs team review | `docs/phase2/PACT.md` (student, teacher, admin; PACT→design table) | `docs/phase2-corrections` | — | — |
| P2 | Survey & critical analysis | Lab roadmap W3 (survey lab file not found) | Partially implemented (blocked on real responses) | `docs/phase2/Questionnaires.md` (children, teachers, parents); `Critical_Analysis.md` structure, findings PENDING | `docs/phase2-corrections` | Real responses | — |
| P2 | Figma interface implemented | Lab 2 | Complete and verified (simulated hand) | 7 pages, all dwell-controlled | — | — | — |
| P2 | MediaPipe skeleton + DollarPy | `Lab DollarPy MediaPipe.ipynb` | Complete and verified (automated + simulated body in browser); real webcam NOT yet tested | Body landmarks → wrist trajectory → DollarPy ($P) shape → direction from ordered points → command → GUI action (highlight / choose / next / scroll / repeat). Browser run 2026-12-18 with the scripted sim body: subject opened, answer highlighted, chosen, next question, circle repeated the question | `feature/mediapipe-dollarpy` | — | — |
| P2 | Bluetooth UserID | W3 lab (file not found) | Complete and verified (Computer Bluetooth with real nearby devices) | Bleak scan → UserID → progress | — | — | — |
| P2 | Socket programming | `serverPython/clientPython.ipynb`, lab3 chat | Complete and verified (automated) | FastAPI WebSocket `/ws/gestures` | — | — | — |
| 1 | CRUD content based on context | — | Complete and verified (automated + browser) | Teacher questions/assignments CRUD; 14-step demo run in the browser on 2026-12-18; `test_context.py` | `feature/context-crud`, `feature/teacher-admin` | — | — |
| 2 | Context-awareness services from scenario | Lec2/Lec6 | Implemented (individual context); camera-based services in later milestones | Subjects, fixed level, teacher questions, theme, comfort per student | `feature/context-crud` | 1 | — |
| 3 | Multiple AR objects on a physical surface | `No Device Attached.docx` (Unity + Vuforia image target), `HCI (1).unitypackage` (database HCI, target 8q9pe = 300×210 mm stones card), Lab 9 Unity | Implemented, **not built or run** (Unity not installed here; C# compiles against Unity/Vuforia stand-ins) | `ar/` Unity app "Shape Quest": 3–4 shapes stand on the printed card (children of the Image Target), floating question, tap the right shape, feedback, card-lost handling, optional student context from `/api/context/{id}` (name, Shape Quest level). Setup + TA demo + evidence checklist in `ar/README.md` | `feature/ar` | Unity 2021.3.5f1, Vuforia 10.12.3 + Basic licence | — |
| 4 | YOLO detection + tracking | `YOLOV11.ipynb`, `yolo.ipynb`, `task4_Fruit_Detection.ipynb` | Complete and verified (automated + simulated object video); real webcam with a physical object NOT yet tested | Pretrained YOLO11n (COCO: sports ball, apple, orange, bottle, cup); persistent IDs (centroid tracker), boxes/labels/confidence/trail overlay; browser stays the camera owner and streams 320 px frames to `/ws/vision`. Real-YOLO test uses a photo moved across the frame; browser run used a drawn orange disc as canvas video | `feature/yolo-dollarpy` | `requirements-vision.txt`, `python -m tools.download_models` | — |
| 5 | DollarPy action recognition, objects + skeletons | `Lab DollarPy MediaPipe.ipynb` | Complete and verified (automated + simulated input) | One shared recognizer (`backend/app/strokes.py`) for both techniques: DollarPy picks the shape (line_h / line_v / circle / wave), the ordered trajectory gives the direction (DollarPy alone cannot, test `test_dollarpy_alone_cannot_tell_left_from_right`). Same vocabulary and dispatcher (`frontend/src/interaction/commands.ts`) | both | 4 | — |
| 6 | Face identification + registration | **Identification lab not found**; uses DeepFace from `facial-expression.ipynb` (SFace embeddings, cosine distance ≤ 0.55) | Complete and verified (automated + browser with a public sample photo as a stand-in frame); real webcam with consenting people NOT yet tested | `registered_faces/{students,teachers,admins}/<id>/` (gitignored, local only). Known student → profile + context opens; known teacher/admin → PIN screen with name preselected (face never signs in); unknown → "Unknown User". Teacher/admin registers with a consent checkbox (+ guardian consent on file for students) → verify → delete. Deleting a user deletes their face photos | `feature/face-identification` | `requirements-face.txt`, SFace weights | — |
| 7 | Facial expression + adaptive UI | `facial-expression.ipynb` (DeepFace emotion) | Complete and verified (unit tests + browser with a public sample photo); real children NOT tested | Opt-in "Mood helper" (Comfort panel). 1 frame / 1.5 s; change only when 3 of the last 4 observations agree (avg confidence ≥ 0.35), 15 s cooldown, back to normal after 10 s without a face. Happy → praise + star animation + sound; sad → calm blue colours + supportive sentence; angry → hint (greys out a wrong answer) / break / I'm OK; neutral → default. Turning it off restores the student's own theme (checked in browser). Nothing stored, no effect on scores | `feature/expression-adaptation` | 6 (same library) | — |
| 8 | Gaze, heatmap, 4 regions, adaptive UI | `Heatmap.ipynb` (seaborn KDE over a screenshot); **pupil-tracking code not found** → MediaPipe Face Landmarker iris points | Implemented; logic verified (10 unit tests + browser with injected gaze points); iris tracking with a real webcam NOT yet tested | Opt-in "Eye helper" (Comfort): 9-star calibration (ridge regression on iris + head features), ~15 Hz estimates, blinks / no face / off-screen = not observations. 10 s window: dominant region only with ≥ 60 valid samples, ≥ 50 % valid, ≥ 40 % share and a 10-point lead → that quarter glows (nothing moves). Gaze map over the real interface with region %, export → `python -m tools.gaze_heatmap` (lab KDE method) | `feature/gaze-heatmap` | — | — |
| 9 | Experiments with 5 users | Lab 2/9: "compare 2 interaction techniques" | Missing | Needs real participants + consent | `feature/evaluation` | 4, 5 | — |
| 10 | Results + ANOVA | **No ANOVA material found** | Missing | — | `feature/evaluation` | 9 | — |
| 11 | Heuristic evaluation of the real app | `Lec11-Heuristics-Evaluation.pdf` (Nielsen 10, severity 0–4, 3–5 evaluators) | Missing | — | `feature/evaluation` | Finished app | — |

## Testing status

| Check | Result |
|---|---|
| Backend `python -m pytest` | 93 passed (2026-12-18, after Milestone 3 pipelines; includes a real-YOLO test on a moved photo) |
| Frontend `npm test` | 70 passed (2026-12-18, after Milestone 3 pipelines) |
| Frontend `npm run build` | Succeeds (2026-12-18, after Milestone 2) |
| 14-step context CRUD demo | Done in the browser (developer mouse mode, demo database, restart included), 2026-12-18 |
| Clean clone from GitHub (new venv, `npm ci`) | 73 backend + 64 frontend tests passed, build succeeded, backend and frontend started and the app loaded (2026-12-18, Windows 11, Python 3.13, Node 22.17) |
| Real webcam gameplay with context | Not tested yet (camera blocked in the test browser) |
| Skeleton gestures → gameplay (simulated body, browser) | Passed 2026-12-18: swipe right/left highlight, swipe up opens/chooses/next, circle repeats; return stroke ignored after the window |
| Object gestures → gameplay (drawn disc as canvas video, real YOLO11n, browser) | Passed 2026-12-18: swipe right, swipe up (open subject, choose answer), swipe left, slow circle (~2 s) repeats. A fast circle (1.3 s) was rejected: ~10 fps object detection gives too few points |
| Real webcam: body moves / physical object | **Not tested — needs the team's webcam session** |
| Face ID (browser, public sample photo as the camera frame) | Passed 2026-12-18: consent required, register, verify ("Recognised as Student A"), "Who am I?" opened Student A. Unknown/no-face paths covered by tests |
| Eye helper (browser, injected gaze points; Face Landmarker loaded and ran on the simulated camera) | Passed 2026-12-18: a window full of blinks → no decision; 10 s mostly top-right → TR glow; heatmap + region % over the quiz page |
| Mood helper (browser, public sample photo DeepFace reads as sad) | Passed 2026-12-18: after the stability window the calm theme + supportive sentence appeared; switching off restored the mint theme |

### Baseline (before Phase 2)

| Check | Result |
|---|---|
| Backend `python -m pytest` | 58 passed (2026-12-18) |
| Frontend `npm test` | 60 passed (2026-12-18) |
| Frontend `npm run build` | Succeeds (2026-12-18) |
| Real webcam gameplay | Not formally tested |

## Course materials still missing

- Face **identification** lab (only facial landmarks with dlib was found).
- Gaze / pupil-tracking code (only the heatmap plotting notebook was found).
- Bluetooth lab (W3) and survey/questionnaire lab material.
- ANOVA / experimental statistics material.
- Phase III/IV grading forms and the instructor's written feedback.
