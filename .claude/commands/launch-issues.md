---
description: Launch one T3 thread for each of a number of open GitHub issues
argument-hint: "<number of issues> [issue numbers]"
---

Launch T3 threads for open GitHub issues: $ARGUMENTS

The first argument is the number of issues. Other arguments are issue numbers to use first. Ask the user for the number if the argument is empty.

## 1. Check this thread

Read this thread with `t3_thread_configure`. `t3_thread_launch` requires `runtimeMode` `full-access` and `interactionMode` `default`. If this thread has other modes, tell the user to switch to Full access, and stop.

Use the provider instance and the model of this thread for all launches. T3 balances the load between the accounts.

## 2. Choose the issues

Run `gh issue list --state open --limit 200 --json number,title,labels,createdAt`.

Do not use an issue if one of these is true:

- An unsettled thread has a title that starts with `#<number> `. Use `t3_thread_list` with `settled` false.
- `git ls-remote --heads origin t3code/issue-<number>` prints a branch.
- The issue has the label `low priority`, `wontfix`, `duplicate`, `invalid`, or `question`. Use a `low priority` issue only if the user names it.

Use the issues from the arguments first. Then prefer issues with the label `bug`. Then prefer the oldest issues.

Read each candidate with `gh issue view <number>`. Search `src/` for the files that each issue will probably change. Do not choose two issues that change the same file or the same feature. Do not choose an issue that changes a file that a running thread changes. Get the scope of a running thread from its title and its issue. Use `t3_thread_list` with the statuses `preparing`, `queued`, `starting`, `running`, and `waiting` to find the running threads.

Launch fewer issues if not enough issues fit, and tell the user why. If an overlap is necessary, tell each of the two threads about the other thread in its message.

## 3. Choose the effort

- `xhigh`: the change touches the server and the client, a protocol, a cache, concurrency, or a large UI.
- `high`: all other issues.
- `medium`: only a text change or a change of one or two lines.

## 4. Launch the threads

Call `t3_thread_launch` once for each issue. If a call fails, run `t3_thread_list` before you try again.

```json
{
  "title": "#305 Improve the team radio panel",
  "workspaceStrategy": {
    "type": "worktree",
    "baseRef": "main",
    "branch": "t3code/issue-305",
    "startFromOrigin": true
  },
  "modelSelection": {
    "instanceId": "claudeAgent",
    "model": "claude-opus-5-5",
    "options": [{ "id": "effort", "value": "high" }]
  },
  "message": "Resolve GitHub issue #305. Read it with `gh issue view 305`. Follow AGENTS.md. Put `Closes #305` in the PR description."
}
```

Launch the first thread alone. Confirm that the response shows the correct effort. Then launch the other threads.

## 5. Report

Show a table with the issue, the title, the thread link, and the effort. Name the issues that you did not use because of an overlap.
