# MoveMinds: PACT Analysis (Phase 2, corrected)

Structure follows **Lecture 3 (User Research Framework, PACT)** and the **PACT-Rev** lab slides:
People (physical, psychological, knowledge & experience, frequency of use), Activities (temporal,
cooperation, complexity, safety & errors), Contexts (physical, social, organizational) and
Technologies (input, output, communication/data, data content). Every point ends with the design
decision it justifies (**→**), and the last section maps PACT to concrete screens (Lec3: "PACT ↔ Figma").

**What changed from Phase 1:** the Phase 1 PACT had one paragraph per letter, analysed only
children, and treated teachers as helpers who grant camera permission. Here teachers and admins are
real users with their own goals, tasks and interface, and every sub-category from the lecture is
covered.

## User groups

| Group | Who | Main goal in MoveMinds | Interface |
|---|---|---|---|
| **Student** (primary) | Children aged 6–10, at school or at home | Learn maths, words, science and shapes through movement; feel successful | Student interface: hands-free (hand-hold, open-palm scroll, movement gestures, object gestures, AR activity) |
| **Teacher** (primary) | Primary-school class teacher, 1 class of ~20–30 children | Give each child suitable content, follow progress, adjust support | Teacher interface: mouse + keyboard; students, questions, assignments, progress, preferences |
| **Admin** (secondary) | School IT coordinator or the teacher in charge of the system | Keep the user list correct, register users with consent, control roles and settings | Admin interface: mouse + keyboard; users, roles, registration, settings |
| Parent/guardian (stakeholder, not a system user) | Parent of a student | Give consent; occasionally help at home | No account; consent form and survey only |

---

## P: People

### Physical differences

| | Student (6–10) | Teacher | Admin |
|---|---|---|---|
| Age / size | Height ~115–140 cm; short arms; standing distance to the camera varies a lot | Adult | Adult |
| Motor skills | Fine motor control still developing at 6–7; hands shake when holding still; arms tire quickly when raised | Normal fine motor control (mouse/keyboard) | Same |
| Eyesight / hearing | Some children need glasses; reading from 1–2 m away | Reads small text at a desk | Same |
| Disabilities | Possible motor impairments, attention disorders, colour-vision deficiency | Varies | Varies |

**→ Design decisions:**
- Big targets that are reachable without stretching, with a **"Bigger targets"** comfort option.
- Dwell time adjustable 0.8–3 s per child; One-Euro smoothing reduces hand shake.
- Short 5-question rounds, so arms rest between rounds.
- Large text (≥ 24 px for children), high contrast, and colour never used as the only cue (✓/✗ icons with green/red).
- Sound feedback can be switched off.
- Teachers and admins get normal-sized desktop forms, because they sit at a desk with a mouse.

### Psychological factors (spatial ability, memory, attention, cognitive load)

- **Student:**
  - Short attention span (around 10–15 minutes of focused activity at 6–8).
  - Limited working memory.
  - Easily discouraged by repeated failure.
  - Still learning to read, so long text adds cognitive load.
  - Spatial mapping between their hand in the air and the cursor on screen must be learned.
- **Teacher:** high cognitive load during class, managing many children at once, so tasks must be quick and need no memorising.
- **Admin:** occasional user; must not have to remember procedures.

**→ Design decisions:**
- One question per screen, at most 4 answers, icons with words, and a **mirrored camera** so moving right moves the cursor right.
- A visible hand cursor and a filling ring show progress (recognition rather than recall).
- Encouraging messages after wrong answers, and **adaptive difficulty** that lowers the level after two tough rounds.
- Optional expression-based support (offer a break or a hint) that is **reversible** and never graded.
- The teacher sees all students in one list with level and last score.
- Assigning content takes one form, with drop-downs instead of typed IDs.

### Knowledge and experience

- **Student:**
  - Familiar with tablets and touch, but not with mid-air gestures.
  - Domain knowledge differs widely between grade 1 and grade 4.
  - The Phase 1 survey asks about prior experience with movement games (responses pending).
- **Teacher:**
  - Expert in the curriculum and in each child's level.
  - Varied technical skill; may never have used a gesture system.
- **Admin:** more technical; knows school privacy rules.

**→ Design decisions:**
- **Camera setup and "Test My Movement" practice** before learning starts.
- On-screen gesture hints (✋ "hold to choose").
- Per-student difficulty, since one level does not fit a mixed class.
- The teacher interface uses plain school language ("Assign to student", "Questions", "Progress"), not technical terms like "context" or "UserID".

