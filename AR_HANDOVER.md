# AR handover: Shape Quest on Laptop 2

Written 2026-12-18 for the team member who takes over the Unity AR part. Deadline: Sunday 20 December 2026.

**In one line:** the code, tests, network link, printable card and guides are ready, but the project
has **never been compiled by Unity, never been run, and never seen a camera**. That is your job.

The TA requires two separate laptops: **Laptop 1** runs MoveMinds (frontend, backend, database,
camera features). **Laptop 2** (yours) runs only Unity + Vuforia.

## 1. Versions

| What | Version | Where |
|---|---|---|
| Unity Hub | current | <https://unity.com/download> |
| Unity editor | **2021.3.5f1** (course version), no extra modules | <https://unity.com/releases/editor/archive> |
| Vuforia Engine | **9.8.13**, downloaded by Unity itself from Vuforia's package server | set in `Packages/manifest.json` |
| Git for Windows | current. Unity needs it to download Vuforia | <https://git-scm.com/download/win> |
| Laptop | Windows 10/11, about 10 GB free, webcam. 16 GB RAM recommended: on the 8 GB laptop memory was nearly full |

The course used Vuforia **10.12.3**. It was not on Vuforia's public download page or package
server on 2026-12-18 (the page offered only 11.4, which needs Unity 6). If the TA gives you the 10.12.3 package you may try it:
`VuforiaCardTracker.cs` has an untested branch for 10.x, but the scene builder supports only 9.x.

## 2. Status

