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

**Status column:**
- **Implemented:** the code exists and was tested; the evidence is in `PROJECT_STATUS.md`.
- **Planned:** designed here, built in the named milestone.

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

### S3. Object-based interaction: YOLO + DollarPy (Milestone 3)

**Shared gesture vocabulary:** S3 and S4 use the same gestures and actions, so the two interaction techniques can be compared in the experiment.

| Gesture | Action in the "Move & Answer" activity |
|---|---|
| `Swipe_Left` | Choose the left answer card |
| `Swipe_Right` | Choose the right answer card |
| `Swipe_Up` | Next question (after feedback) |
| `Swipe_Down` | Scroll down (on reading/explanation pages) |
| `Circle` | Hear / show the question again |

DollarPy recognises the **shape** (horizontal line, vertical line, circle). The **direction** comes from the ordered trajectory (first → last point). The final label combines both, e.g. vertical + upward = `Swipe_Up`.

| Stage | Description |
|---|---|
| Initial state | "Move & Answer: Object mode". Question "Is 7 + 5 = 12?" with two cards: ✗ No (left) and ✓ Yes (right). Camera preview in a corner; status "Show me your ball" |
| User objective | Omar wants to answer "Yes" by moving a ball |
| User interaction | Omar holds a ball (COCO class `sports ball`) and moves it from left to right |
| Detection | Browser sends small frames over the WebSocket. YOLO (Ultralytics, `yolo11n.pt` as in the course lab) detects `sports ball` 0.82; ByteTrack keeps **ID 3** across frames; box, class, confidence and ID are drawn in the preview |
| Recognition | Centre points of ID 3 form a trajectory. Movement starts above a speed threshold and ends when the ball stops. **DollarPy** → `horizontal` (score above threshold); direction check: x increased → `Swipe_Right` |
| Application action | Selects the right card (✓ Yes) and checks the answer |
| Visible feedback | Toast "Ball moved right → Yes"; the card turns green with ✓; star and sound |
| Final outcome | Answer recorded; a `Swipe_Up` (or hand-hold Next) goes to the next question. Ball lost or still → no action; repeated movement within the 1.5 s cooldown → ignored |

### S4. MediaPipe skeleton interaction: Pose + DollarPy (Milestone 3)

| Stage | Description |
|---|---|
| Initial state | Same activity in "Body mode"; skeleton overlay in the preview; status "Move your right hand" |
| User objective | Lina wants to answer "No" (left card) |
| User interaction | Lina moves her right wrist from right to left in front of her body |
| Detection | MediaPipe Pose (browser) gives 33 landmarks per frame; the wrist landmark (16) is tracked and normalised by shoulder width; frames stream over the WebSocket |
| Recognition | Backend builds the wrist trajectory → **DollarPy** `horizontal` → direction: x decreased (mirrored view) → `Swipe_Left` |
| Application action | Selects the left card (✗ No) and checks the answer |
| Visible feedback | "Right hand moved left → No"; card highlighted; feedback as in S3 |
| Final outcome | Same as S3. A `Circle` gesture repeats the question. Hand-hold still works throughout as a fallback |

### S5. Face identification and authorised registration (Milestone 5)

| Stage | Description |
|---|---|
| Initial state | Welcome screen, "Look at the camera to start" |
| User objective | A known student starts quickly; an unknown child is registered safely |
| User interaction | The child looks at the camera |
| Detection | Face detected in the frame |
| Recognition | Compared with `registered_faces/students/*`. **Known** → `student_002`. **Unknown** → no match above the threshold |
| Application action | Known: load the context (as S2). Unknown: "I don't know you yet. You can play as a Guest." Guest = default content, nothing stored, no privileges. The teacher enters a PIN → **Register** → consent checkbox → capture a reference photo → name, ID, role → saved to the folder and database |
| Visible feedback | Name and avatar shown / "Guest" badge / "Registered ✓" |
| Final outcome | The newly registered child is recognised in the next session. Teacher/admin interfaces always also require the PIN |

### S6. Facial expression adaptation (Milestone 5)

| Stage | Description |
|---|---|
| Initial state | Lina is answering questions; expression monitoring is on (teacher preference, guardian consent) |
| User objective | Keep learning even when it gets hard |
| User interaction | Lina answers two questions wrong and frowns |
| Detection | Face crop analysed a few times per second (DeepFace, as in the course lab) |
| Recognition | Over a stability window (e.g. 3 s) "sad/angry" is the majority with confidence ≥ threshold; cooldown not active |
| Application action | Supportive adaptation: calm light-blue theme, message "Tricky one! Want a hint or a short break?", **Hint** and **Break** buttons (hand-hold) |
| Visible feedback | Colour change, message, gentle sound (if sounds are on) |
| Final outcome | Lina takes the hint and answers correctly. When neutral or happy is stable again, the theme returns to normal. Nothing is stored for grading |

### S7. Gaze heatmap and highlight (Milestone 5)

| Stage | Description |
|---|---|
| Initial state | Question with four answer cards in a 2×2 layout; gaze calibrated (look at 5 dots) |
| User objective | The interface supports where the child is attending (without moving buttons) |
| User interaction | Omar looks mostly at the top-left area for several seconds |
| Detection | Iris/pupil position per frame → screen coordinates; blinks and missing faces discarded |
| Recognition | Window of valid samples (e.g. 10 s, minimum valid count) → share per region (TL, TR, BL, BR); TL above the dominance threshold |
| Application action | **Option 3:** the element in the top-left region gets a soft glow/pulse. No buttons move |
| Visible feedback | Glow around the top-left card |
| Final outcome | Gaze points saved for the session; the teacher sees a heatmap over the real app screenshot (course `Heatmap.ipynb` method). Gaze is not treated as proof of interest or understanding |

### S8. AR shapes on the desk (Milestone 4)

| Stage | Description |
|---|---|
| Initial state | AR activity open; a printed image-target card lies on the desk (course lab: Unity + Vuforia image target) |
| User objective | Find the shape the app asks for |
| User interaction | The camera sees the card on the desk |
| Detection | Image target detected and its pose estimated |
| Recognition | Target ID → the activity's shape set |
| Application action | A cube, a sphere and a pyramid appear anchored on the card; question "Find the pyramid!" |
| Visible feedback | 3D objects stay on the desk as the camera moves; the chosen object bounces green or shakes |
| Final outcome | Correct answer scored; next shape question. Card lost → objects hidden + "Show the card again" |

---

## 3. What changed from Phase 1

| Phase 1 | Phase 2 corrected |
|---|---|
| One concrete scenario (Omar, maths, at home) | Conceptual + concrete scenarios for student, teacher and admin |
| Teacher only helps with camera permission | Teacher creates, assigns and monitors content (S1) |
| Same content for every child | Individual context per student (S2) |
| Gestures described without an outcome | Each recognition scenario ends in an application action and feedback (S3–S8) |