### Frequency of use

- **Student:** frequent (several sessions a week in class), but each session is short. Novices at first, then habitual users.
- **Teacher:** daily to weekly. Content creation is weekly; checking progress is daily.
- **Admin:** rare (start of term, when a new child joins, when a device changes).

**→ Design decisions:**
- Students: the same layout and gestures on every screen (consistency builds muscle memory); comfort settings are saved per child so they don't have to be re-set.
- Teachers: a dashboard opens directly on the student list (frequent task first).
- Admins: a step-by-step registration form with explicit labels (rare task = guided).

---

## A: Activities

| Activity | User | Temporal aspects | Cooperation | Complexity | Safety & errors |
|---|---|---|---|---|---|
| **A1. Identify / start a session** | Student (+ teacher at school) | Start of every session; must take seconds | Solo; a teacher may help the first time | Simple | Wrong identity loads another child's content. → Show the name and avatar ("Hi, Lina!"); switching player is always possible; unknown users get **Guest** mode with no stored data and no privileges |
| **A2. Learn by answering questions** (hand-hold) | Student | Frequent, short continuous rounds (5 questions, ~3–5 min); not time-critical | Solo; classmates may watch | Simple, well-defined | A wrong answer is part of learning, not a failure; accidental selections are prevented by the dwell time and the "hand left" reset. Correct answer shown after a mistake |
| **A3. Move & Answer with body gestures** (MediaPipe skeleton + DollarPy) | Student | Short bursts of movement; needs rest between moves | Solo; space needed around the child | Simple gestures, but the child must learn them | Misrecognition triggers a wrong action → confidence threshold, cooldown, visible feedback ("I saw: move right"); hand-hold always available as a fallback |
| **A4. Object gestures** (YOLO + DollarPy) | Student | Short; object held in hand | Solo | Simple | Dropping or losing the object → tracking-lost message, no action. Stationary objects ignored. Cooldown prevents repeats |
| **A5. AR shape activity** | Student | Occasional activity (one per lesson) | Can be done in pairs | Medium (camera must see the surface/marker) | Marker lost → objects hidden with "Show the card to the camera again"; no penalty |
| **A6. Create / edit / delete questions** | Teacher | Weekly, preparation outside class; not time-critical | Solo; may share with colleagues | Medium (form with prompt, 2–4 choices, answer, subject, level) | Deleting content children are using. → Confirmation before delete; validation (answer must be one of the choices) |
| **A7. Assign content to a student** | Teacher | Weekly or when a child needs a change | Solo; informed by observation and parents | Simple | Wrong student selected → the assignment list shows the student name; it can be unassigned at any time (reversible) |
| **A8. View progress, adjust preferences** | Teacher | Daily, a few minutes | Solo; results may be discussed with parents | Simple | Preferences (theme, dwell time, sounds) are reversible. Progress is **never** derived from expression or gaze |
| **A9. Register users, manage roles** | Admin (or teacher with PIN) | Rare; start of term | Requires guardian **consent** (cooperation with parents) | Medium | Giving a child admin rights or registering without consent. → PIN required, role drop-down, consent checkbox required, unknown users never get privileges automatically |

**→ Overall design decisions from Activities:**
- Children's tasks are short, hands-free and forgiving.
- Adult tasks are form-based with confirmation and validation.
- Every recognition feature has a fallback (hand-hold) and visible feedback.

---

## C: Contexts

### Physical context

- **Classroom:**
  - noisy;
  - lighting changes (windows, projector);
  - limited space between desks;
  - one shared laptop or a computer lab;
  - camera on the laptop lid at desk height.
- **Home:** living room, variable light, a parent nearby.
- **AR activity:** needs a flat desk surface with the marker card visible.

**→ Design decisions:**
- Camera setup page with a live preview and tips (light, distance).
- Automatic camera retry.
- Visual feedback is not dependent on sound (noisy room).
- Gestures work while sitting (upper body only).
- Sounds can be muted.

### Social context

- Children often play while classmates watch, so a wrong answer is visible to others. Encouraging, never shaming, feedback is needed.
- Children can ask the teacher for help. Teachers must be able to see a child's state quickly.
- **Privacy:**
  - camera images of children;
  - face images for identification;
  - expression and gaze data.

**→ Design decisions:**
- No camera images leave the browser except the frames needed for an active recognition feature; they are processed in memory and not stored.
- Registered face images only with guardian consent, kept locally and **never in Git**.
- Expression and gaze are treated as uncertain observations and are not shown to classmates.
- Progress is visible to the child and their teacher only.

