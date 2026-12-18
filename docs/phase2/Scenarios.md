# MoveMinds: Scenarios (Phase 2, corrected)

Lecture 3 distinguishes **conceptual scenarios** (what people want to do, no interface details) from
**concrete scenarios** (the same story with interface and technology details). Each feature
scenario below follows the 8 stages requested by the TA:

1. Initial state
2. User objective
3. User interaction
4. Detection
5. Recognition
6. Application action
7. Visible feedback
8. Final outcome

A recognition label on its own is never the end of a scenario: every scenario ends in a change
inside MoveMinds.

**Status:** S1–S2 implemented and verified in the browser; S3–S9 implemented and simulated-tested
(not yet with the real webcam or real children). Evidence is in `PROJECT_STATUS.md`.

**Personas (fictional, for design only; not survey participants):**
- **Lina**, 7, grade 2. Beginner reader; likes shapes; tires quickly.
- **Omar**, 9, grade 4. Confident in maths; likes moving around.
- **Ms. Hana**, grade 2–4 class teacher. Comfortable with a laptop; little time during class.
- **Mr. Karim**, the school's IT coordinator (admin).

---

## 1. Conceptual scenarios (no interface details)

**C1. Teacher: personalised content.**
Ms. Hana notices Lina struggles with reading but enjoys shapes, while Omar finds the standard maths too easy. Before the lesson she prepares a few easy shape questions for Lina and harder maths for Omar. During the lesson each child gets their own content, and afterwards she checks how each did and changes Lina's material for next week.

**C2. Student: learning by moving.**
Lina wants to play the learning game the teacher set for her. She starts it, the game recognises her, and she answers questions by moving her hand or body. When she is right she gets praise; when she is wrong she sees the right answer and can carry on without feeling bad.

**C3. Admin: a new child joins.**
A new child, Youssef, joins the class. His parents sign the consent form. Mr. Karim adds him to the system as a student in Ms. Hana's class, so that from the next lesson Youssef is recognised and receives the content his teacher assigns.

---

## 2. Concrete scenarios

### S1. Teacher creates and assigns personalised content (context-based CRUD): Milestone 2

| Stage | Description |
|---|---|
| Initial state | Teacher interface open (mouse + keyboard), after the teacher PIN. Student list shows Lina (Easy, theme Mint) and Omar (Medium, theme Sun) |
| User objective | Give Lina beginner shape questions and Omar harder maths |
| User interaction | **Questions** tab → **New question**: Shapes, Easy, "Which shape has 3 sides?", choices Triangle/Square/Circle, answer Triangle → **Save**. **Assignments** → Lina → assign that question + subject Shapes (Easy). Omar → assign subject Maths, level Hard |
| Detection | Form validation (prompt filled, 2–4 choices, answer is one of the choices) |
| Recognition | Backend checks the role (teacher) and that both students belong to Ms. Hana |
| Application action | Question saved in `content_items`; assignments saved in `assignments`; each student's **context** now differs |
| Visible feedback | "Saved ✓" toast; the assignment list shows "Lina: Which shape has 3 sides? (Shapes, Easy)" |
| Final outcome | Next time Lina plays she sees only Shapes with her new question first, in her Mint theme; Omar sees only Maths at Hard level in his Sun theme. After **Unassign** or **Delete**, Lina's content returns to her default. All changes survive an app restart |

### S2. Student starts and receives individual content (context awareness): Milestone 2

| Stage | Description |
|---|---|
| Initial state | Welcome screen, camera on, no player selected |
| User objective | Lina wants to play her lesson |
| User interaction | Lina's Bluetooth wristband is near the PC (or, later, she looks at the camera for face ID; or the teacher picks her as a demo player) |
| Detection | Computer Bluetooth scan finds her device (Milestone 5: face detected) |
| Recognition | Device → UserID `MM-LINA` → role **student** |
| Application action | `GET /api/users/MM-LINA/context` loads her context: role, level per subject, assigned subjects and questions, theme, dwell time, sounds |
| Visible feedback | "Hi, Lina!" pill; interface switches to her Mint theme; the subject screen shows only **Shapes** with a "From Ms. Hana" badge |
| Final outcome | Lina plays her assigned questions at her level; her round is saved to her own progress |

### Shared move vocabulary (S3 and S4)

S3 and S4 use the **same moves and the same actions**, so the two techniques can be compared in the
experiment (S9). One dispatcher (`frontend/src/interaction/commands.ts`) applies them, with a 0.9 s
cooldown so one movement never triggers two actions.

| Move | Categories / Results | Quiz |
|---|---|---|
| 👈 / 👉 swipe left / right | Highlight the previous / next card | Highlight the previous / next answer |
| 👆 swipe up | Open the highlighted card | Choose the highlighted answer; after feedback: next question |
| 🔄 circle | — | Repeat the question (spoken if sounds are on) |
| 👇 swipe down | Scroll down | Scroll down |

