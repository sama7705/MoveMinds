# MoveMinds AR: Shape Quest on its own laptop (Unity + Vuforia)

Requirement 3: **several virtual objects on a real physical surface**, with an educational task.
Vuforia finds the printed stones card; the shapes are children of that Image Target, so they stand
on the card and move with it.

**Status: not compiled by Unity and not tested with a camera yet.** Taking over this part? Start with
`AR_HANDOVER.md` (in the ZIP: `START_HERE_AR_HANDOVER.md`).

The demonstration uses **two laptops**:

| | Laptop 1: MoveMinds | Laptop 2: AR |
|---|---|---|
| Runs | Frontend, backend, database, hand/body/object/face/eye features | Unity 2021.3.5f1 + Vuforia 9.8.13, Shape Quest |
| Camera | Its own webcam | Its own webcam (a USB webcam aimed at the table is easiest) |
| Needs the other laptop? | No | No. Wi-Fi is used only for the student's name and level; without it the game runs offline |

```
Laptop 1                                              Laptop 2
 backend   127.0.0.1:8000 (this laptop only)           Unity: MoveMinds link window
 AR link   0.0.0.0:8010  <---- same Wi-Fi, http ----   GET /api/context/<student UserID>
 frontend  localhost:5173                              (name + Shape Quest level, read-only)
```

The AR link (`backend/app/ar_link.py`) shares only a student's display name and Shape Quest level.
It has no password, so use the demo accounts, not real children's names.

**Why Unity must be installed on Laptop 2:** Vuforia does not support normal Windows (.exe) builds.
On a Windows laptop it runs in the Unity editor's Play mode with the webcam, as in the course lab.

## A. Laptop 2: install (about 1 hour, mostly downloads; once)

You need about 10 GB free, a webcam, and internet for this part.

1. **Unity Hub:** install from <https://unity.com/download>. Open it, **Sign in**, and add the free
   **Personal** licence in its licence settings.
2. **Unity editor 2021.3.5f1:** open <https://unity.com/releases/editor/archive>, find **2021.3.5**
   and install it. No extra modules are needed. (Or copy `UnitySetup64-2021.3.5f1.exe` from Laptop 1
   on a USB stick and run it.) If Hub does not list the editor, choose to locate it and pick
   `C:\Program Files\Unity 2021.3.5f1\Editor\Unity.exe`.
   Unity marks this version with a security alert for *published* apps. It is the course version and
   is used here only for a local demonstration.
3. **Git:** install Git for Windows from <https://git-scm.com/download/win>. Unity needs it to download Vuforia.
4. **Project:** clone the repository and copy the course target files from the ZIP into it
   (`AR_HANDOVER.md` §3, steps 1–2). Or just extract `MoveMindsAR_Laptop2.zip` to a short path such as
   `C:\MoveMindsAR`; it holds the whole project. Do not open it from inside the ZIP.
5. **Open it:** Unity Hub → add a project from disk → choose the folder `MoveMindsAR` (the one that
   contains `Assets`). The first opening is slow: Unity downloads Vuforia.
6. **Vuforia agreement:** if Unity shows it, read it and accept it yourself
   (also under Help → Vuforia Engine → Show Developer Agreement).
7. **Make the scenes:** menu **MoveMinds → Set up and test everything** (needed once, until the scenes are in Git).
   Results: `Logs/moveminds-tests.txt`.
8. **Vuforia key:** log in at <https://developer.vuforia.com>, create a free **Basic** licence and copy
   its key. In Unity: **Window → Vuforia Configuration → App License Key** → paste. Keep it private;
   it is never in Git or in the ZIP.
9. In the same window, under the Play Mode settings, choose the webcam as **Camera Device**.

## B. Laptop 2: run

1. In Unity's Project window open `Assets/MoveMindsAR/Scenes/ShapeQuestAR`.
2. Put the printed card flat on the table, well lit, without reflections.
   Print `MoveMinds_AR_card_A4.pdf` at **100% / Actual size**: the picture must measure 270 × 189 mm.
