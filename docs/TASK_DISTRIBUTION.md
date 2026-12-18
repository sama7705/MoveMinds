# MoveMinds: Task distribution for the remaining milestones

Status on 2026-12-18: Milestones 1 (PACT, scenarios, questionnaires) and 2 (per-student context,
teacher and admin interfaces) are merged into `main` and `develop`. Nothing below has been started.
Names are left as **Member A–E** until the team decides who does what. One person can hold two
work packages; the plan works for 3–5 people.

## 1. Work packages

| WP | Work | Branch | Course material | Depends on | Suggested owner |
|---|---|---|---|---|---|
| WP0 | Integration lead: reviews PRs into `develop`, owns the shared files (section 3), merges `develop` → `main` at each milestone | `develop` | — | — | Member A |
| WP1 | Skeleton technique: MediaPipe pose/hand trajectory → DollarPy (+ direction check) → the shared gesture vocabulary → app actions | `feature/mediapipe-dollarpy` | `Lab DollarPy MediaPipe.ipynb`, `poseEstimator.ipynb` | — (start now) | Member A or B |
| WP2 | Object technique: YOLO detection + tracking of a held object → its centre trajectory → DollarPy → **the same** gesture events as WP1 | `feature/yolo-dollarpy` | `YOLOV11.ipynb`, `yolo.ipynb`, `task4_Fruit_Detection.ipynb` | Event contract (section 4); WP1 for the app actions | Member B |
| WP3 | AR: several virtual learning objects on a physical surface (Unity + Vuforia image target), reading the student's context from the API | `feature/ar` | `No Device Attached.docx`, `HCI (1).unitypackage`, `Lab 9.pptx` | `GET /api/context/{id}` (done) | Member C |
| WP4 | Face identification: registration (with guardian consent) and identification of students; never enough alone for teacher/admin pages | `feature/face-identification` | `facial_landmarks.ipynb` (identification lab **missing**) | M2 (done); consented images | Member D |
| WP5 | Facial expression monitoring → supportive, optional, reversible UI adaptation | `feature/expression-adaptation` | `facial-expression.ipynb` (DeepFace) | Shared face/camera frame source (agree with WP4 first) | Member D or E |
| WP6 | Gaze tracking, 4-region heatmap, adaptive UI (Option 3: highlight/animate) | `feature/gaze-heatmap` | `Heatmap.ipynb` (pupil-tracking lab **missing**) | — | Member E |
| WP7 | Evaluation: 5-user experiment comparing WP1 vs WP2, ANOVA, heuristic evaluation, survey analysis | `feature/evaluation` | Lec9–12, Lab 2/9 brief; ANOVA material **missing** | WP1 + WP2 working; real participants | Member C or E (start the protocol now) |
| WP8 | Phase 2 survey collection and critical analysis (fill the PENDING cells with real responses) | `docs/phase2-corrections` | Lec3, PACT-Rev | Real responses | Whole team, one editor |

## 2. Order and dependencies

```
now ──► WP1 skeleton ──────────────┐
   ├──► WP2 YOLO (backend part) ───┴──► WP2 end-to-end ──► WP7 experiment + ANOVA
   ├──► WP3 AR (separate Unity project, no app files touched)
   ├──► WP4 face ID ──► WP5 expression (shares the face pipeline)
   ├──► WP6 gaze
   ├──► WP7 protocol, consent forms, ANOVA script with an empty data template
   └──► WP8 survey collection
```

- **Critical path:** WP1 → WP2 → WP7. The experiment needs both techniques producing the same
  events, so WP1 and WP2 agree on the event contract (section 4) in the first days.
- WP3, WP4, WP6 and WP8 can start immediately and in parallel.
- WP5 starts after WP4 and WP5 agree who owns the shared camera-frame / face-detection code
  (proposed: WP4 owns `backend/app/face/`, WP5 only adds `expression.py` next to it).
- Heuristic evaluation (part of WP7) runs on the near-final app, after WP1–WP6 are merged.

## 3. File ownership (to avoid merge conflicts)

**Rule:** each work package creates its *own* new files. Shared files are changed in **small,
separate PRs** and only by their owner, or with a one-line change reviewed by WP0.

### New files per work package (only the owner edits them)

