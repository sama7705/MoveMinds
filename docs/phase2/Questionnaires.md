# MoveMinds: Survey Questionnaires (Phase 2, corrected)

The Phase 1 survey asked **children only** (11 questions). This version adds a **teacher** and a
**parent/guardian** questionnaire and revises the child questions. Each question is tagged with the
design decision it informs, so the answers can be traced in `Critical_Analysis.md`.

## Administration

| | Children (6–10) | Teachers | Parents/guardians |
|---|---|---|---|
| How | Read aloud by a team member, one child at a time, after a 2-minute MoveMinds demo; answers with picture cards / smiley faces | Online form or paper, ~10 min | Online form or paper, ~5 min, sent with the consent form |
| Consent | Guardian consent + child's own verbal agreement; the child may stop at any time | Informed consent at the top of the form | Informed consent at the top of the form |
| Data | Anonymous ID (C01, C02…); no names or photos | Anonymous ID (T01…) | Anonymous ID (P01…), linked to the child ID only if the parent agrees |
| Target sample | As many as possible; report the actual number | As many as possible; report the actual number | As many as possible |

Smiley scale used for children: 😀 Really yes · 🙂 Yes · 😐 Not sure · 🙁 No · 😞 Really no

---

## A. Children's questionnaire (simple, read aloud)

| # | Question (read aloud) | Answers | Informs |
|---|---|---|---|
| C1 | How old are you? | 6 · 7 · 8 · 9 · 10 | Age groups (P: physical/psychological) |
| C2 | Which game would you like to play most? *(show 4 picture cards)* | Numbers · Words · Shapes · Science · Something else | Default subjects, teacher assignment options |
| C3 | Have you played a game where you move your hands or body? | Never · A few times · Lots of times · Not sure | Amount of practice in Camera setup |
| C4 | After the demo: was it easy to choose an answer by holding your hand still? | Smiley scale | Dwell time default, tutorial |
| C5 | Which way would you like to answer? *(show pictures)* | Hold my hand on it · Move my arm left or right · Move a toy left or right · Touch the screen · Not sure | Comparison of interaction techniques (object vs body vs hand-hold) |
| C6 | Did your arm get tired? | Smiley scale | Round length, rest breaks |
| C7 | What helps you learn how to play? | Pictures · Someone shows me · A short video · Words · Not sure | Help and instructions |
| C8 | When you get an answer wrong, what would you like? *(choose any)* | Show me the right answer · A hint · Try again · Nice words · Nothing | Feedback design, adaptive hints |
| C9 | When you get it right, what do you like? *(choose any)* | Stars · Happy sound · Dancing animation · Nice words | Positive feedback, happy adaptation |
| C10 | Would you like the game to change colours if you look sad or tired? | Smiley scale | Expression-based adaptation (acceptability) |
| C11 | Would you like to see 3D shapes appear on your desk? | Smiley scale | AR activity |
| C12 | Where would you play? | At school · At home · Both · Not sure | Physical context |

Removed from Phase 1: "How comfortable do you *think* you would feel…" (replaced by C6 asked after the demo, because asking about a real experience is more reliable than asking for a prediction).

---

## B. Teachers' questionnaire

**Section 1: About you and your class**

| # | Question | Answer type | Informs |
|---|---|---|---|
| T1 | Which grades do you teach? | Checkboxes: 1 · 2 · 3 · 4 · Other | Target levels |
| T2 | How many children are in your class? | Number | Classroom context, dashboard size |
| T3 | How confident are you using educational software? | 1 (not at all) – 5 (very) | Teacher interface complexity |

**Section 2: Current teaching methods**

| # | Question | Answer type | Informs |
|---|---|---|---|
| T4 | How do you currently teach maths, words, shapes and science? | Checkboxes: worksheets · board · tablets/apps · games · physical objects · group activities · other | Activities to support |
| T5 | How often do you use movement or physical activity in lessons? | Never · Monthly · Weekly · Daily | Fit of movement-based learning |

**Section 3: Children's difficulties**

| # | Question | Answer type | Informs |
|---|---|---|---|
| T6 | What difficulties do children in your class most often have while learning? | Checkboxes: attention · reading · fine motor · motivation · understanding instructions · anxiety about mistakes · other | Adaptations, feedback tone |
| T7 | How different are the learning levels inside one class? | 1 (all similar) – 5 (very different) | Need for individual context |

**Section 4: Personalised content and progress monitoring**

| # | Question | Answer type | Informs |
|---|---|---|---|
| T8 | Would you like to give different questions to different children? | Yes · Sometimes · No | **Context-based CRUD** |
| T9 | How would you prefer to personalise? | Checkboxes: by subject · by difficulty · individual questions · by group · let the app decide | Assignment design |
| T10 | How much time could you spend preparing content per week? | <15 min · 15–30 · 30–60 · >60 min | Effort of the question form |
| T11 | Which progress information is useful to you? | Checkboxes: score per round · level per subject · time spent · which questions were wrong · trend over weeks | Teacher progress view |

**Section 5: Classroom interaction, gestures and accessibility**

| # | Question | Answer type | Informs |
|---|---|---|---|
| T12 | How much free space is around a computer in your classroom? | None · A little (sitting) · Enough to stand · A lot | Sitting vs standing gestures |
| T13 | Would gesture-controlled activities be practical in your class? | 1–5 + comment | Feasibility |
| T14 | Which way of answering is best for your pupils? | Rank: hand-hold · body movement · moving an object · touch | Interaction technique choice |
| T15 | Which accessibility needs should the app support? | Checkboxes: larger targets · slower selection · sound off · high contrast · seated use · other | Comfort/preferences |

**Section 6: Adaptive learning and teacher interface**

| # | Question | Answer type | Informs |
|---|---|---|---|
| T16 | Should the app change difficulty automatically? | Yes · Only with my approval · No | Adaptive level rules |
| T17 | Is it acceptable for the app to offer a hint or a break when a child looks frustrated (camera-based, not stored, not graded)? | Yes · With parental consent only · No + comment | Expression adaptation, consent |
| T18 | Is it acceptable to record where children look on the screen (gaze) for a heatmap? | Yes · With consent only · No | Gaze feature, privacy |
| T19 | How should children be identified when starting? | Rank: Bluetooth wristband · face identification · teacher selects · child selects own picture | Identification design |
| T20 | What must the teacher screen let you do? | Open text | Teacher interface requirements |
| T21 | Any concerns about cameras or data in the classroom? | Open text | Privacy design |

---

## C. Parents' / guardians' questionnaire

| # | Question | Answer type | Informs |
|---|---|---|---|
| G1 | Your child's age | 6–10 | Link to child answers |
| G2 | How often does your child use a computer or tablet at home? | Never · Weekly · Daily | Experience |
| G3 | Does your child have any needs we should consider (vision, motor, attention)? | Optional text | Accessibility |
| G4 | Would your child use MoveMinds at home? | Yes · Maybe · No | Home context |
| G5 | Do you agree to camera-based features for your child? | Separate yes/no for: hand/body tracking · face identification (photo stored locally at school) · expression support · gaze heatmap | Consent model per feature |
| G6 | Which progress information would you like to receive? | Checkboxes | Future parent report |
| G7 | Concerns or suggestions | Open text | Privacy, design |

---

## Consent text (top of each form)

> MoveMinds is a student project (CS484 HCI). We are asking about learning games controlled by
> movement. Answers are anonymous and used only for this course project. You (or your child) can
> stop at any time. No photos or videos are taken during the survey.
> Face images for the identification feature are collected **only** with a separate signed
> guardian consent, stored on the school computer, never published or uploaded.
