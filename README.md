<img src="src/web/public/icon-512.png" width="160" alt="F1 Pitwall">

F1 Pitwall is an F1 site: live timing, replays of recent sessions, and season stats with a championship clinch calculator.

Everyone can use live timing, replays, results, and stats without sign-in.
Google sign-in is necessary only for new radio transcripts, session reminders, and F1TV tokens. Transcripts use Azure Speech, so only signed-in users can start them. Everyone can read saved transcripts. All Google accounts with a verified email address can sign in.
Each user saves an own F1TV token in Settings. The server opens one live connection with a valid token. All users with a valid token share that connection and get the car positions.
The server keeps the tokens in `$DATA_DIR/tokens.json` with mode 0600, under a hash of the email address.
Signed-in users get the same TV delay and favourite driver on all devices. The server keeps them in `$DATA_DIR/settings`, under a hash of the email address. The app reads them at start, every 15 seconds and when it becomes visible.

- React + Vite + Tailwind in `src/web`, Hono server in `src/server`, shared logic in `src/shared`.
- Live timing comes from `livetiming.formula1.com`. Results and standings come from Jolpica-F1.
- It runs on the Always Free Oracle VM `f1` (`VM.Standard.E2.1.Micro`, 1 GB memory, 1/8 OCPU) as the podman quadlet `f1`. `infra/oracle/` holds the VM setup.

## Run it

```sh
pnpm install
pnpm dev
pnpm test
```

`pnpm dev` turns off Google sign-in. Set `PORT` and `VITE_PORT` to run more than one dev server, such as `PORT=0 VITE_PORT=0 pnpm dev`. The value 0 selects an unused port. Set `NO_LIVE=1` to turn off live timing, so that the app shows replays during a live session.
Set `LIVE_REPLAY` to a file in `recordings/` to replay a recorded session as a live session. See the [live replay skill](.claude/skills/live-replay/SKILL.md).
The F1 archive returns HTTP 401 without an F1TV token, so replays and the session list need one. Save a token in Settings.
The server keeps the token in the `data` folder of the checkout. Set `DATA_DIR` to use a different folder, and set it to an empty value to keep data only in memory.
Put `DATA_DIR=<absolute path to the main checkout>/data` in `.env` in the main checkout to share the token with all worktrees. `pnpm dev` reads that file in each worktree. A `.env` in the worktree overrides it.
Read an archive file with the saved token from a worktree. For example, `Meetings[].Circuit.Key` in `2026/Index.json` gives the circuit keys of the season:

```sh
node --env-file="$(git rev-parse --path-format=absolute --git-common-dir)/../.env" --input-type=module -e 'const t = await import("./src/server/token.ts"); await t.load(); const { archive } = await import("./src/server/origin.ts"); process.stdout.write(await (await archive(process.argv[1])).text())' 2026/Index.json
```

Stop `pnpm dev` with Ctrl+C. The command stops both servers and the Node watcher.
The command checks both ports before startup.
Wait for both readiness messages before opening the printed Vite URL.
If the server prints `Failed running 'src/server/main.ts'`, read the error above it. Fix the error, or run `touch src/server/main.ts` to restart the server.
Run `DEV_WATCH=0 pnpm dev` if file watchers report `EMFILE`. Vite then polls for edits. Restart the command after server edits.
Give the command network permission if the sandbox blocks local ports.

