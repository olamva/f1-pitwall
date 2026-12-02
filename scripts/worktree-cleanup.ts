import { execFileSync, spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, sep } from "node:path";

const regenerable = [
  "node_modules",
  "dist",
  ".vite",
  ".pnpm-store",
  "infra/.terraform",
  "data/jolpica",
].map((path) => `:!${path}`);

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const contains = (cwd: string, commit: string, tip: string) =>
  spawnSync("git", ["merge-base", "--is-ancestor", commit, tip], { cwd })
    .status === 0;

if (process.argv[2] === "--merged") {
  const merged = JSON.parse(
    execFileSync(
      "gh",
      [
        "pr",
        "list",
        "--state",
        "merged",
        "--base",
        "main",
        "--limit",
        "1000",
        "--json",
        "number,headRefName,headRefOid",
      ],
      { encoding: "utf8" },
    ),
  ) as { number: number; headRefName: string; headRefOid: string }[];
  for (const entry of git(
    process.cwd(),
    "worktree",
    "list",
    "--porcelain",
    "-z",
  )
    .split("\0\0")
    .filter(Boolean)) {
    const lines = entry.split("\0");
    const target = lines[0]!.slice("worktree ".length);
    const head = lines[1]!.slice("HEAD ".length);
    const branch = lines
      .find((line) => line.startsWith("branch "))
      ?.slice("branch refs/heads/".length);
    const pr = merged.find(
      (pr) =>
        pr.headRefOid === head ||
        (pr.headRefName === branch && contains(target, head, pr.headRefOid)),
    );
    if (!pr || (process.argv.includes("--branch-only") && !branch)) continue;
    const result = spawnSync(
      process.execPath,
      [process.argv[1]!, target, String(pr.number), ...process.argv.slice(3)],
      { encoding: "utf8" },
    );
    console.log(
      result.status === 0
        ? result.stdout.trim()
        : JSON.stringify({
            target,
            error: result.stderr.match(/^Error: (.*)$/m)?.[1] ?? result.stderr,
          }),
    );
  }
  const numbers = new Set(merged.map((pr) => String(pr.number)));
  const orphans = [
    ...git(
      process.cwd(),
      "for-each-ref",
      "--merged=refs/remotes/origin/main",
      "--format=%(worktreepath)%(refname:short)",
      "refs/heads/t3/",
    )
      .split("\n")
      .filter((name) => name.startsWith("t3/")),
    ...git(
      process.cwd(),
      "for-each-ref",
      "--format=%(refname:short)",
      "refs/heads/screenshots/",
    )
      .split("\n")
      .filter((name) => numbers.has(name.slice("screenshots/pr-".length))),
  ];
  if (process.argv.includes("--apply") && orphans.length)
    git(process.cwd(), "branch", "-D", ...orphans);
  console.log(JSON.stringify({ orphanBranches: orphans }));
  process.exit(0);
}

const [path, number, ...flags] = process.argv.slice(2);
if (
  !path ||
  !/^\d+$/.test(number ?? "") ||
  flags.some((flag) => !["--apply", "--branch-only"].includes(flag)) ||
  new Set(flags).size !== flags.length
)
  throw new Error(
    "Use pnpm worktree:cleanup <path> <pr-number> | --merged [--branch-only] [--apply].",
  );

