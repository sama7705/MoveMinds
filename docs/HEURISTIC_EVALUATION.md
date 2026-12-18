# MoveMinds: Heuristic Evaluation (requirement 11)

Method: **Nielsen's 10 usability heuristics** with the **0–4 severity scale**, as taught in
`Lec11-Heuristics-Evaluation.pdf` (independent evaluators inspect the real interface, list
violations with evidence, rate severity, then merge the lists).

| Severity | Meaning (Lec11 / Nielsen) |
|---|---|
| 0 | Not a usability problem |
| 1 | Cosmetic: fix only if time allows |
| 2 | Minor: low priority |
| 3 | Major: important to fix, high priority |
| 4 | Catastrophe: must fix before release |

## Evaluation session 1 (done)

| | |
|---|---|
| Date | 2026-12-18 |
| Evaluator | E1: the development assistant (Claude), one independent pass |
| Build | `develop` after commit `33d5bc9` (Vite dev server, demo database) |
| Setup | Browser pane, viewport 1280 × 800; **simulated** hand/body and simulated camera (`?sim=1`), because the test browser blocks the real webcam. Teacher and admin pages used the demo accounts on localhost |
| Interfaces inspected | Welcome, Camera setup, Categories, Gameplay (Hand, Body and Object modes), Results, Comfort panel, Player panel ("Who am I?"), Teacher sign-in and Teacher page, Admin page, face registration, gesture feedback, mood and eye helpers, AR app (design only; see below) |
| Not inspected live | AR app (Unity is not installed: rated from the scripts and `ar/README.md` only); real-camera behaviour (lighting, distance, real children) |

> **Limitation:** Lec11 asks for 3–5 evaluators. This is **one** evaluator, so many problems are
> likely missed. Team members should each do an independent pass with the blank form at the end
> (ideally with the real webcam), then merge the lists and agree on severities.

## Findings

Evidence is what was observed in the browser on 2026-12-18 (element positions are CSS pixels at
1280 × 800). "Fixed" means the change is in the code **and** was re-checked as stated.