DollarPy ($P) recognises the **shape** (horizontal line, vertical line, circle, wave). The
**direction** comes from the ordered trajectory (first → last point, mirrored view), because a
point-cloud recognizer cannot tell left from right. Hand-hold keeps working in every mode.

Status of S3–S9: **implemented and simulated-tested** (evidence in `PROJECT_STATUS.md`); none has
yet been tested with real children or the real webcam (steps in `MANUAL_TESTING.md`).

### S3. Object-based interaction: YOLO + DollarPy

| Stage | Description |
|---|---|
| Initial state | Comfort → "How do you want to play?" = **⚽ Object moves**. Math quiz "What is 2 + 3?" with answers 4, 5, 6; header pill "⚽ Object moves: show a ball, cup, bottle or fruit"; camera preview in the corner |
| User objective | Omar wants to answer "5" using the ball in his hand |
| User interaction | He holds the ball up, moves it to the right (answer 5 highlighted), then moves it up |
| Detection | The browser sends 320 px frames (≤ 12 fps) over `/ws/vision`. **YOLO11n** (course `YOLOV11.ipynb`) detects `sports ball` (conf ≥ 0.25); the centroid tracker locks onto it (track ID kept while it moves, other balls ignored). Box, label, confidence and ID are drawn in the preview; the pill says "tracking sports ball" |
| Recognition | The ball's centre points form a movement that starts when it moves and ends when it stops. **DollarPy** → `line_h`, direction x increased → `swipe_right`; then `line_v`, upward → `swipe_up`. A quick move back to the middle is a return stroke and is ignored |
| Application action | `swipe_right` highlights the next answer; `swipe_up` chooses it and the game checks it |
| Visible feedback | Toast "👉 Swipe right → Highlighted “5”", then "👆 Swipe up → Chose “5”"; the answer turns green, star and sound. An unreadable movement shows "🤔 I didn't catch that. Try a bigger, smoother move." |
| Final outcome | The answer is recorded in the round; another swipe up goes to the next question. Ball lost → pill "object lost…" and no action |

### S4. MediaPipe skeleton interaction: Pose + DollarPy

| Stage | Description |
|---|---|
| Initial state | Same quiz in **🧍 Body moves**; skeleton drawn on the preview; pill "🧍 Body moves: swipe or circle" |
| User objective | Lina wants to hear the question again, then answer "Cat" (the answer to the left of the highlighted one) |
| User interaction | She draws a slow circle with her right hand, then swipes left and up |
| Detection | MediaPipe Pose (browser, ~15 Hz, 33 landmarks) gives wrist and shoulder points; they stream over `/ws/gestures` |
| Recognition | The backend normalises the wrist path by shoulder width and segments it. **DollarPy** → `circle` → `circle`; `line_h` + x decreased (mirrored) → `swipe_left`; `line_v` + upward → `swipe_up`. Raising the arm from rest is not a swipe |
| Application action | Circle repeats the question; swipe left highlights "Cat"; swipe up chooses it |
| Visible feedback | "🔄 Circle → Question repeated" (and spoken), "👈 Swipe left → Highlighted “Cat”", then correct/incorrect feedback |
| Final outcome | Same as S3. Hand-hold still works as a fallback |

### S5. Face identification and authorised registration

| Stage | Description |
|---|---|
| Initial state | Ms. Hana (signed in with her PIN) opens Lina's card on the Teacher page; Lina's guardian consent is recorded by the admin |
| User objective | Lina should start as herself without typing; a child who is not registered gets nothing |
| User interaction | Ms. Hana ticks the consent box, Lina looks at the camera → **Take photo & register** → **Check it works**. Later, Lina opens Player → **📷 Who am I?** |
| Detection | One 480 px frame from the shared camera stream goes to the local backend; DeepFace finds faces (OpenCV detector, ≥ 48 px, confidence ≥ 0.5). No face / several faces → stop |
| Recognition | SFace embedding compared with the photos in `registered_faces/students/<id>/` (cosine distance ≤ 0.55). **Known** → Lina's user ID; **unknown** → "Unknown User" |
| Application action | Known student → her profile and context load (theme, levels, assigned questions). Known teacher/admin → name preselected on the PIN screen (the PIN is still required). Unknown → nothing opens |
| Visible feedback | "🦊 Hello Lina!" / "Unknown User. Ask your teacher to register you." / "Recognised as Lina (distance 0.31)" on the Teacher page |
| Final outcome | Lina plays with her own content. Her photos stay on the school computer and are deleted with "Delete face photos" or when her account is deleted |

### S6. Facial expression adaptation (mood helper)