### Organizational context

- **School policy:** children's data protection, parental consent for photos and biometrics, teachers responsible for their own class.
- **Data flow:** the teacher creates content, the content is stored in the school's local database, the assigned child receives it, the child's results are stored and the teacher sees progress.
- **Roles:** the admin manages accounts; teachers manage only their own students' content; students have no management rights.

**→ Design decisions:**
- **Role-based interfaces** (student, teacher, admin).
- A local SQLite database (no cloud service).
- Teacher and admin access protected by a **PIN**; face ID alone is never enough for privileges.
- Consent recorded at registration.
- Content linked to the teacher who created it.

---

## T: Technologies

### Input devices

| User | Input | Why |
|---|---|---|
| Student | **Webcam**: MediaPipe hand landmarks (hand-hold, open-palm scroll); MediaPipe pose landmarks (skeleton gestures → DollarPy); YOLO-tracked object (object gestures → DollarPy); face (identification, expression); eyes (gaze); AR marker on the desk | Hands-free, so young children who can't use a mouse well can still learn; course labs (MediaPipe & DollarPy, YOLO, face, gaze, AR) |
| Student | **Bluetooth** wristband/device (UserID) | Identifies the child without typing |
| Teacher, admin | **Mouse and keyboard** | Fast, precise data entry for forms (adults at a desk) |

### Output devices

- **Screen:** large, high-contrast UI, hand cursor, filling dwell ring, ✓/✗ icons, stars, confetti.
- **Theme colours:** per-student theme; calm light blue as a supportive adaptation.
- **Audio:** short success/try-again sounds, optional per student.
- **AR view:** 3D objects drawn over the camera image of the desk.
- **Heatmap images** for the teacher (gaze).

**→** Every action has visual feedback, and sound only adds to it (Lab 2 "Feedback" rule).

### Communication and data

- Browser (React) ↔ FastAPI backend on the same PC:
  - REST for users, content, assignments and progress;
  - a **WebSocket** (`/ws/gestures`) for real-time landmarks and recognition results (course socket lab).
- Landmark frames are small (~2 KB) and sampled at about 15 fps. Reliability: the app keeps working offline with hand-hold, and recognition features show "server offline".
- **Bluetooth LE scanning** (Bleak) on the computer.
- **Storage:** SQLite on the local machine. No internet is needed after installation (except the first model download).

### Data content (organisation, navigation, layout)

| Data | Organisation |
|---|---|
| User | ID, name, role, avatar, theme, feedback and accessibility preferences, Bluetooth device, (optional) face reference |
| Content | Question: subject, level, prompt, 2–4 choices, correct answer, author teacher |
| Assignment | teacher → student → content items or subject/level; active flag |
| Progress | Per student and subject: level, streaks; finished rounds with scores |

**Navigation:**
- **Student:** Welcome → (identify) → Camera setup → Choose subject (only assigned or allowed subjects) → Questions → Results.
- **Teacher:** Students | Questions | Assignments.
- **Admin:** Users | Registration | Settings.

**Visual hierarchy:** one main task per screen; the primary action is the largest element.

---

## PACT → Design (traceability)

| PACT finding | Requirement | Implemented in |
|---|---|---|
| Children have different levels (P: knowledge) | Each student gets individual content and difficulty | Student context (DB) → Category and Gameplay pages show assigned content |
| Teachers know each child's needs (P, A7) | The teacher assigns content to individual students | Teacher interface → Assignments |
| Teachers prepare content weekly (A6) | Create, edit and delete questions | Teacher interface → Questions (CRUD) |
| Motor skills developing (P: physical) | Large targets, adjustable dwell time, comfort saved per child | Comfort panel; per-student preferences editable by the teacher |
| Short attention span (P: psychological) | 5-question rounds, encouraging feedback, adaptive level | Gameplay, Results, learning rules |
| Privacy of children (C: social/organizational) | Roles, PIN for adults, consent, biometrics excluded from Git | Admin interface; `.gitignore` |
| Rare admin tasks (P: frequency) | Guided registration form | Admin interface → Register user |
| Noisy classroom (C: physical) | Visual feedback first, sound optional | Feedback overlays, sounds toggle |
| Misrecognition risk (A3, A4: safety) | Threshold, cooldown, visible "I saw…" feedback, hand-hold fallback | Gesture action system (Milestone 3) |