| WP | Backend | Frontend | Other |
|---|---|---|---|
| WP1 | `backend/app/skeleton_gestures.py` (if needed), new templates in `backend/app/gesture_templates/` | `frontend/src/gesture/GestureActions.ts` (vocabulary → action), `frontend/src/gesture/useGestureActions.ts` | — |
| WP2 | `backend/app/vision/` (`yolo_tracker.py`, `object_trajectory.py`), `backend/requirements-vision.txt` | `frontend/src/vision/` (status / technique switch UI) | YOLO weights are **downloaded, never committed** (`*.pt` is ignored) |
| WP3 | — | — | `ar/` (Unity project; add Unity's `.gitignore` for `Library/`, `Temp/`, `Builds/`) |
| WP4 | `backend/app/face/` (`registry.py`, `identify.py`, `routes.py`), `backend/requirements-face.txt` | `frontend/src/face/` | Faces stay in `backend/registered_faces/` (ignored) |
| WP5 | `backend/app/face/expression.py` | `frontend/src/adaptation/expression.ts` | — |
| WP6 | `backend/app/gaze/` (if server-side) | `frontend/src/gaze/` (tracker, region mapping, adaptation) | `analysis/heatmap/` (notebook/script; raw gaze CSVs are **not** committed) |
| WP7 | — | — | `analysis/` (`anova.py`, `data_template.csv` with headers only), `docs/evaluation/` |
| WP8 | — | — | `docs/phase2/` (only the WP8 editor) |

### Shared files (owner = WP0 unless noted)

| File | Why it is shared | How to change it |
|---|---|---|
| `backend/app/main.py` | registers routers | one `include_router` line per WP, in its own PR |
| `frontend/src/App.tsx` | routes | one `<Route>` line per WP |
| `frontend/src/pages/GameplayPage.tsx` | where gesture actions take effect | WP1 owns it during Milestone 3; others ask WP1 |
| `frontend/src/gesture/GestureContext.tsx` | camera and trackers | WP1 owns; WP6 uses a separate tracker file |
| `frontend/src/pages/AdminPage.tsx` | face registration UI | WP4 adds one section component from `src/face/` |
| `backend/requirements.txt`, `frontend/package.json` | dependencies | heavy libraries go in `requirements-<feature>.txt`; tell WP0 before adding any npm package |
| `backend/app/realtime_schemas.py` | gesture event contract | change only with WP1 **and** WP2 agreeing |
| `README.md`, `PROJECT_STATUS.md` | project docs | each WP writes `docs/features/<wp>.md`; WP0 links it in the README and updates the status table |

## 4. Shared contracts (agree before coding)

1. **Gesture vocabulary** (decided, `docs/DECISIONS.md`): `Swipe_Left` / `Swipe_Right` = choose
   left/right answer, `Swipe_Up` = next question, `Swipe_Down` = scroll, `Circle` = repeat question.
2. **Gesture event** sent to the app by both techniques (proposed, WP1 + WP2 to confirm):
   `{ type: "gesture", technique: "skeleton" | "object", name: <vocabulary>, accepted: bool,
   distance: number, direction: string, t: ms }`. The distance is a DollarPy distance, not a
   probability, and is shown as one.
3. **Experiment log row** (WP7 defines, WP1/WP2 emit): participant code (never a name), technique,
   task, time, errors, gesture attempts, accepted/rejected.
4. **Privacy:** no images, faces, raw recordings, real names or experiment data in Git. Consent
   before any child data. Expression and gaze outputs are uncertain observations, never grades.

## 5. Branch workflow for this phase

1. `git switch feature/<your-branch>` and `git pull`.
2. Before each work session: `git merge origin/develop` (pick up others' merged work early).
3. Small PRs into `develop` (one shared-file change per PR). WP0 reviews within a day.
4. A milestone is merged `develop` → `main` only when backend tests, frontend tests and
   `npm run build` pass and the feature has been demonstrated.
5. Never push directly to `main`.

## 6. Open decisions for the team kickoff

- Who is Member A–E, and whether WP5/WP6 are done by separate people.
- WP4 face library (the identification lab file is missing; ask the TA which library the course expects).
- WP6 gaze method (the pupil-tracking lab file is missing; ask the TA).
- WP3: deliver AR as a separate Unity app (course technique) and how it is shown in the final demo.
- Physical object for WP2 (e.g. a coloured ball or a marker card) and whether a custom YOLO model is trained.
