# Contributing to MoveMinds

## 1. Clone and install

```powershell
git clone https://github.com/sama7705/MoveMinds.git
cd MoveMinds
cd backend; python -m venv .venv; .venv\Scripts\activate; pip install -r requirements.txt; cd ..
cd frontend; npm install; cd ..
```

You need to be added as a collaborator first (the repository is private). Accept the e-mail
invitation from GitHub (or open https://github.com/sama7705/MoveMinds/invitations), then clone.
The first `git clone` opens a browser window to sign in to GitHub (Git Credential Manager).

**Inviting teammates (repository owner only):** GitHub → MoveMinds → Settings → Collaborators →
Add people → their GitHub username → **Write** access. Or with the GitHub CLI:

```powershell
gh api -X PUT repos/sama7705/MoveMinds/collaborators/THEIR_USERNAME -f permission=push
gh api repos/sama7705/MoveMinds/invitations --jq ".[].invitee.login"   # pending invitations
```

**Who works where:** `docs/TASK_DISTRIBUTION.md` (work packages, branches, file ownership).

## 2. Run

Two terminals:

```powershell
cd backend; .venv\Scripts\activate; uvicorn app.main:app --port 8000
```

```powershell
cd frontend; npm run dev
```

Open http://localhost:5173 in Chrome or Edge. Details and troubleshooting: `README.md`.

## 3. Branches

| Branch | Purpose |
|---|---|
| `main` | Stable, tested code only. Never commit directly. |
| `develop` | Integration. Feature branches are merged here by pull request. |
| `feature/context-crud` | Roles, per-user context, content CRUD (backend) |
| `feature/teacher-admin` | Teacher and admin interfaces |
| `feature/yolo-dollarpy` | YOLO object tracking + DollarPy object gestures |
| `feature/mediapipe-dollarpy` | Skeleton gestures with DollarPy + app actions |
| `feature/ar` | Surface-based AR activity |
| `feature/face-identification` | Face identification + authorised registration |
| `feature/expression-adaptation` | Facial expression monitoring + adaptive UI |
| `feature/gaze-heatmap` | Gaze tracking, heatmap, 4-region highlight |
| `feature/evaluation` | Experiment workbook, ANOVA, heuristic evaluation |
| `docs/phase2-corrections` | PACT, scenarios, surveys, critical analysis |

One feature per branch. Do not mix unrelated features.

## 4. Daily workflow

```powershell
git checkout develop
git pull
git checkout feature/<name>          # existing branch
git merge develop                    # bring in the latest integrated work
# ... edit, then test:
cd backend; python -m pytest; cd ..
cd frontend; npm test; npm run build; cd ..
git add <files>
git commit -m "feature-name: short description of the change"
git push
```

New branch: `git checkout develop; git pull; git checkout -b feature/<name>; git push -u origin feature/<name>`.

Commit messages: start with the area, describe what changed and why, e.g.
`context-crud: add assignments table and API`.

## 5. Pull requests

1. Push your branch.
2. On GitHub, open **Pull request** with **base: `develop`** and **compare: your branch**
   (or `gh pr create --base develop`).
3. Describe what changed, how you tested it (automated tests, manual camera test, or not tested),
   and screenshots for UI changes.
4. Another teammate reviews. Merge only when the tests pass.
5. `develop` is merged into `main` by pull request when a milestone is tested end to end.

## 6. Rules

- **Never commit private data:** `.env` files, the database (`*.db`), `backend/recordings/`,
  `registered_faces/`, participant recordings or experiment data, API keys, model weights (`*.pt`).
  Check `git status` before every commit. If something private was committed, tell the team
  immediately; deleting it in a later commit does not remove it from history.
- **Never invent results.** Survey answers, experiment measurements and test results must be real.
  Say "not tested" when something was not tested.
- Keep the app runnable. Run the tests before pushing.
- Students control the app by gestures; teachers and admins may use mouse and keyboard.
- Follow the course labs (`hci/lab`) for each feature and note any deviation in the PR.

## 7. Common problems

| Problem | Fix |
|---|---|
| `git push` rejected (non-fast-forward) | `git pull --rebase`, fix conflicts, `git push` |
| Merge conflict | Open the files with `<<<<<<<` markers, keep the right parts, delete the markers, `git add` them, `git commit` (or `git rebase --continue`) |
| Committed to the wrong branch (not pushed) | `git branch feature/x` (save it), `git reset --hard origin/<branch>` on the wrong branch, `git checkout feature/x` |
| `package-lock.json` conflict | Take `develop`'s version, run `npm install`, commit the result |
| Database errors after pulling | `cd backend; python -m tools.init_db --reset` (local data only) |
| "Permission denied" on push | Accept the collaborator invitation; sign in with `gh auth login` or Git Credential Manager |
