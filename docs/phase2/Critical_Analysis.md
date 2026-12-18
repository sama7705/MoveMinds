# MoveMinds: Survey Critical Analysis (structure; findings pending)

> **Status: PENDING DATA.** No survey responses have been collected yet. Every "Finding" cell below
> says *PENDING* and must be filled only with real, counted answers. Do not add numbers, charts or
> quotes until the responses exist.

## 1. Why the Phase 1 analysis was not enough

The Phase 1 "critical analysis" critiqued the **wording** of each question (bias, clarity, answer
options). That is a questionnaire review, not an analysis of findings. The instructor asked for an
analysis of what users answered and how it changed the design. This document analyses
**answers → needs → requirements → features**, and keeps a short wording review (section 6) as
a separate quality check.

## 2. Method (to be completed when data exists)

| Item | Value |
|---|---|
| Dates collected | PENDING |
| Children (n) / how recruited | PENDING |
| Teachers (n) / schools | PENDING |
| Parents (n) | PENDING |
| How administered | As in `Questionnaires.md` (children read aloud after a demo) |
| Analysis | Closed questions: counts and % of respondents (report n with every %). Likert/smiley: median and distribution. Open text: grouped into themes by two team members independently, then agreed |

## 3. Traceability: Survey finding → User need → Design requirement → Application feature

The "need / requirement / feature" columns show the **hypothesis** each question tests. When the
finding is known, mark the row **Confirmed**, **Changed** (the finding led to a different design) or
**Not supported** (the feature is kept for course reasons only, and this is said honestly).

| ID | Question(s) | Survey finding | User need | Design requirement | Application feature | Result |
|---|---|---|---|---|---|---|
| F1 | T7, T8, T9 | PENDING | Children in one class are at different levels | Teacher can give different content to different students | Context-based CRUD, assignments (Milestone 2) | PENDING |
| F2 | T10, T20 | PENDING | Teachers have little preparation time | Creating and assigning a question takes one short form | Teacher interface: Questions, Assignments | PENDING |
| F3 | T11 | PENDING | Teachers need to see who struggles | Progress per student and subject | Teacher interface: Students/progress | PENDING |
| F4 | C3, C4, T3 | PENDING | Children are new to mid-air gestures | Practice before learning; clear hints | Camera setup + "Test My Movement" | PENDING |
| F5 | C6, T12, T15 | PENDING | Arms tire; limited space | Short rounds, seated gestures, adjustable dwell | 5-question rounds, comfort settings per student | PENDING |
| F6 | C5, T14 | PENDING | Preferred way of answering | Support and compare techniques | Hand-hold, body (MediaPipe+DollarPy), object (YOLO+DollarPy); experiment | PENDING |
| F7 | C8, C9, T6 | PENDING | Encouragement after mistakes | Supportive feedback, hints | Feedback screens, hint option | PENDING |
| F8 | C10, T17, G5 | PENDING | Acceptability of expression-based support | Optional, consented, reversible, never graded | Expression adaptation (Milestone 5) | PENDING |
| F9 | T18, G5 | PENDING | Acceptability of gaze recording | Consent; session-only data | Gaze heatmap + highlight (Milestone 5) | PENDING |
| F10 | T19, G5, T21 | PENDING | Safe, quick identification | Consent; no privileges from face alone | Bluetooth + face ID + PIN for adults | PENDING |
| F11 | C11 | PENDING | Interest in 3D/AR shapes | Educational AR activity | AR shapes (Milestone 4) | PENDING |
| F12 | C12, G4, T13 | PENDING | Where it will be used | Works in classroom and at home | Camera setup tips, sound optional | PENDING |
| F13 | C2, T4 | PENDING | Subject preferences | Default subjects | Category page, teacher subject assignment | PENDING |
| F14 | T15, G3 | PENDING | Accessibility needs | Preferences per student | Theme, dwell time, large targets, sounds | PENDING |

## 4. Conflicts between user groups (fill from data)

| Topic | Children said | Teachers said | Parents said | Design resolution |
|---|---|---|---|---|
| Expression / gaze monitoring | PENDING | PENDING | PENDING | PENDING |
| Automatic vs teacher-controlled difficulty | — | PENDING | — | PENDING |
| Identification method | — | PENDING | PENDING | PENDING |

## 5. Limitations (to be completed honestly)

- Sample size and how participants were recruited: PENDING.
- Young children's answers are affected by the person reading and by wanting to please; a demo
  before the questions may bias toward the demonstrated method.
- Self-report shows preference, not performance; performance comes from the experiment.
- Results from one school may not generalise.

## 6. Questionnaire quality review (kept from Phase 1, short)

| Change | Reason |
|---|---|
| Added teacher and parent questionnaires | Teachers are real users (PACT); parents give consent |
| Prediction question ("do you think you would feel…") replaced by C6 after the demo | Experience is more reliable than prediction for young children |
| Picture cards and a 5-face scale for children | Many 6–7-year-olds cannot read the options |
| Every question tagged with the design decision it informs | Makes the findings traceable to features |
