# MoveMinds: Technique Experiment Protocol (requirements 9 and 10)

Compares the two camera interaction techniques that use DollarPy:

| Condition | Technique | Input |
|---|---|---|
| **Object** | YOLO11n detection + centroid tracking + DollarPy ($P) | The participant moves a ball, apple, orange, cup or bottle |
| **Skeleton** | MediaPipe Pose + DollarPy ($P) | The participant moves their arm (wrist trajectory) |

Both conditions use the same moves and actions: 👈/👉 swipe = highlight the previous/next
answer, 👆 swipe up = choose / next, 🔄 circle = repeat the question. Hand-hold (dwell) stays
available but **must not be used for the task** (the observer counts it if it happens).

> **No results exist yet.** Nothing in this folder is data. The workbook and the ANOVA report stay
> empty until real, consented sessions have been run.

## 1. Research question and hypotheses

- **RQ:** Do children and teachers complete MoveMinds tasks faster, with fewer errors and more
  satisfaction with object-based or with skeleton-based interaction?
- For each measure *m* (time, correct answers, errors, attempts, acceptance rate, recognition
  accuracy, satisfaction): **H0:** mean *m* is the same for both techniques; **H1:** the means differ.
  α = 0.05, two-sided.

## 2. Design

- **Within-subjects:** every participant uses both techniques (one factor, two levels).
- **Counterbalanced order** (fixed in advance in the workbook, *Participants* sheet):
  P01 Object→Skeleton, P02 Skeleton→Object, P03 Object→Skeleton, P04 Skeleton→Object,
  P05 Object→Skeleton. With 5 people one order has 3 participants; assign IDs in arrival order.
- **Participants:** 5 (mix of children aged 6–10 and teachers; record the role). Only people who
  consented (and, for children, whose guardian consented). No one who would be uncomfortable
  standing or moving their arm for ~5 minutes.
