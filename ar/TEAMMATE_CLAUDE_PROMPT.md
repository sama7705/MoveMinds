# Prompt for Claude Code on Laptop 2

1. Clone the repository (`git clone -b feature/ar https://github.com/sama7705/MoveMinds.git`) and extract the ZIP.
2. Open Claude Code in the `MoveMinds` folder.
3. Replace `<ZIP FOLDER>` below with the folder where you extracted the ZIP, then paste everything under the line.

---

You are taking over the Unity AR part of MoveMinds, a university HCI project (CS484): a learning app for
children aged 6–10. The deadline is Sunday 20 December 2026. This is **Laptop 2**. It runs only Unity
and Vuforia. The main MoveMinds app runs on another laptop (Laptop 1), which is not yours to change.

**Read first:** `AR_HANDOVER.md`, then `ar/README.md`, `MANUAL_TESTING.md` §6 and `CONTRIBUTING.md`. Then look at the code in
`ar/MoveMindsAR/Assets/MoveMindsAR/`.

**Where things stand:** the code is written and passes a .NET type check against the Unity 2021.3.5f1 and
Vuforia 9.8.13 libraries. It has never been compiled by Unity, never run, and never tested with a camera.
The scenes and `.meta` files do not exist yet. Do not assume anything in Unity works until you have seen it work here.

**Goal:** a working AR activity for the TA: several virtual shapes standing on the real printed card, a question, right and
wrong answers, card-lost handling, and optionally the student's name and level from Laptop 1.

**Do this, in order:**

1. Check this laptop: Windows version, free disk space (about 10 GB needed), RAM, webcam, Git, Unity Hub, Unity 2021.3.5f1. Tell me
   what is missing. Ask before you download or install anything, and use only official sources.
2. Copy `<ZIP FOLDER>\MoveMindsAR\Assets\StreamingAssets` and `<ZIP FOLDER>\MoveMindsAR\Assets\Editor` into
   `ar\MoveMindsAR\Assets\`. They are course files and must stay out of Git (already ignored).
3. Guide me through the Unity Personal licence and opening the project from Unity Hub. Unity downloads Vuforia 9.8.13 itself.
4. Read `%LOCALAPPDATA%\Unity\Editor\Editor.log` and fix every compile error.
5. Ask me to click **MoveMinds → Set up and test everything**. Read `ar/MoveMindsAR/Logs/moveminds-tests.txt` and look at
   `Logs/preview.png`. Fix failures and repeat until all tests pass.
6. Check the size risk in `AR_HANDOVER.md` §8 item 1: the shapes must stand on the card and fit inside it.
7. Guide me to enter my own Vuforia key and choose the webcam, then go through `MANUAL_TESTING.md` §6 with me, one
   step at a time. I do the physical steps and tell you what I see.
8. With Laptop 1 running `start-laptop1.bat`, connect the laptops (`AR_HANDOVER.md` §7). Test the browser health page before Unity.
9. Update `PROJECT_STATUS.md`, `MANUAL_TESTING.md` and `AR_HANDOVER.md` with the real results.
10. Commit on `feature/ar`, push, and open a pull request to `develop`.

**Rules:**

- I do these myself: sign-ins, licence agreements, licence keys, Windows permission prompts. Tell me exactly what to click.
  Never ask me to paste a password or key into the chat, and never print the key from `VuforiaConfiguration.asset`.
- Never commit: `VuforiaConfiguration.asset`, `Library/`, `Temp/`, `Logs/`, course pictures or target files, Vuforia itself,
  photos or videos of people. Do commit `.meta` files, scenes, `Packages/` and `ProjectSettings/`. Run `git status` before each commit.
- Do not say that something compiled, was tested or works unless you saw it on this laptop. Report failures. Never invent results.
  `CardPreview` is not AR and must not be presented as AR.
- Do not change the backend, the frontend or `backend/app/ar_link.py` without asking me; Laptop 1 depends on them. The AR app must
  keep working offline, must never use `localhost` for Laptop 1, and must use only port 8010.
- Do not force-push, do not overwrite team members' work, do not make the repository public.
- Keep Unity 2021.3.5f1 and Vuforia 9.8.13 unless I agree to change them.
- Use simple English.

Start with step 1.