| ID | Heuristic | Interface | Issue | Evidence | Severity | Fix | Status |
|---|---|---|---|---|---|---|---|
| H-01 | H3 User control and freedom; H8 Aesthetic and minimalist design | Welcome (any long page) | The "How to scroll" tip covers the main **▶ Let's Play!** button, and the area under it blocks hand selection, so a child cannot start until they first learn to scroll | Button rect (68, 594, 328 × 104) lies inside the tip rect (16, 581, 400 × 203); the tip has `data-dwell-block` | 3 | Tip gets a hand-holdable **"Got it ✓"** button; only the text part blocks selection (`components/ScrollTutorialTip.tsx`) | **Fixed**: holding the simulated hand on "Got it ✓" closed the tip and stored `movemind.scrollTutorialDone = true` |
| H-02 | H1 Visibility of system status; H9 Help users recognize, diagnose and recover from errors | Gameplay, Categories, Results in Body and Object modes | A movement the recognizer **could not read** (low DollarPy score, ambiguous shape, unclear direction) produced no feedback: the child cannot tell "not seen" from "nothing to do" | Only recognised commands raised the `gesture-feedback` toast (`interaction/GestureFeedback.tsx`) | 3 | New "🤔 I didn't catch that. Try a bigger, smoother move." hint for those rejections only. Deliberate suppressions (arm raised/lowered, return stroke, refractory, tiny motion) stay silent (`interaction/retryHint.ts` + 2 unit tests) | **Fixed**: an injected `rejected/low_score` movement showed the hint; an injected `suppressed/return_stroke` showed nothing |
| H-03 | H10 Help and documentation; H6 Recognition rather than recall | Camera setup | With **Body moves** or **Object moves** selected, setup explains only hand-hold; the swipe/circle moves are first explained in the quiz itself | Setup page text listed only "Point to choose / Open hand to scroll" with `?technique=object` | 2 | Setup shows a note for the chosen technique: which moves do what, "draw the circle slowly" in object mode, hand-hold still works | **Fixed**: note present with `technique=object`, absent with `technique=hand` |
| H-04 | H1 Visibility of system status (and privacy) | Every student page | When the optional **Mood helper** or **Eye helper** is on, nothing on screen shows that the camera is reading the child's face (the mood banner only appears when the mood changes) | Header showed only the hand status and technique pills with both helpers on | 3 | Header pill "🙂 Mood helper on · 👀 Eye helper on" (or "calibrate in Comfort" when the eye helper is not calibrated) (`components/CameraHelpersPill.tsx`, `cameraHelpers.ts` + test) | **Fixed**: pill read "🙂 Mood helper on · 👀 Eye helper on: calibrate in Comfort"; disappears when both are off |
| H-05 | H2 Match between system and the real world | Teacher page → Learning preferences | "Hold time to select" is entered in **ms** (1500), a developer unit | Input `type=number`, value 1500, label "ms" | 2 | Shown and entered in **seconds** (1.5); still stored as ms | **Fixed**: input shows "1.5 seconds" |
| H-06 | H5 Error prevention; H4 Consistency and standards | Teacher and Admin → face registration | "Delete face photos" deletes at once, while deleting a question or a user asks for confirmation | `FaceRegistration.tsx` had no confirm; `TeacherPage`/`AdminPage` use `window.confirm` | 2 | Confirmation naming the person and the consequence | **Fixed** (code; type-checked). Not clicked in the browser to avoid deleting data |
| H-07 | H2 Match with the real world; H1 Visibility | Admin → Register a user | Stale text: "Face registration is added with the face identification feature (Milestone 5) and will also require consent" although the feature exists | Admin page text | 2 | Text now says where face sign-in is registered and that it never replaces the PIN | **Fixed** |
| H-08 | H9 Help users recover from errors | Teacher/Admin sign-in | "Wrong user or PIN" says what failed but not what to do | Message after PIN 0000 | 1 | "Wrong user or PIN. Check the name and try again; an administrator can set a new PIN." (no hint about which part was wrong, for security) | **Fixed** (backend message) |
| H-09 | H8 Aesthetic and minimalist design | Categories (and other pages) | The "We lost your hand" banner overlaps the page heading | Screenshot: banner over "What Do You Want to Learn?" | 1 | Possible: move the banner below the heading or into the header | Open (transient, cosmetic) |
| H-10 | H5 Error prevention (consent) | Comfort panel | A child can switch the **Mood/Eye helper** on by themselves; the consent decision belongs to an adult | Comfort panel rows are dwell buttons available to the student | 2 | Recommended: move both switches to the teacher's per-student preferences (guardian consent recorded) and keep only "Off" for the child | Open: design decision for the team |
| H-11 | H5 Error prevention; H7 Flexibility | Gameplay, Object mode | A fast circle with an object is rejected (detection runs ~10 fps, too few points) | Browser test 2026-12-18: a 1.3 s circle rejected, a ~2 s circle accepted | 2 | Mitigated by H-03 (setup says "draw the circle slowly") and H-02 (retry hint) | Mitigated |
| H-12 | H8 Aesthetic and minimalist design; H2 Match with the real world | Gesture feedback toast | Children saw recognizer details ("DollarPy shape: line_h · distance 0.42") | Toast second line | 1 | Details shown only in development builds (needed for the TA demo); production builds show only the move and its action | **Fixed** |
| H-13 | — (cannot be rated yet) | AR Shape Quest | Not run, so target size of the shapes on a phone, readability of the floating text and tracking robustness cannot be judged. Positive by design: "Card lost" status (H1), a wrong tap names the shape (H9) | `ar/README.md` | — | Rate during the Unity test (MANUAL_TESTING.md §6) | Pending |

### Things that already follow the heuristics (observed)

- **H1:** live hand status pill ("Looking for hand / Hand lost"), dwell progress rings, technique pill
  ("Object moves: tracking sports ball"), experiment badge while logging.
- **H3:** Pause in the quiz, Home pill, hand-hold works in every technique as a fallback, every camera
  helper can be turned off at once.
- **H4:** the same move vocabulary (swipe left/right/up, circle) on Categories, Gameplay and Results.
- **H5:** cooldowns after each selection and screen change; return-stroke suppression; Start
  Learning locked until the movement test passes; confirmations for deleting questions and users.
- **H9:** sign-in errors and camera permission help in plain words.

## Blank form for evaluators 2–5

Copy this table, work alone, then merge (Lec11).

| ID | Heuristic (H1–H10) | Interface / screen | Issue | Evidence (screenshot name, steps) | Severity 0–4 | Proposed fix |
|---|---|---|---|---|---|---|
| | | | | | | |

Heuristics: H1 Visibility of system status · H2 Match between system and the real world ·
H3 User control and freedom · H4 Consistency and standards · H5 Error prevention ·
H6 Recognition rather than recall · H7 Flexibility and efficiency of use · H8 Aesthetic and
minimalist design · H9 Help users recognize, diagnose and recover from errors · H10 Help and
documentation.
