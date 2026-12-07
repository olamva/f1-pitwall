# Parallel work

Treat a task as done only when its changes are in a pull request and merged into `main`.
If a required step is blocked, report the current status and the blocker. Do not report the task as done.

Use one branch and one worktree for each task. Use the branch that T3 creates. Do not create a second branch.
If T3 skipped setup, run `git fetch origin main`, `git merge --ff-only origin/main`, and `CI=true pnpm install --frozen-lockfile` before edits.
Create a new branch from `origin/main` only in a detached checkout.
Keep edits in the task worktree. Do not change another task's branch or worktree.
Before you edit, run `gh pr list --state open --json number,files`. If an open PR changes a file that you must change, keep the overlap small and tell the user.
Coordinate changes to shared state with concurrent agents. Worktrees do not isolate this state:

- the main checkout at `~/Developer/f1-pitwall` and its `.git` directory, including the stash
- the dev server ports `8787` and `5173`
- the Jolpica rate limit, which all local servers share
- the Azure transcript accounts, and GitHub settings and variables

Run `PORT=0 VITE_PORT=0 pnpm dev` in each worktree. Point preview and Playwright checks at the Vite URL that it prints.
Give `pnpm dev` network permission if the sandbox blocks local ports.
Start preview servers one at a time. Multiple servers share the Jolpica IP limit. Without a shared `DATA_DIR`, they also keep separate caches.

Import the `Setup Worktree` action from `t3.json` in T3 project settings once. The action updates the branch and installs dependencies.
Run `CI=true pnpm install --frozen-lockfile` with network permission if an install requires confirmation without a terminal.
Keep installation and checks in the same permission context. Keep dependencies separate for each worktree.

Put `DATA_DIR=<absolute path to the main checkout>/data` in `.env` in the main checkout to share the F1TV token and the Jolpica cache with all worktrees. `pnpm dev` reads that file in each worktree. A `.env` in the worktree overrides it.
Read an archive file with the saved token from a worktree. For example, `Meetings[].Circuit.Key` in `2026/Index.json` gives the circuit keys of the season:

```sh
node --env-file="$(git rev-parse --path-format=absolute --git-common-dir)/../.env" --input-type=module -e 'const t = await import("./src/server/token.ts"); await t.load(); const { archive } = await import("./src/server/origin.ts"); process.stdout.write(await (await archive(process.argv[1])).text())' 2026/Index.json
```

## Bug reports

Run `pnpm frames` on each screen recording that the user sends. Read the frames before you write code.
Before you write code, list each behavior that the user expects as a checklist, such as "Weather moves under the tower, and the left column stays sticky".
Check each item before you report the task as done. Report the result for each item.
Replay a reported gesture with `pnpm shot --drag`, or in the iOS Simulator for an iOS-only bug. Code reading and static screenshots do not prove a gesture or motion fix.

## Pull requests

Ship with `pnpm ship "<commit message>" --body "<what changed and why>"`. Use the commit-style format.
The command formats, commits, merges `origin/main`, runs the typecheck, test and build, pushes, opens the PR and turns on auto-merge.
Run it again for each later commit. Follow its output for conflicts and for a PR that is already merged.
Then call `link_pull_request` and `watch_pull_request`, and end the turn. T3 wakes the thread when the checks finish or a comment arrives.
Load `link_pull_request`, `watch_pull_request` and `unwatch_pull_request` with one ToolSearch call.
After a ship with `--hold`, call only `link_pull_request`. Call `watch_pull_request` after the user approves and you turn on auto-merge.
The lint allows 500 lines in each file and limits `complexity`. Run `pnpm --silent lint <file>` after you edit a file. A Claude Code hook does this for you.
If a check fails, fix it and run `pnpm ship` again.
Review the final diff. Resolve review feedback within the task scope. Resolve each review thread, because an open thread blocks auto-merge.
Run each `gh` command as a separate shell call, so the allow rules apply.
The user approves agents to merge minor visual changes and non-visual changes without more review.
Do not merge a stack of pull requests. Do not force-push, bypass branch protection, or use `gh pr merge --admin`.

## After the merge

When T3 reports that the checks passed, run `pnpm worktree:cleanup . <pr-number> --branch-only --apply`, then call `unwatch_pull_request`.
The cleanup waits for auto-merge, verifies the merged PR, detaches the checkout, and deletes the local branches.
A workflow deletes the remote `screenshots/pr-<pr-number>` branch when the PR closes.
The setup action also runs `pnpm worktree:cleanup --merged --apply` for tasks that merged after their thread stopped.
The sweep removes each merged worktree unless a process uses it as its working directory. T3 can keep running.
Do not wait for deployment.
File each papercut before your last `pnpm ship`. A later papercut cannot get to `main`, and it blocks the cleanup. Report that friction in the final response.
If a task ends without a pull request, and `git status --porcelain` and `git log origin/main..HEAD` show nothing, run `git switch --detach` and then `git branch -d <branch>` in the task worktree.
Report cleanup only when it failed or is blocked.
Never force worktree removal. Preserve uncommitted files, ignored files that are not build output, and commits that are absent from `origin/main`.
Create each temporary checkout with `git worktree add --detach` under `/tmp`. Remove it with `git worktree remove` after you check it for local files.
Stop every dev server and preview process that you started before the final response.
Shut down each simulator that you opened with `device_close` and `shutdown: true` before the final response. A booted simulator uses about 700 MB of memory.
The cleanup output lists the booted simulators. Shut down the ones that you opened.

## Findings

Implement a fix that an investigation shows is worth doing. Do not end with a list of options and a question.
Ask only about decisions that change the design or need visual approval.

## Production

For a production error, read the server logs first with `pnpm --silent logs`. Add `--since=-1h` or `-n 1000` as needed.
Do not send test requests to production replay endpoints.

## Live timing

Test live timing changes with a recorded session. Follow `.claude/skills/live-replay/SKILL.md`.
Measure live screen performance with `pnpm perf`. The user watches live timing on an iPhone, as an installed PWA.

## UI code

Search `src/web` for an existing component before you write a new control. Use `Tabs` from `src/web/Tabs.tsx` with `small` for toggles.
Do not use a see-through red tint or glow in light mode. The user sees it as pink.
Use a solid red surface (`#e10600` to `#7f1d1d`) with white content in light mode. Redefine the zinc tokens on the red element, as `.featured` in `src/web/index.css` does.

## Visual review

Get explicit visual approval for a noticeable change to layout, navigation, typography, color, component styling, or responsive behavior.
An isolated correction that keeps the existing design is minor and needs no approval. Ask when the classification is unclear.
Copy-only text changes, spacing and alignment corrections, and bug fixes that restore the approved look are minor.
Before you ship a touch, popover or sheet change, check it at phone size in the iOS Simulator.
Capture screenshots with `pnpm shot`, and follow `.claude/skills/screenshots/SKILL.md`. Do not use the T3 preview tools for screenshots.
Show the before and after screenshots and ask for approval after the change is complete.
Put the before and after screenshots in one image with `pnpm shot:compare`. Also show an after image that marks each change with a box, an arrow and a label.
Ship with `--hold` until the user approves. Then run `gh pr merge <pr-number> --auto --merge` and call `watch_pull_request`.
Treat a missing approval as a blocker. Ask again if a later change alters the approved appearance.
