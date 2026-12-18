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
