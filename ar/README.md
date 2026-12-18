# MoveMinds AR: Shape Quest (Unity + Vuforia)

Requirement 3: **several virtual objects on a real physical surface**, with an educational task.
This is a separate Unity app, as in the course (Lab: `No Device Attached.docx`, package
`HCI (1).unitypackage`). It is not a camera overlay: Vuforia detects the printed card and its
pose; the shapes are children of the Image Target, so they stand on the card and stay on it
when the card or the phone moves.

| | |
|---|---|
| Physical surface | The course image target **8q9pe** (the "stones" picture with x/y axes, 300 × 210 mm), printed and lying flat on a table |
| Virtual objects | 3 shapes (easy) or 4 shapes (medium/hard): cube, ball, cylinder, capsule, standing on the card + a floating question + feedback text |
| Activity | "Tap the ball!" — correct: the shape jumps and spins, a star is added; wrong: it shakes and names itself ("That is the cube. Try again!") |
| Tracking loss | Taps are ignored and the text says "Card lost: point the camera at the stones card" |
| MoveMinds link (optional) | With `serverUrl` + `studentId` set, it loads `GET /api/context/{id}`: greets the student and uses their **Shape Quest level** from the teacher (3 or 4 shapes) |
| Code | `Assets/MoveMindsAR/Scripts/ShapeQuestAR.cs`, `FaceCamera.cs`, `Assets/MoveMindsAR/Editor/MoveMindsARMenu.cs` |

**Status: written, NOT built or run.** Unity is not installed on the development PC. The C#
compiles against stand-in Unity/Vuforia types (a syntax/type check, see below), but it has not
been built in Unity, tracked a real card or run on a phone. A team member with Unity must do the
steps below and record the evidence listed at the end.

## Set up (same steps as the course document)

1. Unity Hub → install **Unity 2021.3.5f1** (+ Android Build Support for a phone build).
2. New project → **3D**, name it `MoveMindsAR`, **inside this `ar/` folder** (so the
   `Assets/MoveMindsAR` scripts from Git are already in it). If Unity refuses a non-empty folder,
   create it elsewhere and copy `Assets/MoveMindsAR` in.
3. Install **Vuforia Engine 10.12.3** (Vuforia developer portal → Downloads → Unity package; or
   Window → Package Manager → add the `.tgz`). Accept the Vuforia licence in the editor.
4. Assets → Import Package → Custom Package → `HCI (1).unitypackage` from the course `lab/`
   folder. This adds the **HCI** database (targets `8q9pe` and `b`).
5. Vuforia developer portal → License Manager → create a free **Basic** licence → copy the key →
   Unity: Window → Vuforia Configuration → **App License Key**. Do not commit this file (ignored).
6. Delete the Main Camera. GameObject → Vuforia Engine → **AR Camera**.
7. GameObject → Vuforia Engine → **Image Target**. In its Image Target Behaviour: Type = From
   Database, Database = **HCI**, Image Target = **8q9pe**.
8. Select the Image Target → menu **MoveMinds → Add Shape Quest to selected Image Target**.
   (Optional: in the ShapeQuestAR component set `serverUrl` = `http://<PC IP>:8000` and
   `studentId` = e.g. `MM-STDA`; start the backend with `--host 0.0.0.0` so the phone can reach it.)
9. Print `8q9pe` (the image is in `Assets/Editor/Vuforia/ImageTargetTextures/HCI/`) at **30 cm
   wide** and lay it flat.
10. Press **Play** with a webcam, point it at the card, click the shapes. For a phone: File →
    Build Settings → Android → Switch Platform → Build And Run.

## Demo (for the TA)

1. Card on the table, app running. Point the camera at the card → 3 shapes appear standing on it.
2. Walk around / tilt the card → the shapes stay on the card (surface-anchored, not an overlay).
3. Read the question ("Tap the cylinder!") → tap a wrong shape (it shakes and names itself) →
   tap the right one (it jumps, star count goes up) → next question.
4. Cover the card → "Card lost" and taps are ignored; uncover → continues.
5. (Optional) With the backend running and `studentId` set: the greeting shows the student's
   name; change the student's Shape Quest level on the Teacher page to Medium → restart → 4 shapes.

## Evidence still needed (cannot be produced without Unity and a camera)

- [ ] Screenshot/video of the shapes standing on the printed card from two angles.
- [ ] Video of a correct and a wrong tap, and of the "card lost" message.
- [ ] (Optional) screenshot of the greeting with a student's name from the backend.

## Compile check used here

The scripts were compiled with the .NET SDK against minimal stand-ins for the Unity and Vuforia
classes they call (`dotnet build`, 2026-12-18: build succeeded). This catches syntax and type
mistakes only; Unity's own compiler and a device test are still required.