const apply = flags.includes("--apply");
const branchOnly = flags.includes("--branch-only");
const cwd = process.cwd();
const target = realpathSync(path);
const main = realpathSync(
  dirname(git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir")),
);
if (target === main) throw new Error("Preserve the main checkout.");
const current = realpathSync(cwd);
if (!branchOnly && (current === target || current.startsWith(target + sep)))
  throw new Error("Run worktree removal from another checkout.");

const view = () =>
  JSON.parse(
    execFileSync(
      "gh",
      [
        "pr",
        "view",
        number!,
        "--json",
        "state,baseRefName,headRefName,headRefOid,mergeCommit,url,autoMergeRequest",
      ],
      { cwd, encoding: "utf8" },
    ),
  ) as {
    state: string;
    baseRefName: string;
    headRefName: string;
    headRefOid: string;
    mergeCommit: { oid: string } | null;
    url: string;
    autoMergeRequest: unknown;
  };
let pr = view();
for (
  const end = Date.now() + 120_000;
  pr.state === "OPEN" && pr.autoMergeRequest && Date.now() < end;
  pr = view()
)
  await new Promise((done) => setTimeout(done, 5000));
git(
  cwd,
  "-c",
  "url.https://github.com/.insteadOf=git@github.com:",
  "fetch",
  "--prune",
  "origin",
);
const entry = git(cwd, "worktree", "list", "--porcelain", "-z")
  .split("\0\0")
  .find((value) => value.split("\0")[0] === `worktree ${target}`);
if (
  !entry ||
  entry.split("\0").some((line) => /^(locked|prunable)( |$)/.test(line))
)
  throw new Error("The worktree is absent, locked, or prunable.");
const branch =
  entry
    .split("\0")
    .find((line) => line.startsWith("branch "))
    ?.slice("branch refs/heads/".length) ?? pr.headRefName;
const head = git(target, "rev-parse", "HEAD");
if (pr.state !== "MERGED")
  throw new Error(`PR #${number} is ${pr.state}. Run again after it merges.`);
if (
  branch === "main" ||
  pr.baseRefName !== "main" ||
  !pr.mergeCommit ||
  !contains(cwd, head, pr.headRefOid)
)
  throw new Error("The worktree does not match the merged PR.");
git(cwd, "merge-base", "--is-ancestor", head, "refs/remotes/origin/main");
git(
  cwd,
  "merge-base",
  "--is-ancestor",
  pr.mergeCommit.oid,
  "refs/remotes/origin/main",
);
const dirty = git(target, "status", "--porcelain", "--untracked-files=all");
if (dirty)
  throw new Error(
    `Preserve uncommitted or untracked files: ${dirty.split("\n").join(", ")}`,
  );
const local = git(cwd, "branch", "--list", branch);
if (local && git(cwd, "rev-parse", `refs/heads/${branch}`) !== head)
  throw new Error("Preserve the changed local branch.");
const screenshots = `screenshots/pr-${number}`;

if (!branchOnly) {
  const kept = git(
    target,
    "ls-files",
    "--others",
    "--ignored",
    "--exclude-standard",
    "--",
    ...regenerable,
  )
    .split("\n")
    .filter(Boolean);
  if (kept.length)
    throw new Error(`Preserve the ignored paths: ${kept.join(", ")}`);
  const files = spawnSync(
    "lsof",
    ["-n", "-a", "-u", String(process.getuid!()), "-d", "cwd", "-Fn"],
    { encoding: "utf8" },
  );
  if (files.error || files.status !== 0)
    throw new Error("Cannot verify process working directories.");
  if (
    files.stdout
      .split("\n")
      .some(
        (line) => line === `n${target}` || line.startsWith(`n${target}${sep}`),
      )
  )
    throw new Error("A process still uses the worktree.");
}

if (apply) {
  if (git(cwd, "branch", "--list", screenshots))
    git(cwd, "branch", "-D", screenshots);
  if (local) {
    git(target, "switch", "--detach", pr.headRefOid);
    git(target, "branch", "-d", branch);
  }
  if (!branchOnly) git(main, "worktree", "remove", target);
}
console.log(
  JSON.stringify({
    target,
    branch,
    pullRequest: pr.url,
    removed: apply && !branchOnly,
    branchRemoved: apply && !!local,
  }),
);
const booted = spawnSync(
  "xcrun",
  ["simctl", "list", "devices", "booted", "--json"],
  { encoding: "utf8" },
);
const simulators =
  booted.status !== 0
    ? []
    : Object.values(
        JSON.parse(booted.stdout).devices as Record<string, { name: string }[]>,
      )
        .flat()
        .map((device) => device.name);
if (simulators.length)
  console.error(
    `Booted simulators: ${simulators.join(", ")}. Shut down the ones that you opened.`,
  );