| Part | State |
|---|---|
| Game rules, shapes, questions, feedback | Written |
| Student name and level from Laptop 1, offline fallback | Written. The Laptop 1 side is tested; the Unity side is not |
| Scene builder, set-up menu, play-mode tests | Written, **never run** |
| C# type check against the real Unity 2021.3.5f1 and Vuforia 9.8.13 libraries | Passed with the .NET compiler. **This is not a Unity compile** |
| Unity import and compile | **Not done** |
| Scenes `ShapeQuestAR` and `CardPreview` | **Do not exist yet**; the menu in step 3.6 creates them |
| `.meta` files | **Do not exist yet**; Unity creates them. Commit them |
| Camera, printed card, tracking | **Not tested** |
| Two real laptops over Wi-Fi | **Not tested** (the link answered on Laptop 1's own Wi-Fi address) |

## 3. Set up Laptop 2

1. Ask the repository owner for access, then get the code:

   ```powershell
   git clone -b feature/ar https://github.com/sama7705/MoveMinds.git
   ```
2. Extract `MoveMindsAR_Laptop2.zip` (you get it privately). Copy its `MoveMindsAR\Assets\StreamingAssets` and
   `MoveMindsAR\Assets\Editor` folders into `MoveMinds\ar\MoveMindsAR\Assets\`. These are the course target
   files; they are not in Git. Without the ZIP, import the course file instead:
   Unity → Assets → Import Package → Custom Package → `HCI (1).unitypackage`.
   (The ZIP also contains the whole project, if you prefer to try it without Git.)
3. Install Unity Hub and Unity 2021.3.5f1, then do section 4 (Unity licence).
4. Unity Hub → add a project from disk → `MoveMinds\ar\MoveMindsAR`. Open it. The first time is slow: Unity
   downloads Vuforia (about 250 MB).
5. Accept Vuforia's developer agreement if you agree (Help → Vuforia Engine → Show Developer Agreement).
6. Menu **MoveMinds → Set up and test everything**. It sets the player settings, creates both scenes,
   runs the play-mode tests, and writes `Logs/moveminds-tests.txt` and `Logs/preview.png`.
7. Do section 4 (Vuforia key) and choose the webcam.
8. Open `Assets/MoveMindsAR/Scenes/ShapeQuestAR`, press **Play**, aim at the printed card (section 6).
9. Test with `MANUAL_TESTING.md` §6 and write down real results only.

Vuforia does not make normal Windows `.exe` apps. The demonstration runs in Unity's Play mode.

## 4. Licences (do these yourself; never share the keys)

**Unity Personal (free):** Unity Hub → **Sign in** → licence settings → add a free Personal licence → accept the
terms if you agree. Then open the project **from Hub**. On Laptop 1, starting Unity from the command
line (`-batchmode`) was refused although Hub had the licence: "Access token is unavailable".

**Vuforia Basic (free):**
1. Make your own account at <https://developer.vuforia.com>. Vuforia does not allow sharing keys or accounts.
2. Create a Basic licence (the course notes call the page **Plan & license**) and copy its key.
3. Unity → **Window → Vuforia Configuration → App License Key** → paste.
4. In the same window choose your webcam as **Camera Device** (Play Mode settings).

The key is saved in `Assets/Resources/VuforiaConfiguration.asset`, which Git ignores. Check with
`git status` before every commit. Never paste the key in chat, documents or screenshots.

## 5. Compiling and troubleshooting

| Problem | What to do |
|---|---|
| Unity offers **Safe Mode** | There are compile errors. Enter Safe Mode and read the Console. Full log: `%LOCALAPPDATA%\Unity\Editor\Editor.log` |
| "No 'git' executable was found" | Install Git, then restart Unity **and** Unity Hub |
| Vuforia fails to download | `git ls-remote https://git-packages.developer.vuforia.com` must list branches. Try another network |
| The **MoveMinds** menu is missing | Compile errors: see the Console |
| "Import the course package" when building the scene | Step 3.2 was missed |
| "Vuforia field not found" | The Vuforia version is not 9.8.x |
| Vuforia does not start | Agreement accepted? Key pasted without spaces? Camera used by another app? |
| Shapes far too big, too small or beside the card | Known risk, see section 8, item 1 |
| Unity is very slow | Close browsers; delete nothing but `Library/` (Unity rebuilds it) |

The scene `CardPreview` plays the game on a virtual card without camera or key. Use it to test the
rules. It is **not AR**; do not show it as AR.

## 6. Printed card

- Print `MoveMinds_AR_card_A4.pdf` (in the ZIP) at **100% / Actual size**, not "Fit to page". The picture must
  measure **270 × 189 mm**. On A3 use `MoveMinds_AR_card_A3.pdf` (300 × 210 mm, the size in the database).
- The course picture is only 320 × 224 pixels, so it looks soft in print. That is expected.
- Matt paper, flat on the table, good light, no reflections, whole card visible, about 40–60 cm away.
- Use this exact picture. A photo of other stones will not be recognised.

## 7. Connect Laptop 2 to Laptop 1

1. Both laptops on the **same Wi-Fi**. If the university network blocks it, use one phone hotspot for both.
2. **Laptop 1:** double-click `start-laptop1.bat`. Read the printed address, e.g. `http://192.168.1.20:8010`.
   It changes when the network changes. If Windows asks about the firewall, allow the network type in use.
3. **Laptop 2, browser:** open `http://<address>:8010/api/health`.
   Expected: `{"status":"ok","service":"moveminds-ar-link"}`. Do not go on until this works.
4. **Laptop 2, AR game running:** click **MoveMinds link** (top left) → type the address → student `MM-STDA` →
   **Connect**. Expected: "Connected: Student A, 3 shapes."
5. **Show context:** Laptop 1 → Teacher → Student A → Shape Quest level **Medium**. Laptop 2 → **Connect** again → 4 shapes.
6. If the network fails during the demo: **Play offline**.

Port 8010 shares only a student's display name and Shape Quest level. Port 8000 (the main backend) is private to
Laptop 1 and must stay so: some of its routes have no sign-in. Use demo accounts, not real children.

## 8. Known issues and unverified points

1. **Size of the shapes (check first).** The course database says the card is 300 × 210 units, not 0.30 × 0.21 m. The
   builder sizes the shapes for 300 units. If Vuforia 9.8 also scales the Image Target object, the shapes
   will be wrong: then fix the `width` passed to `AddShapeQuest` in `MoveMindsBuilder.Vuforia.cs`.
2. Vuforia 9.8.13 states Unity 2019.2 as its version. With 2021.3.5f1 it is untested here; warnings are possible.
3. The target picture is small; detection distance and stability are unknown.
4. Readability of the floating text at real camera distance is unknown (heuristic finding H-13).
5. Only left clicks and touches select shapes; there are no hand gestures in the AR game.
6. Unity shows a security alert for 2021.3.5f1 about *published* apps. Use it for the local demo only.
7. An Android build script exists but has never been used. It is not needed.

## 9. Finishing

1. Run `git status`: no `VuforiaConfiguration.asset`, no `Library/`, no course pictures.
2. Commit `Assets/**` with the new `.meta` files, both scenes, `Packages/` (with `packages-lock.json`) and `ProjectSettings/`
   on `feature/ar`. Open a pull request to `develop`. Never force-push; do not make the repository public.
3. Update `PROJECT_STATUS.md` and `MANUAL_TESTING.md` §6 with what you really saw, including failures.
4. Save evidence outside the repository: shapes on the card from two angles, a right and a wrong
   click, the covered card, and the greeting with both laptops visible.

More detail: `ar/README.md`. A ready prompt for Claude Code: `ar/TEAMMATE_CLAUDE_PROMPT.md`.