3. Press **Play** and aim the webcam at the whole card from about 40–60 cm.
4. Shapes stand on the card with a question above. Click the right shape.
5. Press **Play** again to stop.

No camera or key yet? Open the scene `CardPreview` and press Play: the same game on a virtual card.
It is a check of the game only, **not AR**; do not present it as AR.

## C. Laptop 1: run

Install once with `INSTALL.md` §1. Then double-click **`start-laptop1.bat`**. It opens the backend,
the AR link and the frontend, and prints the address for Laptop 2, for example
`http://192.168.1.20:8010`. If Windows asks about the firewall, allow the network type you are on.

By hand instead (AR link, from `backend/`, with the same database as the backend):

```powershell
$env:MOVEMIND_DB = "data/demo.db"; python -m uvicorn app.ar_link:app --host 0.0.0.0 --port 8010
```

## D. Connect the laptops (optional)

1. Both laptops on the **same Wi-Fi**. University Wi-Fi often blocks laptops from seeing each
   other: then use one phone's hotspot for both.
2. On Laptop 2 open `http://<Laptop 1 address>:8010/api/health` in a browser.
   Expected: `{"status":"ok","service":"moveminds-ar-link"}`. Fix this before trying Unity.
3. In the running AR game click **MoveMinds link** (top left), type the Laptop 1 address
   (`192.168.1.20` is enough) and a student UserID (`MM-STDA`), then **Connect**.
   Expected: "Connected: Student A, 3 shapes." and the question greets Student A.
   Both values are remembered. The address can change when you change network.
4. Show context awareness: Laptop 1 → Teacher → give Student A the Shape Quest level **Medium**. Laptop 2 →
   **Connect** again → 4 shapes.

| Problem | Fix |
|---|---|
| The health page does not open on Laptop 2 | Same Wi-Fi? Address right (`ipconfig` on Laptop 1)? Then try a phone hotspot. Then check that Windows Firewall allows Python for that network type |
| "localhost is this computer" | Type the Wi-Fi address of Laptop 1 |
| "not a student's UserID" | Use a student (MM-STDA), not a teacher or admin |
| "Cannot reach Laptop 1" during the demo | Click **Play offline** and carry on |
| Black picture or no camera | Close other camera apps; choose the Camera Device in Vuforia Configuration |
| Licence or initialisation error | Check the App License Key and the accepted agreement |
| Shapes do not appear | Show the whole card, more light, matt paper, 40–60 cm |

## E. For developers

| Part | File |
|---|---|
| Game rules, name and level | `MoveMindsAR/Assets/MoveMindsAR/Scripts/ShapeQuestAR.cs` |
| Address and student window | `Scripts/ConnectionPanel.cs` |
| Card seen / lost (Vuforia 9.8; also code for 10.x) | `Scripts/VuforiaCardTracker.cs` |
| Scene makers: menu **MoveMinds → Build AR scene / Build preview scene** | `Editor/MoveMindsBuilder*.cs` |
| Play-mode tests | `Tests/ShapeQuestTests.cs` |

**Vuforia version:** the course used 10.12.3. It is no longer on Vuforia's public download page, so
the project uses 9.8.13 from Vuforia's official package server, which supports Unity 2021.3.

Vuforia's licence is personal, so it is not in Git or in the ZIP: Unity downloads it on each laptop.

**Without the ZIP:** import the course file `HCI (1).unitypackage` (Assets → Import Package → Custom
Package); it is not in Git.

**Make the ZIP and the card again** (Laptop 1, needs `pip install pymupdf` and the course target files in `Assets/`):

```powershell
python ar/marker/make_marker.py "C:\path\to\HCI (1).unitypackage"
python ar/pack_for_laptop2.py
```

An Android app can also be built (menu **MoveMinds → Build Android app**; needs Unity's Android
module). It is not needed for the two-laptop demonstration and has not been built.

## F. Evidence still needed (real camera)

- [ ] Photo or video of the shapes standing on the printed card from two angles.
- [ ] Video of a right tap, a wrong tap and the card being covered.
- [ ] The greeting with the student's name, with both laptops in the picture.
