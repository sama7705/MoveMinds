# MoveMinds: Installation (all features)

Tested on Windows 11 with Python 3.13.5, Node.js 22.17, Chrome/Edge (2026-12-18).
**Demonstration set-up: two laptops.** Laptop 1 runs everything in §1–§4. Laptop 2 runs only the AR
part (§5) and needs no Python or Node.js. Neither needs the other to work.
The base app needs only §1. Each optional feature adds its own packages and models; the app
starts without them and shows "not installed" for the missing feature.

| Feature | Packages | Models / downloads | Section |
|---|---|---|---|
| Base app: hand-hold, skeleton technique (MediaPipe + DollarPy), context, teacher/admin, Bluetooth, experiment logging | `backend/requirements.txt`, `frontend/package.json` | MediaPipe hand/pose/face `.task` models (downloaded by the browser at runtime) | §1 |
| Object technique (YOLO + DollarPy) | `backend/requirements-vision.txt` (Ultralytics, PyTorch CPU, ~1 GB) | `yolo11n.pt` (5.4 MB) → `backend/models/` | §2 |
| Face identification + mood helper | `backend/requirements-face.txt` (DeepFace, TensorFlow, ~1.5 GB) | SFace (37 MB) + expression model (6 MB) → `%USERPROFILE%\.deepface\weights` | §3 |
| Eye helper (gaze) | none extra | MediaPipe Face Landmarker (browser, runtime) | §1 |
| Evaluation (workbooks, ANOVA, gaze heatmap) | `backend/requirements-analysis.txt` | none | §4 |
| AR Shape Quest (**second laptop**) | Unity 2021.3.5f1, Vuforia Engine 9.8.13 | `MoveMindsAR_Laptop2.zip` + free Vuforia Basic licence | §5 |

## 1. Base app

```powershell
git clone https://github.com/sama7705/MoveMinds.git
cd MoveMinds\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m tools.init_db                 # empty database (or --reset --demo for demo accounts, see README)
uvicorn app.main:app --port 8000
```

```powershell
cd MoveMinds\frontend
npm ci                                  # or npm install
npm run dev                             # http://localhost:5173
```

Open `http://localhost:5173` in Chrome or Edge and allow the camera.
URL options: `?dev=1` developer mouse mode · `?sim=1` simulated hand/body and camera (no webcam) ·
`?technique=hand|skeleton|object` · `?participant=P01` experiment logging (`participant=off` stops it).

## 2. Object technique (YOLO + DollarPy)

```powershell
cd MoveMinds\backend
.venv\Scripts\activate
pip install -r requirements-vision.txt
python -m tools.download_models         # saves backend/models/yolo11n.pt (gitignored)
```

Restart the backend. Check: `http://localhost:8000/api/vision/status` → `"available": true`.
Optional environment variables: `MOVEMIND_YOLO_MODEL` (path to another `.pt`),
`MOVEMIND_YOLO_CLASSES` (comma-separated COCO names; default `sports ball,apple,orange,bottle,cup`).

## 3. Face identification and mood helper (DeepFace)

```powershell
cd MoveMinds\backend
.venv\Scripts\activate
pip install -r requirements-face.txt
$env:PYTHONIOENCODING = "utf-8"         # DeepFace prints emoji; avoids a cp1252 console error
python -m tools.download_models --face  # loads/downloads the SFace and expression weights
```

If the SFace download fails inside Python (it did on the development PC), download it manually:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.deepface\weights"
curl.exe -L -o "$env:USERPROFILE\.deepface\weights\face_recognition_sface_2021dec.onnx" https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx
```

Check: `http://localhost:8000/api/face/status`.
Reference photos are stored in `backend/registered_faces/{students,teachers,admins}/<id>/`
(gitignored; change with `MOVEMIND_FACES_DIR`). Nothing is sent to an external service.

## 4. Evaluation tools

```powershell
cd MoveMinds\backend
.venv\Scripts\activate
pip install -r requirements-analysis.txt
cd ..
python -m evaluation.make_workbooks          # only if the .xlsx files are missing (never overwrites)
python -m evaluation.summarize_sessions      # logs (backend/sessions/*.jsonl) → output/session_summary.csv
python -m evaluation.anova                   # workbook → output/anova_report.md + charts
cd backend; python -m tools.gaze_heatmap --help
```

Run these from the repository root (the folder that contains `evaluation/`). Experiment logs go
to `backend/sessions/` (gitignored; change with `MOVEMIND_SESSIONS_DIR`).
The `formulas` package is only used by the tests to recalculate the workbook formulas without Excel.

## 5. AR on Laptop 2 (Unity + Vuforia)

Full steps: **`AR_HANDOVER.md`** and `ar/README.md` (both are also in the ZIP). Not compiled or tested in Unity yet. In short:

1. Laptop 2: Unity Hub (sign in, Personal licence), Unity editor **2021.3.5f1** and Git for Windows.
2. Copy `ar/dist/MoveMindsAR_Laptop2.zip` from Laptop 1 by USB stick, extract it, and open the `MoveMindsAR` folder in
   Unity Hub. The course target is inside; Unity downloads Vuforia. Menu **MoveMinds → Set up and test everything**.
3. Enter your own Vuforia Basic licence key in Window → Vuforia Configuration.
4. Open the scene `ShapeQuestAR` → **Play** → aim the webcam at the printed card.

**Laptop 1, daily start:** double-click `start-laptop1.bat` (backend, AR link, frontend; demo
database). It prints the address for Laptop 2. The main backend stays on `127.0.0.1`; only the
read-only AR link (port 8010: a student's name and Shape Quest level) is open to the Wi-Fi.
Do **not** start the main backend with `--host 0.0.0.0`: some of its routes have no sign-in.

## 6. Verify the installation

```powershell
cd MoveMinds\backend;  $env:PYTHONIOENCODING = "utf-8"; python -m pytest -q
cd ..\frontend;        npx tsc --noEmit; npm test; npm run build
cd ..;                 python -m pytest -q evaluation
```

Tests that need an optional package skip themselves when it is missing (e.g. YOLO, DeepFace,
`formulas`). Expected counts on 2026-12-18 are in `PROJECT_STATUS.md` → Testing status.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `UnicodeEncodeError: 'charmap' codec` from DeepFace | `$env:PYTHONIOENCODING = "utf-8"` before starting the backend/tests |
| Object mode says "not installed" | §2, then restart the backend |
| "Who am I?" says face ID is not installed | §3, then restart the backend |
| Camera blocked | Use Chrome/Edge on `localhost`; allow the camera in the address bar; close other apps using the webcam |
| Eye helper "loading" forever | The browser needs internet the first time to download the Face Landmarker model |
| `npm run build` fails with missing MediaPipe WASM | `npm ci` again (WASM is copied from `node_modules`) |
