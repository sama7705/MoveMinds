# Course materials used (inventory, 2026-12-18)

Source: `Desktop/uni/sem 7/hci` (local, not in this repository).

| Feature | Course material found | What it teaches | Use in MoveMinds |
|---|---|---|---|
| PACT | `Lec3-stu.pdf`, `PACT-Rev.pptx` | P: physical, psychological, knowledge & experience, frequency; A: temporal, cooperation, complexity, safety & errors; C: physical, social, organizational; T: input, output, communication/data, data content | `docs/phase2/PACT.md` |
| Scenarios | `Lec3-stu.pdf` | Conceptual vs concrete scenarios, personas | `docs/phase2/Scenarios.md` |
| Usability rules | `Lab 2.pptx` | Navigation, familiarity, consistency, error prevention, feedback, visual clarity, flexibility; Boy/Girl/Teacher interface examples | Interface design, heuristic evaluation |
| Project brief | `Lab 2.pptx`, `Lab 9.pptx` | "Compare 2 different interaction techniques; evaluate user satisfaction, engagement, usability, surveys" | Experiment design |
| Sockets | `serverPython.ipynb`, `clientPython.ipynb`, `Threads.ipynb`, `lab3.zip` (chat) | TCP socket + pickle, threads | FastAPI WebSocket (browser cannot open raw TCP sockets) |
| MediaPipe + DollarPy | `Lab DollarPy  MediaPipe.ipynb`, `poseEstimator.ipynb` | Holistic landmarks → `Point(x, y, strokeId)` → `Template` → `Recognizer.recognize` | Skeleton gestures (existing `backend/app/dollar.py`) |
| YOLO | `YOLOV11.ipynb` (Ultralytics `yolo11n.pt`), `yolo.ipynb` (YOLOv7), `task4_Fruit_Detection.ipynb` (YOLO26 training) | Pretrained detection, training | Object detection + tracking (Milestone 3) |
| Facial expression | `facial-expression.ipynb` | DeepFace `analyze(actions=['emotion'])` | Expression adaptation (Milestone 5) |
| Face landmarks | `facial_landmarks.ipynb` | dlib 68-point shape predictor | Possible eye region for gaze (Milestone 5) |
| Gaze heatmap | `Heatmap.ipynb` | CSV of gaze (x, y) → seaborn KDE over an app screenshot; Gaussian variant | Heatmap generation (Milestone 5) |
| AR | `No Device Attached.docx`, `HCI (1).unitypackage`, `Lab 9.pptx` (Unity) | Unity 2021.3 + Vuforia image target, 3D objects on the target | AR activity (Milestone 4) |
| Heuristic evaluation | `Lec11-Heuristics-Evaluation.pdf`, `Lec12-vr-heuristics.pdf` | Nielsen's 10 heuristics, severity 0–4, 3–5 evaluators, consolidate and prioritise | Heuristic evaluation (Milestone 6) |
| Usability testing | `Lec9-3B+Thinking-Aloud.pdf`, `Fidelity-Lec10.pdf` | Think-aloud protocol, fidelity levels | Experiment procedure |

## Still missing (not found in the folder)

- Face **identification** lab (only facial landmarks found).
- Pupil / gaze **tracking** code (only heatmap plotting found).
- Bluetooth lab (W3) and the survey/questionnaire lab material (W3).
- Any material on experiments, hypotheses or **ANOVA**.
- Phase III/IV grading forms and the instructor's written feedback.
