# MoveMinds: Requirement Traceability Checklist

Requirement → course material → design (scenario) → code → automated tests → evidence → level.
Levels (see `MANUAL_TESTING.md`): **I** implemented · **S** simulated-tested · **P** physically
verified · **U** unverified. A box is ticked only when that level has really been reached.

| # | Requirement | Course material | Scenario | Code | Automated tests | Evidence so far | I | S | P | Still needed |
|---|---|---|---|---|---|---|---|---|---|---|
| P2.1 | Scenarios (8 stages) | Lec3 | `docs/phase2/Scenarios.md` | — | — | Document | ☑ | n/a | n/a | Team review |
| P2.2 | PACT | Lec3, PACT-Rev | `docs/phase2/PACT.md` | — | — | Document | ☑ | n/a | n/a | Team review |
| P2.3 | Survey + critical analysis | Lab roadmap W3 | `Questionnaires.md`, `Critical_Analysis.md` | `evaluation/MoveMinds_Survey.xlsx` (empty response sheets, counts, analysis table) | — | Template only | ☑ | n/a | ☐ | **Real responses** (children, teachers, parents) |
| P2.4 | Figma interface implemented | Lab 2 | S1–S2 | `frontend/src/pages/*` | — | Browser walk-through | ☑ | ☑ | ☐ | — |
| P2.5 | MediaPipe skeleton + DollarPy | `Lab DollarPy MediaPipe.ipynb` | S4 | `frontend/src/gesture/MediaPipePoseTracker.ts`, `backend/app/classifier.py`, `strokes.py`, `frontend/src/interaction/*` | `test_gestures.py`, `test_realtime.py`, `commands.test.ts`, `bodySkeleton.test.ts` | Scripted body in the browser: highlight, choose, next, repeat | ☑ | ☑ | ☐ | MANUAL_TESTING §1 |
| P2.6 | Bluetooth UserID | W3 | — | `backend/app/ble.py`, `frontend/src/bluetooth/` | `test_ble.py`, `bluetooth.test.ts` | Real Bleak scan with nearby devices (2026-12-18) | ☑ | ☑ | ☑ | Dedicated wristband (optional) |
| P2.7 | Socket programming | `serverPython/clientPython.ipynb` | S4 | `backend/app/realtime.py`, `frontend/src/realtime/` | `test_realtime.py`, `GestureSocket.test.ts`, `socket.e2e.test.ts` | Automated | ☑ | ☑ | ☑ (local network) | — |
| 1 | CRUD content based on context | — | S1 | `backend/app/context.py`, `TeacherPage.tsx`, `AdminPage.tsx` | `test_context.py` (15, incl. full CRUD scenario) | 14-step browser demo | ☑ | ☑ | ☐ | — |
| 2 | Context-awareness services | Lec2, Lec6 | S2 | `frontend/src/learning/`, `backend/app/progress.py` | `learning.test.ts`, `test_progress.py` | Browser | ☑ | ☑ | ☐ | — |
| 3 | AR: several objects on a physical surface | `No Device Attached.docx`, `HCI (1).unitypackage`, Lab 9 | S8 | `ar/MoveMindsAR/Assets/MoveMindsAR/Scripts/ShapeQuestAR.cs`, `ConnectionPanel.cs`, `VuforiaCardTracker.cs`, `Editor/`; `backend/app/ar_link.py` | `backend/tests/test_ar_link.py`; `Tests/ShapeQuestTests.cs` (not run yet); .NET type check only | `AR_HANDOVER.md` | ☑ | ☐ | ☐ | **Compile in Unity 2021.3 + Vuforia on Laptop 2, record the card demo** (MANUAL_TESTING §6) |
| 4 | YOLO detection + tracking | `YOLOV11.ipynb`, `yolo.ipynb`, `task4_Fruit_Detection.ipynb` | S3 | `backend/app/vision.py`, `vision_routes.py`, `frontend/src/vision/VisionClient.ts`, `CameraPreview.tsx` | `test_vision.py` (13, incl. real YOLO11n on a moved photo) | Drawn disc as canvas video through real YOLO11n in the browser | ☑ | ☑ | ☐ | MANUAL_TESTING §2 with a real ball |
| 5 | DollarPy action recognition (objects + skeletons) | `Lab DollarPy MediaPipe.ipynb` | S3, S4 | `backend/app/strokes.py` (shared), `classifier.py`, `vision.py`, `gesture_templates/` | `test_gestures.py`, `test_vision.py` (`test_dollarpy_alone_cannot_tell_left_from_right`) | As 4 and P2.5 | ☑ | ☑ | ☐ | MANUAL_TESTING §1–§2 |
| 6 | Face identification + registration | `facial-expression.ipynb` (DeepFace); identification lab not found | S5 | `backend/app/face.py`, `face_routes.py`, `frontend/src/face/`, `PlayerPanel.tsx`, `StaffShell.tsx` | `test_face.py` (11, incl. real DeepFace on a sample photo) | Public sample photo as the camera frame in the browser | ☑ | ☑ | ☐ | **Consenting people**, MANUAL_TESTING §3 |
| 7 | Facial expression + adaptive UI | `facial-expression.ipynb` | S6 | `backend/app/face.py` (`estimate_expression`), `frontend/src/face/mood.ts`, `MoodRuntime.tsx`, `index.css` | `mood.test.ts`, `test_face.py` | Sample photo → calm theme; Off restores theme | ☑ | ☑ | ☐ | MANUAL_TESTING §4 |
| 8 | Gaze, 4 regions, heatmap, adaptive UI | `Heatmap.ipynb`; pupil-tracking code not found | S7 | `frontend/src/gaze/*`, `backend/tools/gaze_heatmap.py` | `gazeMath.test.ts` (10), `test_gaze_heatmap.py` | Injected gaze points; Face Landmarker ran | ☑ | ☑ | ☐ | MANUAL_TESTING §5 |
| 9 | Experiments with 5 users | Lab 2/9 (compare 2 techniques) | S9 | `backend/app/experiment.py`, `frontend/src/experiment/`, `evaluation/EXPERIMENT_PROTOCOL.md`, `MoveMinds_Experiment.xlsx` | `test_experiment.py`, `evaluation/tests` | Protocol + empty workbook | ☑ | ☑ | ☐ | **5 consented participants** (MANUAL_TESTING §7) |
| 10 | Results + ANOVA | No ANOVA material found | S9 | `evaluation/anova.py`, workbook *ANOVA* sheet, `summarize_sessions.py` | `evaluation/tests` (formulas and script = scipy paired test on generated values) | No results (no data yet) | ☑ | ☑ | ☐ | Run after req. 9 (MANUAL_TESTING §8) |
| 11 | Heuristic evaluation of the real app | `Lec11-Heuristics-Evaluation.pdf` | — | `docs/HEURISTIC_EVALUATION.md`; fixes in `ScrollTutorialTip.tsx`, `GestureFeedback.tsx`, `retryHint.ts`, `CameraHelpersPill.tsx`, `CameraSetupPage.tsx`, `TeacherPage.tsx`, `FaceRegistration.tsx`, `AdminPage.tsx`, `context.py` | `retryHint.test.ts`, `cameraHelpers.test.ts` | 1 evaluator, 13 findings, 9 fixed and re-checked in the browser (simulated input) | ☑ | ☑ | ☐ | Evaluators 2–5 |
| 12 | Camera integration (one owner, start/stop) | — | S3–S7 | `frontend/src/camera/CameraContext.tsx` (one shared stream used by hand, body, object, face, gaze); Comfort → **Camera ⏸ Turn off / ▶ Turn on** (`ComfortPanel.tsx`; turning on also accepts a click, `AppHeader.tsx`) | `trackingState.test.ts` | Simulated camera in the browser: off by hand-hold → "Camera off", on by click → tracking resumed | ☑ | ☑ | ☐ | Real webcam session |