Jolpica requests share one queue per server, including sprint qualifying requests.
The server retries HTTP 429 twice and follows `Retry-After` for waits of at most one minute.
When a cached response is old, the server sends it and refreshes it in the background.
The server preserves cached responses after a failed refresh. Longer cooldowns fail without sending more requests.
With `DATA_DIR`, the server saves each response to `jolpica/v1/` in that directory. A restarted server, or a server in another worktree, reads the saved responses first.
The server does not refresh a response for a past season after it gets one from a later year.
Start preview servers one at a time. Multiple servers share the upstream IP limit. Without a shared `DATA_DIR`, they also keep separate caches.
See the [Jolpica rate limits](https://github.com/jolpica/jolpica-f1/blob/main/docs/rate_limits.md).

`scripts/circuits.py` refreshes `src/server/circuits.json`. It needs UnityPy. Run `python3 -m venv /tmp/unitypy && /tmp/unitypy/bin/pip install UnityPy && /tmp/unitypy/bin/python scripts/circuits.py`.

## T3 worktrees

Import the `Setup Worktree` action from `t3.json` in T3 project settings once.
Start each task in a new thread and worktree. The action updates the branch and installs dependencies.
Run `CI=true pnpm install --frozen-lockfile` with network permission if an install requires confirmation without a terminal.
Keep installation and checks in the same permission context. Keep dependencies separate for each worktree.
After merge, run `pnpm worktree:cleanup . <pr-number> --branch-only --apply` from the task worktree. A workflow deletes the remote `screenshots/pr-<pr-number>` branch when the PR closes.
The setup action also runs `pnpm worktree:cleanup --merged --apply` for tasks that merged after their thread stopped.
The sweep removes each merged worktree unless a process uses it as its working directory. T3 can keep running.

## Deploy

Push to `main`. CI refreshes the bundled calendar, builds the amd64 image and pushes `ghcr.io/olamva/f1-pitwall:latest`. On the VM, `podman-auto-update.timer` pulls a new image every five minutes and restarts the app.

`infra/oracle/launch.sh` launches the VM with `infra/oracle/cloud-init.yaml`. It retries until Oracle has capacity. `F1_SSH=ubuntu@<VM IP> infra/oracle/configure.sh` installs the quadlet `infra/oracle/f1.container` and the Caddy site, and restarts both. Caddy serves the app at `f1.ola-vassbotn.no`. Caddy compresses all responses except the `/api/*/stream` event streams. Caddy 2.6 holds compressed events in a buffer, so the browser gets no events. Caddy serves only HTTP/1.1 and HTTP/2. The firewall drops UDP port 443, so HTTP/3 requests from iOS fail with "Load failed". The container uses the host network on port 8080, because the host firewall rejects traffic from the podman bridge. The firewall also blocks port 8080 from outside.

The unit has `MemoryMax=700M`, and the VM has a 1 GB swap file. Run `sudo systemctl status f1` and `sudo journalctl -u f1 -f` on the VM for the memory, the state and the logs.

The quadlet sets `DATA_DIR=/srv/f1`. The server keeps the F1TV tokens, the push subscriptions, the user settings, the transcripts and the pace cache in that directory. In production, the server also writes each live timing message of the current session to `$DATA_DIR/live`. After a restart, it reads these messages again, so that a TV delay starts at once. With an empty `DATA_DIR`, the server keeps the tokens in memory and turns off notifications and settings sync.

Keep the other settings in `/etc/f1/env` on the VM, with mode 0600:

| Variable                                                 | Use                                                   |
| -------------------------------------------------------- | ----------------------------------------------------- |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`                   | The Google OAuth client                               |
| `OIDC_AUTH_SECRET`                                       | The key of the session cookie, at least 32 characters |
| `F1_ORIGIN`                                              | The relay origin for F1 archives and live timing      |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push                                              |
| `SPEECH_ENDPOINT`, `SPEECH_KEY`                          | The Azure OpenAI account for transcripts              |
| `VOICE_ENDPOINT`, `VOICE_KEY`                            | The Azure Speech account for transcripts              |

Google sign-in uses the callback `https://<host>/.auth/login/google/callback`. The Google OAuth client must list it as an authorized redirect URI. A session lasts 30 days.

The server uses `F1_ORIGIN` as the base URL for F1 archives and live timing. The default is `https://livetiming.formula1.com`. That host refuses Oracle IP addresses, so `F1_ORIGIN` points to the Cloudflare relay in `relay/`. F1 lost the 2022 archive in a 2024 server migration. When F1 denies an archive file, the server gets it from the FastF1 mirror without the F1TV token.

Two Azure accounts in the resource group `f1` make the transcripts. The Azure OpenAI account `f1-speech-b401e2` is in Norway East. The Azure Speech account `f1-voice-se-b401e2` is in Sweden Central. No tool manages them. The VM keeps their keys in `/etc/f1/env`.

## Notifications

Signed-in users can turn on session reminders in Settings. On iOS, the app must be on the Home Screen. The server checks the current and next season calendars every five minutes. It sends a Web Push notification 15 minutes and 5 minutes before each session. It also sends a notification to a user one day before the F1TV login of that user expires. It removes subscriptions that the push service reports as expired.

If the calendar source fails, the server uses the schedule bundled during the last deployment. A deployment stops if it cannot refresh that schedule. Run `pnpm sessions` to refresh `infra/sessions.json` during local work.

The server keeps the subscriptions in `$DATA_DIR/push`. `VAPID_PUBLIC_KEY` is the base64url public point and `VAPID_PRIVATE_KEY` is the base64url private value, as `web-push generate-vapid-keys` prints them. A new VAPID key makes current subscriptions invalid, so users must turn notifications on again. Keep the VAPID key when you move the app.