- **Analysis:** one-way repeated-measures ANOVA per measure (`evaluation/anova.py`, and the same
  formulas in the workbook's *ANOVA* sheet). With two levels this equals a paired t-test (F = t²).

## 3. Consent requirements (before any session)

| Who | What is needed | Where it is recorded |
|---|---|---|
| Child participant | **Written consent from a parent/guardian** + the child's own spoken agreement ("Do you want to play a game with the camera?"). The child may stop at any time without a reason | Paper form kept by the team (not in Git); *Participants* sheet column "Consent recorded" = Y |
| Teacher participant | Written consent | Same |
| School (if run at a school) | Permission from the school/teacher in charge | Team records |

The consent form must state, in plain words:

1. What happens: two short games controlled by moving an arm or an object in front of a webcam, about 15–20 minutes in total.
2. What is recorded **automatically**: an anonymous ID (P01–P05), times, which moves were recognised or rejected, and the quiz answers. **No video, photo, name or face data is stored** by the experiment logging.
3. What the observer writes down: unintended actions, whether help was needed, the answers to 5 short questions, and what the participant says (feedback, without the name).
4. Optional photos/videos for the course report are taken **only if separately ticked**, must not show a child's face unless the guardian agrees, and are stored outside GitHub.
5. Data are used only for the CS484 course project, kept until the grade is final, then deleted.
6. Taking part is voluntary; stopping has no consequence; data of a participant who withdraws are deleted.
7. Contact person on the team.

Face identification, mood helper and eye helper are **switched off** for the experiment (they are not part of it).

## 4. Equipment and room

- Laptop with Chrome or Edge, a webcam at screen height (720p or better), good front lighting, no window behind the participant.
- About 1.5–2 m between participant and camera; the participant's upper body and both arms visible.
- Objects: a single-coloured ball (or an orange/apple, cup or bottle). Remove other balls, cups and bottles from the camera view.
- Backend started with the object technique installed (`INSTALL.md` §2), frontend running.
- Workbook `evaluation/MoveMinds_Experiment.xlsx` open on a second device or printed recording sheet (§9).

## 5. Before each participant (observer checklist)

- [ ] Consent form signed (and child agreed). Consent = Y in *Participants*.
- [ ] Participant ID assigned (next free P01–P05); order read from the *Participants* sheet.
- [ ] A **new browser tab** (so the game starts as a Guest at the Easy level; admin setting "Allow Guest play" on).
- [ ] Mood helper and Eye helper **Off** (Comfort panel; no "Mood/Eye helper on" pill in the header).
- [ ] Sounds on, hold time default.
- [ ] Clock/stopwatch ready (backup only; the app logs times).

## 6. Procedure (per participant, ~15–20 min)

| Step | Time | What happens |
|---|---|---|
| 1 | 2 min | Welcome, consent check, explain that we test the game, not them (script A) |
| 2 | 1 min | Open `http://localhost:5173/?participant=P0X&technique=<first>`; the badge "● Experiment P0X · object/skeleton · recording" appears bottom-left |
| 3 | 2 min | Camera setup page: hand test (needed to unlock the app); read the technique note on the setup page |
| 4 | 3 min | **Practice** with the first technique: demonstrate each move once (script B), then the participant plays **one round of Science World** |
| 5 | 3 min | **Measured task**, first technique: from the Categories page open **Math Adventures** with swipes and complete the 5-question round with moves only. Observer counts unintended commands and help |
| 6 | 1 min | Satisfaction questions S1–S5 for this technique (script C) |
| 7 | 1 min | Switch technique in the **same tab**: Comfort → "How do you want to play?" → the second technique (the badge changes). Alternative: open `http://localhost:5173/?participant=P0X&technique=<second>`; after a reload the camera setup check must be repeated. The participant ID is kept in the tab |
| 8 | 6 min | Steps 4–6 with the second technique |
| 9 | 2 min | "Which way did you like more, and why?" Write the words in *Feedback*. Thank the participant |

Notes:
- The practice round is a different subject (Science World), so the measured Math round stays at
  the Easy level for both techniques (levels change only after two strong rounds in a row in the
  same subject).
- If the participant cannot complete the measured round within 5 minutes, stop it: *Completed* = 0.
- If tracking fails completely (camera/lighting), fix it, note it in *Observer notes*, and restart that condition.

## 7. Participant instructions (scripts, read aloud)

**A. Welcome (child version)** — "Hi! Today you will help us test a learning game. You can play
it by moving your arm or a ball. If the game does not understand you, that is the game's fault,
not yours. You can stop whenever you want. Shall we start?"

**A. Welcome (teacher version)** — "We are comparing two ways of controlling MoveMinds: moving
an object, and moving your arm. We measure the interface, not you. Please think aloud if
something surprises you. You can stop at any time."

**B. Teaching the moves (same words for both techniques)**
- Object: "Hold the ball in front of you." Skeleton: "Hold your hand up in front of your chest."
- "Move it to the right, like this: the light moves to the next answer. To the left goes back."
- "Move it **up** to choose the answer. After the answer, move it up again for the next question."
- "Draw a slow circle to hear the question again."
- "Move back to the middle slowly; quick moves back are ignored."
- "If you see 'I didn't catch that', just try again with a bigger, smoother move."

**C. Satisfaction (after each technique)** — "I will read five sentences. Point to the face that
fits: 😞 1 = not at all … 😀 5 = yes, a lot."

| Item | Sentence |
|---|---|
| S1 | It was easy to make the game do what I wanted. |
| S2 | The game understood my moves. |
| S3 | My arm (or hand) did not get tired. |
| S4 | Playing this way was fun. |
| S5 | I would like to play this way again. |

## 8. Measures

| Measure | Source | Definition |
|---|---|---|
| Time (s) | **Log** | `round.start` → `round.end` of the measured Math round |
| Completed (1/0) | Observer | 1 = finished the round without the observer's help |
| Correct answers (0–5) | **Log** | `round.end` correct |
| Wrong answers | **Log** | 5 − correct |
| Unintended commands | Observer | A command the participant did not mean (e.g. highlight moved when they were just lowering the arm) |
| Errors (total) | Formula | wrong answers + unintended commands |
| Attempts | **Log** | Movements classified during the round (recognised + rejected) |
| Accepted gestures | **Log** | Commands that changed the screen during the round |
| Rejected movements | **Log** | Movements rejected by DollarPy/direction checks |
| Acceptance rate | Formula | Accepted / Attempts |
| Recognition accuracy | Formula | (Accepted − Unintended) / Attempts |
| Satisfaction (1–5) | Participant | Mean of S1–S5 |
| Feedback | Participant | Their own words |

## 9. Recording checklist (observer, per condition)

Print one per participant. Use only the participant ID.

```
Participant: P0__   Role: child / teacher   Age group: ____   Date: ________
Order: OS / SO      Consent recorded: Y / N

                         | 1st technique: ________ | 2nd technique: ________
-------------------------+-------------------------+------------------------
Practice round done      |  [ ]                    |  [ ]
Measured round completed |  1 / 0                  |  1 / 0
Unintended commands      |  tally: ______          |  tally: ______
Used hand-hold instead   |  tally: ______          |  tally: ______
Observer help given      |  Y / N  what: ______    |  Y / N  what: ______
Tracking problems        |  ________________       |  ________________
S1 S2 S3 S4 S5 (1–5)     |  _ _ _ _ _              |  _ _ _ _ _
Participant's words      |  ________________       |  ________________
```

After the session:
- [ ] Log file exists: `backend/sessions/P0X.jsonl` (local only, gitignored; never commit it).
- [ ] Optional photos/videos only if consented, stored outside the repository.

## 10. After all sessions: from logs to results

```powershell
# 1. Fill the blue (logged) cells from the automatic logs (empty cells only)
python -m evaluation.summarize_sessions --into evaluation/MoveMinds_Experiment.xlsx

# 2. Type the yellow cells by hand: Participants (role, age group, consent, date),
#    Measurements (Completed, Unintended commands, Feedback, notes), Satisfaction (S1–S5)

# 3. Open the workbook in Excel: Summary and ANOVA sheets recalculate (formulas)

# 4. Statistics report + charts
python -m evaluation.anova --workbook evaluation/MoveMinds_Experiment.xlsx --out evaluation/output
```

`evaluation/output/` and `backend/sessions/` are gitignored. Report in the documentation: the
descriptives (n, mean, SD per technique), F, df, p and partial η² for each measure, H0/H1
decision, the participants' feedback, and the limitations below.

## 11. Limitations to report

- n = 5: very low power; non-significant ≠ equal. Exploratory; several measures, no correction.
- Children and teachers pooled; individual values should be shown.
- Counterbalancing reduces, but does not remove, order/learning effects (3 vs 2 per order).
- One room, one camera, one lighting set-up; real classrooms differ.
- The observer counts unintended commands by judgement; ideally two observers.