| Stage | Description |
|---|---|
| Initial state | Lina is in a quiz; the **Mood helper** is on (Comfort, with consent); pill "🙂 Mood helper on" |
| User objective | Keep learning when it gets hard |
| User interaction | After two wrong answers Lina frowns for several seconds |
| Detection | One frame every 1.5 s → DeepFace expression model (course `facial-expression.ipynb`), local |
| Recognition | Expressions are grouped into happy / sad / angry / neutral. The state changes only when **3 of the last 4** observations agree, average confidence ≥ 0.35, and 15 s have passed since the last change. These are uncertain observations, not confirmed emotions |
| Application action | Sad → calm light-blue theme + supportive sentence; angry → "This one is tricky. Want some help?" with **Hint** (greys out one wrong answer), **Break** (pauses) or **I'm OK**; happy → praise and a sound |
| Visible feedback | Colour change and the banner |
| Final outcome | Lina takes the hint and answers. Back to normal after neutral is stable or 10 s without a face. Turning the helper off restores her own theme at once. Nothing is stored; scores are unaffected |

### S7. Gaze: calibration, regions, highlight, heatmap (eye helper)

| Stage | Description |
|---|---|
| Initial state | Comfort → **Eye helper** on → **⭐ Calibrate**: Omar looks at 9 stars (≈1.8 s each) |
| User objective | The screen gently supports the part Omar is looking at, without moving anything |
| User interaction | During a question Omar looks mostly at the top-right quarter for about 10 s |
| Detection | MediaPipe Face Landmarker (478 points incl. iris) at ~15 Hz on the shared stream; blinks (lid openness < 0.16) and missing faces are not observations |
| Recognition | Iris offsets + head position → screen point through the calibration (ridge regression). In a 10 s window a region is dominant only with ≥ 60 valid samples, ≥ 50 % valid, ≥ 40 % share and a 10-point lead over the next region |
| Application action | The top-right quarter gets a soft glow; nothing moves or is selected |
| Visible feedback | Glow; with **🗺️ Gaze map** a heat overlay over the real page and the share per region |
| Final outcome | The teacher can save the points and draw the course `Heatmap.ipynb` KDE over a screenshot (`tools/gaze_heatmap.py`). Gaze is not treated as interest, understanding or preference |

### S8. AR shapes on the desk (Shape Quest)

| Stage | Description |
|---|---|
| Initial state | The Unity AR app is open on a phone/webcam; the printed course image target `8q9pe` lies on the table |
| User objective | Lina wants to find the shape the app asks for |
| User interaction | She points the camera at the card, then taps a shape |
| Detection | Vuforia detects the image target (database `HCI`) and its pose |
| Recognition | Target `8q9pe` found → tracking status "tracked"; a tap is a raycast onto one of the shapes |
| Application action | 3 shapes (4 at Medium/Hard, level optionally loaded from `/api/context/{id}`) stand on the card; question "Tap the ball!"; the tapped shape is checked |
| Visible feedback | Correct: it jumps and spins, star +1. Wrong: it shakes and says "That is the cube. Try again!". Card lost: "Card lost: point the camera at the stones card" and taps are ignored |
| Final outcome | Next question. Status: **implemented, not built or run** (Unity not installed on the development PC) |

### S9. Comparing techniques in the experiment (automatic logging)

| Stage | Description |
|---|---|
| Initial state | A consented participant (ID P03, order Object → Skeleton) starts at `/?participant=P03&technique=object`; the badge "● Experiment P03 · object · recording" is visible |
| User objective | The team wants comparable measures of both techniques without recording video or names |
| User interaction | P03 practises one Science round, then does the measured Math round with object moves, answers S1–S5, then repeats with body moves |
| Detection | Every movement report (recognised / rejected / ignored), command and quiz event is captured in the browser |
| Recognition | The logger keeps only the ID, technique, times and results (names, user IDs and images are dropped by the backend) |
| Application action | Events are sent every 2 s to `/api/experiment/log` and appended to `backend/sessions/P03.jsonl` (local, gitignored) |
| Visible feedback | The badge; the game itself behaves normally |
| Final outcome | `evaluation/summarize_sessions.py` fills the logged cells of the workbook; observer and questionnaire cells are typed; the workbook and `evaluation/anova.py` compute the repeated-measures ANOVA |

---

## 3. What changed from Phase 1

| Phase 1 | Phase 2 corrected |
|---|---|
| One concrete scenario (Omar, maths, at home) | Conceptual + concrete scenarios for student, teacher and admin |
| Teacher only helps with camera permission | Teacher creates, assigns and monitors content (S1) |
| Same content for every child | Individual context per student (S2) |
| Gestures described without an outcome | Each recognition scenario ends in an application action and feedback (S3–S8) |
