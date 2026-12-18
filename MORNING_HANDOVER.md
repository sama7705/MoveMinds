# MoveMinds: Morning Handover (deadline Sunday 20 December 2026)

Written 2026-12-18. Read this first, then `MANUAL_TESTING.md`.

## 1. Where things stand

**All software requirements are implemented.** What remains needs **people, a real webcam,
Unity, or real data**: things that cannot be done honestly by the development assistant.

| Area | State |
|---|---|
| Code on `develop` and `main` | Merged and pushed (no force-push). `main` = `develop` after the final regression |
| Automated tests | Backend 121 passed · frontend 88 passed + type-check clean · evaluation 6 passed · production build OK (2026-12-18) |
| Documentation | `INSTALL.md`, `MANUAL_TESTING.md`, `docs/TA_DEMO_GUIDE.md`, `docs/TRACEABILITY.md`, `docs/HEURISTIC_EVALUATION.md`, `docs/phase2/Scenarios.md` (S1–S9, 8 stages), `evaluation/EXPERIMENT_PROTOCOL.md`, `PROJECT_STATUS.md` |
| Evaluation templates | `evaluation/MoveMinds_Experiment.xlsx`, `evaluation/MoveMinds_Survey.xlsx`: **empty on purpose** |

### Verification level per feature

| Feature | Implemented | Simulated-tested | Physically verified |
|---|---|---|---|
| Hand-hold UI, context CRUD, context awareness | ✓ | ✓ | informal only |
| Bluetooth UserID | ✓ | ✓ | ✓ (real scan, nearby devices) |
| Skeleton technique (MediaPipe + DollarPy) | ✓ | ✓ | ✗ |
| Object technique (YOLO + DollarPy) | ✓ | ✓ | ✗ |
| Face identification + registration | ✓ | ✓ | ✗ |
| Mood helper (expression) | ✓ | ✓ | ✗ |
| Eye helper (gaze) | ✓ | ✓ | ✗ |
| Camera start/stop | ✓ | ✓ | ✗ |
| AR Shape Quest (Laptop 2, see `AR_HANDOVER.md`) | ✓ (written; never compiled by Unity) | ✗ | ✗ |
| AR link between the laptops | ✓ | ✓ | ✗ |
| Experiment logging, workbook, ANOVA | ✓ | ✓ | ✗ (no participants yet) |
| Heuristic evaluation | 1 evaluator done, 9 fixes | ✓ | evaluators 2–5 needed |

## 2. What the team must do (in this order)

| # | Task | Who | Time | Guide |
|---|---|---|---|---|
| 1 | Install optional parts on the demo laptop (YOLO, DeepFace) and run the test suites once | 1 person | 30 min | `INSTALL.md` §2, §3, §6 |
| 2 | **Real webcam test**: body moves and a real ball; fill the result tables | 1–2 people | 45 min | `MANUAL_TESTING.md` §1–§2 |
| 3 | **Face ID with consenting team members** (register, known, unknown, staff still needs PIN, delete) | 2 people | 30 min | §3 |
| 4 | Mood helper and eye helper with a real face (calibration, 4 quarters, heatmap) | 1 person | 30 min | §4–§5 |
| 5 | **Set up Laptop 2** (Unity 2021.3.5f1, the AR ZIP, Vuforia key), print the card, connect to Laptop 1, record video | 1 person with the second laptop | 1.5–2 h | `AR_HANDOVER.md`, §6 |
| 6 | Consent forms signed (guardians for children) | Team lead | before 7 | `evaluation/EXPERIMENT_PROTOCOL.md` §3 |
| 7 | **Run the 5-participant experiment** with logging | 2 people (operator + observer) | 5 × 20 min | Protocol §5–§9, `MANUAL_TESTING.md` §7 |
| 8 | Fill the workbook, run `python -m evaluation.anova`, write up results + limitations | 1 person | 1 h | §8 |
| 9 | Collect real survey responses → `MoveMinds_Survey.xlsx` → `Critical_Analysis.md` | Team | depends | `docs/phase2/Questionnaires.md` |
| 10 | Heuristic evaluation passes by 2–4 team members (blank form), merge with H-01…H-13 | Team | 30 min each | `docs/HEURISTIC_EVALUATION.md` |
| 11 | Rehearse the demo | All | 30 min | `docs/TA_DEMO_GUIDE.md` |
| 12 | After each step: update `PROJECT_STATUS.md` (level P + evidence); commit on a branch, merge to `develop`, then `main` | Each person | — | `CONTRIBUTING.md` |

## 3. Rules that still apply

- Never type invented numbers, answers or "expected" results anywhere; empty means not measured.
- Do not say a feature was tested with a real webcam, real people or Unity unless it was, with evidence.
- Never commit: face photos (`backend/registered_faces/`), experiment logs (`backend/sessions/`),
  `evaluation/output/`, databases, `.env`, the Vuforia licence file, videos/photos of participants.
  Run `git status` before every commit.
- Face ID never replaces the PIN; unknown users get nothing; expressions and gaze are uncertain
  observations, optional, reversible and never graded.
- Do not force-push; keep the repository private.

## 4. Known limitations to mention

- DollarPy object circles need a slow movement (~2 s) because detection runs at about 10 fps.
- Face ID has no liveness check (a photo of a registered person may be accepted): demo/course use only.
- Gaze accuracy depends on calibration, glasses and lighting; it is approximate.
- The heuristic evaluation so far has one evaluator; the experiment has n = 5 (very low power).
- Course materials not found: face-identification lab, pupil-tracking code, ANOVA material (methods chosen are documented in `docs/DECISIONS.md`).
