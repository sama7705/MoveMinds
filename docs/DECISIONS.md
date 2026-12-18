# Decisions log

| Date | Decision | Reason / source |
|---|---|---|
| 2026-12-18 | Project name **MoveMinds**; code identifiers keep "movemind" | Team decision; avoids breaking existing IDs and DB |
| 2026-12-18 | DollarPy ($P) for both object and skeleton gestures; direction from ordered points | Team decision; course lab uses DollarPy |
| 2026-12-18 | Teachers/admins may use mouse and keyboard; students use gestures | Team decision; PACT (adult desk tasks) |
| 2026-12-18 | Face ID is added alongside Bluetooth, never replacing it; adults also need a PIN | Team decision; privacy requirement |
| 2026-12-18 | Gaze adaptation = Option 3 (highlight/animate) | Team decision; does not move dwell targets |
| 2026-12-18 | Experiment compares 2 techniques: object (YOLO+DollarPy) vs skeleton (MediaPipe+DollarPy) | Lab 2/9 brief "compare 2 interaction techniques" |
| 2026-12-18 | Shared gesture vocabulary: Swipe_Left/Right = choose left/right card, Swipe_Up = next, Swipe_Down = scroll, Circle = repeat question | Makes the two techniques comparable (Scenarios S3/S4); final check in Milestone 3 |
| 2026-12-18 | Raw recordings, DB, faces, experiment data excluded from Git | Privacy of children |
| 2026-12-18 | AR: course technique is Unity + Vuforia (separate app); integration approach decided in Milestone 4 | `No Device Attached.docx`, Unity package |
| 2026-12-18 | Context stored per student in SQLite (`profiles`, `content_items`, `assignments`, `settings`) next to `players` | Requirement 1–2; reuses the existing database and player IDs |
| 2026-12-18 | Teacher/admin sign-in = name + PIN (salted PBKDF2), tokens in memory | Privileged access never automatic; no new dependency |
| 2026-12-18 | Students pick themselves from the class list or Bluetooth; class list wins in that tab | Gives schools without wristbands a way in; Bluetooth kept |
| 2026-12-18 | The lab "Boy/Girl" example contexts were not used; context = what the teacher assigns + preferences | No gender data is needed for learning; less personal data about children |
| 2026-12-18 | Teacher and admin pages use the default theme and mouse cursor | Adults' desk task; the student theme stays the child's |
| 2026-12-18 | Private GitHub repo `sama7705/MoveMinds`; work split into packages with file ownership | Team collaboration with few merge conflicts (`docs/TASK_DISTRIBUTION.md`) |
| 2026-12-18 | A class-list student the server no longer knows is cleared, never recreated | Found in the clean-clone test: a stale tab recreated a deleted student |
| 2026-12-18 | Final vocabulary: swipe left/right = highlight previous/next card, swipe up = choose / open / next, swipe down = scroll, circle = repeat question (spoken if sounds are on); wave = no action | Gameplay review: a child can finish a full quiz with 4 moves; up is "choose" because the highlighted card is already chosen by left/right |
| 2026-12-18 | DollarPy classes = shapes (line_h, line_v, circle, wave); direction comes from the ordered trajectory | $P compares unordered point clouds, so it cannot tell left from right (shown by a test) |
| 2026-12-18 | `min_score` 0.42 → 0.6 | Synthetic evaluation: random-walk false accepts fell from many to 2/40 while swipes stayed at 37–38/40 (synthetic, not recorded data) |
| 2026-12-18 | Return stroke (opposite swipe within 1 s) is ignored, both techniques | Bringing the hand/object back to the start otherwise triggers the opposite command |
| 2026-12-18 | Raising the arm from rest / lowering it to rest is not a swipe (skeleton) | Children raise and drop the arm all the time |
| 2026-12-18 | YOLO: `predict` + own centroid tracker instead of ByteTrack | ByteTrack lost a fast-moving object and gave it a new ID |
| 2026-12-18 | Browser owns the camera; object mode streams 320 px JPEG frames over `/ws/vision` (≤12 fps, one frame in flight, 3 s reply watchdog) | One process opens the webcam; no second capture in Python |
| 2026-12-18 | Technique switch in the Comfort panel (hand hold / body moves / object moves); `?technique=` for experiments | Experiment needs both techniques with identical tasks |
| 2026-12-18 | Open-palm scrolling is off in body-moves mode (swipe down scrolls) | Arm swipes are made with an open hand and dragged the page |
| 2026-12-18 | Face ID with DeepFace SFace + OpenCV detector, cosine distance ≤ 0.55 (DeepFace's own threshold is 0.593) | No identification lab; reuses the expression lab's library; small model, runs on CPU; stricter = look-alikes become Unknown User |
| 2026-12-18 | Face embeddings only in memory; reference photos only in gitignored `registered_faces/`; deleted with the user | Biometric data of children stays on the school computer |
| 2026-12-18 | Mood helper is opt-in, 3-of-4 stability + 15 s cooldown, calm theme as an overlay attribute | Expressions are uncertain; the student's theme must come back unchanged |
| 2026-12-18 | Gaze = MediaPipe Face Landmarker iris points in the browser + 9-point calibration (ridge regression) | No pupil-tracking lab; reuses the MediaPipe stack and the one camera stream; no extra install |
| 2026-12-18 | Dominant region needs ≥ 60 valid samples (≥ 50 % of the window), ≥ 40 % share and a 10-point lead | Avoids highlighting from blinks, missing faces or spread-out looking |
| 2026-12-18 | Experiment = within-subjects, counterbalanced (OS/SO alternating), practice in Science World, measured round in Math Adventures | Same task for both techniques; practice in another subject keeps the measured round at the Easy level |
| 2026-12-18 | Repeated-measures ANOVA both in Excel formulas (2-level closed form, FDIST) and in Python (statsmodels AnovaRM) | Workbook recalculates without scripts; the script gives a report; both cross-checked against scipy's paired test |
| 2026-12-18 | Retry hint only for unreadable movements (low score, ambiguous, unclear direction), never for deliberate suppressions | Heuristic evaluation H-02: feedback without nagging after arm raises or return strokes |
| 2026-12-18 | Camera off by hand-hold, on again also by click | Requirement 10 start/stop; hand control cannot exist without the camera |
| 2026-12-18 | Recognizer details (DollarPy shape, distance) only in development builds | Needed as demo evidence; jargon for children (H-12) |