## Privacy and safety constraints

| Constraint | Where enforced | Checked by |
|---|---|---|
| Face ID never grants staff access alone; PIN kept | `face_routes.py` (`requiresPin`, no token), `StaffShell.tsx` (`?user=` only preselects) | `test_face.py`; browser |
| Unknown users get nothing | `face_routes.py` identify → `unknown` | `test_face.py` |
| Registration needs a signed-in teacher/admin + consent (+ guardian consent for students) | `face_routes.py` `/register` | `test_face.py` |
| Biometric data and participant logs never in Git | `.gitignore` (`registered_faces/`, `backend/sessions/`, `evaluation/output/`, `*.pt`, `.env`, databases) | `git status` before each commit |
| No images to external services | DeepFace/YOLO run locally on the backend | Code review |
| Expressions are uncertain, optional, reversible, never graded | `mood.ts` rules, Comfort switch, header pill | `mood.test.ts`; browser |
| Gaze not presented as interest/understanding | UI text in `GazeRuntime.tsx`, docs | Review |
| Experiment logs anonymous | `experiment.py` (`^P\d{2}$`, identifying keys dropped) | `test_experiment.py` |
| No fabricated results | Workbooks and reports empty until data exist | `evaluation/tests` (`test_template_has_no_participant_data`) |
