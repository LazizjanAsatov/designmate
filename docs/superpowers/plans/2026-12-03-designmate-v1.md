# Designmate v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Designmate v1: one-command setup (Windows + macOS) that installs a locked Figwright 0.8.1
for Claude Code, two themes with a theme-to-code script, and two Claude skills for building polished
Figma designs.

**Architecture:** All setup logic lives in one dependency-free Node CLI (`scripts/setup.mjs`); `setup.ps1`
and `setup.sh` are thin wrappers that only check Node and call it. Figwright is never committed here:
setup downloads its plugin zip and skill files at a pinned commit, verifies SHA-256 against
`designmate.lock.json`, and installs its npm package from a committed lock with `npm ci`. Themes are
W3C DTCG JSON; `scripts/build-theme.mjs` emits CSS, a Tailwind v4 `@theme` block and a Python module.

**Tech Stack:** Node ≥ 20.19 (built-ins only: `node:test`, `node:assert`, `fetch`, `crypto`,
`child_process`), Windows PowerShell 5.1, bash 3.2, Markdown skills, W3C DTCG tokens.

**Spec:** `docs/superpowers/specs/2026-12-03-designmate-design.md`

## Global Constraints

- Node range everywhere: `^20.19.0 || >=22.12.0` (Figwright's engines). Node 21 is rejected.
- Our scripts use Node built-ins only — no npm dependencies outside `mcp/`.
- `setup.ps1` runs on Windows PowerShell 5.1 (no `&&`, `||`, ternary, `??`), ASCII only.
- `setup.sh` runs on bash 3.2, `set -euo pipefail`, LF line endings only.
- Tests never touch the real `~/.claude`, `~/.claude.json` or `~/.designmate`: every test sets all
  `DESIGNMATE_*` overrides to temp paths.
- Network access only to: the pinned GitHub release asset, `raw.githubusercontent.com` at the pinned
  commit, and the npm registry via `npm ci`. No telemetry.
- Public repo: no company, person or processor names, no logos; the only names are the author
  (LICENSE) and Figwright's credit.
- Figwright's files are never committed to this repo; copies on users' machines keep Figwright's LICENSE.
- User-facing text: plain English, short sentences.
- Implementers do not run `git`; the orchestrator commits each task after review.

## Review Focus

1. Paths with spaces (`C:\Program Files\nodejs\node.exe`, a user folder like `Some One`) must reach
   `npm`, `claude` and `.claude.json` intact → Task 2 test `paths with spaces survive`.
2. A failed or interrupted download must not leave a half-installed plugin, and a re-run must verify
   again → Task 2 test `corrupted zip fails cleanly`.
3. A user who already registered `figwright` another way (e.g. `npx`) must not be overwritten
   silently → Task 2 tests `foreign figwright entry refused` / `--force replaces it`.
4. Uninstall after manual deletions, or with a foreign `figwright` entry, must remove only ours and
   never crash → Task 2 test `uninstall removes only ours`.
5. Missing, old or odd Node versions (18, 20.18, 21, 23) must be explained, never passed to the core
   → Task 3 version-gate tests.

## Shared Interfaces (all tasks rely on these exact names)

**Setup CLI** — `node scripts/setup.mjs <install|check|uninstall> [--force]` (never prompts)
- Exit codes: `0` success, `1` error, `2` check found problems.
- Output lines start with one of: `[ok]` `[done]` `[skip]` `[missing]` `[wrong]` `[warn]` `[error]`.
- Env overrides (defaults in brackets): `DESIGNMATE_HOME` [`<home>/.designmate`],
  `DESIGNMATE_SKILLS_DIR` [`<home>/.claude/skills`], `DESIGNMATE_CLAUDE` [`claude`],
  `DESIGNMATE_CLAUDE_JSON` [`$CLAUDE_CONFIG_DIR/.claude.json`, else `<home>/.claude.json`],
  `DESIGNMATE_NPM` [`npm`], `DESIGNMATE_LOCK` [`<repo>/designmate.lock.json`],
  `DESIGNMATE_OFFLINE_DIR` [unset; when set, artifacts are read from it instead of downloaded:
  plugin at `<dir>/<zip file name>`, files at `<dir>/files/<lock path>`],
  `DESIGNMATE_FIGMA_APP` [Windows `%LOCALAPPDATA%\Figma\Figma.exe`, macOS `/Applications/Figma.app`].
- Installed layout: `<HOME>/mcp/<ver>/` (package.json, package-lock.json, node_modules),
  `<HOME>/figwright-plugin/<ver>/manifest.json` (+ `dist/`), `<HOME>/install.json`,
  skills `figma-build`, `figma-codegen`, `designmate-system`, `designmate-screens` under the skills
  dir; `<SKILLS>/designmate-system/themes/*.tokens.json` copied from repo `themes/`.
- MCP entry: name `figwright`, user scope, `command` = absolute path of the Node running setup
  (`process.execPath`), `args` = [`<HOME>/mcp/<ver>/node_modules/@figwright/mcp/dist/index.mjs`].
  Read from `.claude.json` → `mcpServers.figwright`; written only via
  `claude mcp add --scope user figwright -- <command> <entry>` and
  `claude mcp remove figwright --scope user`.
- `install.json`: `{ "schema": 1, "figwright": "0.8.1", "installedAt": "<ISO>", "node": "<path>",
  "entry": "<path>", "skills": ["figma-build","figma-codegen","designmate-system","designmate-screens"] }`.

**Wrappers** — `setup.ps1 [-Check] [-Uninstall] [-Force] [-Yes]`, `setup.sh [--check] [--uninstall]
[--force] [--yes]`; both honor `DESIGNMATE_NODE` (node executable to use, default `node` on PATH).

**Theme tokens** (DTCG paths; both themes define all of them):
- `color.neutral.{0,50,100,200,300,400,500,600,700,800,900,950}`, `color.primary.{50,100,…,950}`
- `role.{bg, surface, surface-muted, border, border-strong, text, text-secondary, text-tertiary,
  primary, primary-hover, primary-soft, on-primary, success, success-soft, warning, warning-soft,
  danger, danger-soft, info, info-soft, idle, idle-soft}` (aliases into the scales or hex)
- `font.family.sans` = `["Inter", "Segoe UI", "system-ui", "sans-serif"]`
- `type.{display, h1, h2, h3, body, body-strong, small, caption, number}` (typography composite;
  `number` carries `$extensions.designmate.tabularNums: true`)
- `space.{0,1,2,3,4,5,6,8,10,12,16}` = 0,4,8,12,16,20,24,32,40,48,64 px; `radius.{sm,md,lg,xl,full}`;
  `shadow.{sm,md,lg}`
- Output names: `role.bg → --dm-bg` (roles drop the `role.` prefix), `color.neutral.500 →
  --dm-color-neutral-500`, `space.4 → --dm-space-4`, `radius.md → --dm-radius-md`, `shadow.md →
  --dm-shadow-md`, `type.body → --dm-type-body-{size,line-height,weight,letter-spacing}`,
  `font.family.sans → --dm-font-sans`. Python: same names in UPPER_SNAKE (`BG`, `COLOR_NEUTRAL_500`,
  `SPACE_4 = 16`) plus a flat `TOKENS` dict.
- Figma names: collections `Designmate Color` (variables `neutral/500`, `primary/600`, `role/bg`, …)
  and `Designmate Size` (`space/4`, `radius/md`); text styles `Designmate/<type>`; effect styles
  `Designmate/shadow-<size>`; each variable's WEB code syntax = `var(--dm-…)`.

## Figwright 0.8.1 pinned facts (for Task 1)

- npm `@figwright/mcp@0.8.1`, bin `dist/index.mjs`, 29 packages in the lock, no install scripts,
  oxc-parser bindings for win32-x64 and darwin-arm64/x64 present.
- Tag `v0.8.1` → commit `276adde5f4ed1452e6650b23ce2d40ef556dfb2a`; raw base
  `https://raw.githubusercontent.com/awdr74100/figwright/276adde5f4ed1452e6650b23ce2d40ef556dfb2a/`
- Plugin `https://github.com/awdr74100/figwright/releases/download/v0.8.1/figwright-plugin-v0.8.1.zip`,
  204583 bytes, sha256 `6934ba90a387bda2983c1cb2e44aa13c2bce37a23c054e8c7895a36754d36c26`; zip root
  holds `manifest.json`, `dist/index.html`, `dist/code.js`.
- Files (bytes, sha256):
  `LICENSE` 1069 `596f04ba93da8a848340599a9fafbbda8859d45a4087fd19c220bf16640c4d8f` ·
  `skills/figma-build/SKILL.md` 11032 `303f697aa6d42eee545ad043c7533fa800202f4eb0ae1bac34dabf60567a1db8` ·
  `…/references/assemble-screens.md` 6514 `76dff3086ff807c2c79140c26cd65d37f6fed6dd7b5882efc1a677cc39fb6261` ·
  `…/references/author-design-system.md` 11855 `4b90469ae627394f4b5b9793697f337b2450a2839ddd4ef7f5360cab2f416816` ·
  `…/references/motion.md` 8916 `d4c25c6a7473f2195c252da8f22d386db7e2d890c4fd836f156a6eef89636d22` ·
  `…/references/write-rules.md` 32923 `897caf1c8d4e82b570b5430167538f624d1e6c627ae95c2ebe3a5439f2f4cde2` ·
  `skills/figma-codegen/SKILL.md` 17596 `6e31662c85bf72032a2c65cf1863bb6d04ebf7bb1cb717f64ab420c8881f4a23` ·
  `…/references/assets-and-icons.md` 5375 `5588d6e68f5ad2eda600f63e3f65a9750c3bacae780c92ab4a0beb273501aad2` ·
  `…/references/grounding.md` 50533 `067819fd621f23c73908f5610e2099e95846bfca48d8f3e2d83f20e27917a927` ·
  `…/references/motion.md` 9427 `cdf5ae7473ead1b5358b1206cddc5d602961b3379997756127c8eba4c305ae56` ·
  `…/references/responsive.md` 5187 `5f82532bedadc21cbd9afc1d363ec5b25ab0f42a17b06da3727551f4606576c0` ·
  `…/references/stylesheets.md` 6168 `ed7f710875918c03c8cdc56b4a1e1d85cda051c43e5fed12ab86905428731e31` ·
  `…/references/verify.md` 2326 `8ef7cdc3f0fa3840299a31f0458e77c445354b37c70de158032e222ec06e22e1`
- Figwright LICENSE line: `Copyright (c) 2026-present Roya`.

## Execution layout

Wave 0: Task 1 (orchestrator). Wave 1: Tasks 2–6 in parallel, one agent each, each owning only its
listed files. Wave 2: two reviewers (code: Tasks 2–3; content: Tasks 4–6), fixes by the owner.
Wave 3: orchestrator runs every test, a real install on the maintainer's PC, and a Figma test.

---

### Task 1: Foundation (orchestrator)

**Files:** Create `.gitattributes`, `.gitignore`, `package.json`, `LICENSE`, `NOTICE.md`,
`designmate.lock.json`, `mcp/package.json`, `mcp/package-lock.json`,
`tests/fixtures/figwright-tools-0.8.1.txt`, `tests/foundation.test.mjs`

**Interfaces:** Produces the lock schema `{ schema: 1, figwright: { version, commit, plugin: { url,
bytes, sha256 }, files: { baseUrl, entries: [{ path, bytes, sha256 }] } } }`, root `npm test` =
`node --test`, and the tool-name fixture (one name per line, sorted).

- [ ] **Step 1: Write `tests/foundation.test.mjs`** — tests `lock pins figwright 0.8.1` (version
  `'0.8.1'`, commit matches `/^[0-9a-f]{40}$/`, plugin sha256 matches `/^[0-9a-f]{64}$/`, 13 entries,
  every path is `LICENSE` or starts with `skills/figma-build/` or `skills/figma-codegen/`);
  `mcp package pins exactly 0.8.1` (`dependencies['@figwright/mcp'] === '0.8.1'`, lock root dep
  version `'0.8.1'`, no package with `hasInstallScript`); `shell scripts stay LF`
  (`.gitattributes` contains `*.sh text eol=lf`); `tool fixture is sane` (≥ 100 names, includes
  `ping`, `create_frame`, `create_variable`).
- [ ] **Step 2:** Run `node --test` → FAIL (files missing).
- [ ] **Step 3:** Create the files from the pinned facts. `.gitignore`: `node_modules/`, `out/`,
  `.designmate-test-*`. LICENSE: MIT, `Copyright (c) 2026 Lazizjan Asatov`. NOTICE.md credits
  Figwright (MIT, © 2026-present Roya) and says Designmate installs it, never bundles it.
  `mcp/package-lock.json` from `npm install --package-lock-only --ignore-scripts` in `mcp/`.
  Fixture: `npm ci --ignore-scripts` into a temp copy of `mcp/`, start `dist/index.mjs`, send
  `initialize` + `tools/list` over stdio, write the sorted names.
- [ ] **Step 4:** Run `node --test` → PASS.
- [ ] **Step 5:** Commit `chore: foundation — lock, Figwright runtime pin, licence`.

### Task 2: Setup core (agent A)

**Files:** Create `scripts/setup.mjs`, `scripts/setup/env.mjs`, `scripts/setup/artifacts.mjs`,
`scripts/setup/claude.mjs`, `scripts/setup/steps.mjs`, `scripts/setup/commands.mjs`,
`scripts/update-lock.mjs`, `tests/setup/helpers.mjs`, `tests/setup/install.test.mjs`,
`tests/setup/check-uninstall.test.mjs`, `tests/setup/update-lock.test.mjs`

**Interfaces:**
- Consumes: lock schema and `mcp/` from Task 1; repo `skills/` (Task 5) and `themes/` (Task 4) as
  plain folders to copy.
- Produces: the Setup CLI exactly as in Shared Interfaces, plus
  `resolveEnv(env, homedir) → { home, skillsDir, claude, claudeJson, npm, lockPath, offlineDir, figmaApp, repoRoot }`,
  `nodeVersionOk(version: string) → boolean`, `sha256File(path) → Promise<string>`,
  `fetchVerified({ url, bytes, sha256, offlinePath }, dest) → Promise<void>` (temp file, verify, then rename),
  `readMcpEntry(claudeJsonPath) → { command, args } | null`,
  `buildLock({ version, commit, listFiles, fetchBytes }) → Promise<Lock>`.

- [ ] **Step 1: Write `tests/setup/helpers.mjs`** — `makeSandbox()` creates a temp dir containing:
  fake artifacts (a real small zip made with the system `tar -a -cf` holding `manifest.json` +
  `dist/code.js`; 13 small fake files), a matching test lock, a fake `claude` (a Node script exposed
  via a `.cmd` on Windows / executable on POSIX) that appends its argv as JSON lines to `claude.log`
  and updates a fake `.claude.json` on `mcp add` / `mcp remove`, and a fake `npm` that on `ci`
  creates `node_modules/@figwright/mcp/{package.json (version 0.8.1), dist/index.mjs}`. Returns
  `{ env, root, run(args) }` where `run` spawns `node scripts/setup.mjs` with `env` and returns
  `{ code, stdout }`.
- [ ] **Step 2: Write `tests/setup/install.test.mjs`** with these tests:
  - `fresh install` — `code === 0`; `<home>/figwright-plugin/0.8.1/manifest.json` exists; each of the
    4 skill dirs exists; `figma-build/LICENSE` and `figma-codegen/LICENSE` exist;
    `designmate-system/themes/violet.tokens.json` exists; last `claude.log` line deep-equals
    `['mcp','add','--scope','user','figwright','--',process.execPath,<entry>]`;
    `install.json.skills` has the 4 names; stdout includes the manifest path.
  - `install twice is idempotent` — second run `code === 0`, stdout matches `/\[skip\].*figwright/`,
    `claude.log` has exactly one `add`.
  - `corrupted zip fails cleanly` — flip a byte in the fake zip; `code === 1`; stdout matches
    `/SHA-256 mismatch/`; `<home>/figwright-plugin/0.8.1` does not exist.
  - `foreign figwright entry refused` — pre-seed `.claude.json` with `figwright: { command: 'npx',
    args: ['-y','@figwright/mcp@latest'] }`; `code === 1`; stdout matches `/different 'figwright'/`;
    no `add`/`remove` in `claude.log`.
  - `--force replaces it` — same seed with `--force`; log shows `remove` then `add`.
  - `paths with spaces survive` — `DESIGNMATE_HOME` under a folder named `Some One`; the `add`
    argv contains the entry path with the space as one element.
  - `existing different skill is backed up` — pre-create `<skills>/figma-build/SKILL.md` with other
    text; after install a sibling `figma-build.backup-*` holds it and stdout has `[warn]`.
  - `missing claude CLI is explained` — `DESIGNMATE_CLAUDE` points to a missing file; `code === 1`;
    stdout mentions `Claude Code`.
- [ ] **Step 3: Write `tests/setup/check-uninstall.test.mjs`**:
  - `check after install` → `code === 0`, no `[missing]`/`[wrong]` lines.
  - `check finds a deleted skill file` → delete `figma-build/SKILL.md`; `code === 2`; a `[missing]`
    line names it.
  - `check warns but passes without Figma` → `DESIGNMATE_FIGMA_APP` missing; `[warn]`, `code === 0`.
  - `uninstall removes only ours` — pre-create `<skills>/my-skill/`; after install + uninstall:
    `my-skill` exists, the 4 skills and `<home>` are gone, log shows `remove`; `code === 0`.
  - `uninstall leaves a foreign entry` — swap `.claude.json` entry to an `npx` one before uninstall;
    no `remove` in log; stdout has `[skip]`; `code === 0`.
  - `uninstall twice is safe` → second run `code === 0`.
- [ ] **Step 4: Write `tests/setup/update-lock.test.mjs`** — `buildLock` with injected
  `listFiles`/`fetchBytes` returning known bytes produces entries whose `sha256`/`bytes` equal
  `createHash('sha256')` of those bytes, sorted by path, LICENSE included.
- [ ] **Step 5:** Run `node --test "tests/setup/*.test.mjs"` → FAIL.
- [ ] **Step 6: Implement.** Decisions the tests leave open:
  - `nodeVersionOk`: major 20 needs ≥ 20.19.0; major 21 false; major 22 needs ≥ 22.12.0; ≥ 23 true.
  - Spawning `npm`/`claude` on Windows: if the resolved command is not an `.exe`, use
    `shell: true` and wrap every argument in double quotes; refuse (error) any argument containing
    `"` or `%`.
  - Zip extraction: `tar -xf <zip> -C <tmpdir>` (Windows: `%SystemRoot%\System32\tar.exe`, never
    the GNU tar from Git Bash — the test helper uses the same rule), then rename the tmp dir into
    place; on any failure remove the tmp dir.
  - Network or npm failure: `[error]` naming the URL or step, plus one line: "If your company network
    blocks it, ask IT to allow github.com, raw.githubusercontent.com and registry.npmjs.org."
  - `npm ci --omit=dev --ignore-scripts --no-audit --no-fund` in `<HOME>/mcp/<ver>`; afterwards the
    installed `@figwright/mcp/package.json` version must equal the lock version.
  - Existing skill dir: identical files → `[skip]`; differs and not recorded in `install.json` →
    rename to `<name>.backup-<yyyymmddHHMMSS>` and `[warn]`.
  - Install ends by printing: Figma desktop → Plugins → Development → Import plugin from manifest…
    → `<manifest path>`; then "start a new Claude Code session" and a first prompt.
  - `scripts/update-lock.mjs <version>`: resolves the tag commit, lists files under
    `skills/figma-build`, `skills/figma-codegen` and `LICENSE` via the GitHub API, downloads them and
    the release zip, writes `designmate.lock.json`, sets `mcp/package.json` to the version and runs
    `npm install --package-lock-only --ignore-scripts` in `mcp/`.
- [ ] **Step 7:** Run `node --test "tests/setup/*.test.mjs"` → PASS (all tests above).

### Task 3: Wrappers (agent B)

**Files:** Create `setup.ps1`, `setup.sh`, `tests/wrappers/fake-node.mjs`,
`tests/wrappers/setup-ps1.test.ps1`, `tests/wrappers/setup-sh.test.sh`

**Interfaces:** Consumes the Setup CLI and the Node range. Produces the wrapper flags in Shared
Interfaces; `DESIGNMATE_NODE` override.

- [ ] **Step 1: Write the tests.** A fake node (`fake-node.mjs` behind a `.cmd`/shell shim) prints
  `$FAKE_NODE_VERSION` for `--version` and otherwise appends its argv to `$FAKE_NODE_LOG`. Cases,
  for both wrappers (stdin redirected, so no prompts):
  - versions `v18.20.4`, `v20.18.1`, `v21.7.3` → exit 1, output contains `20.19` and `22.12`, log empty.
  - versions `v20.19.0`, `v22.12.0`, `v24.15.0` → log line equals `<repo>/scripts/setup.mjs install`.
  - `-Check` / `--check` → `… check`; `-Uninstall -Force -Yes` / `--uninstall --force --yes` →
    `… uninstall --force` (`-Yes` only answers the wrapper's own Node-install offer).
  - node missing (`DESIGNMATE_NODE` = nonexistent path) → exit 1, output contains `nodejs.org`.
  - exit code of the core is passed through (fake node exits 2 → wrapper exits 2).
  - `setup.sh` only: `bash -n setup.sh` passes and the file contains no `\r`.
- [ ] **Step 2:** Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File
  tests/wrappers/setup-ps1.test.ps1` and `bash tests/wrappers/setup-sh.test.sh` → FAIL.
- [ ] **Step 3: Implement.** When Node is missing or too old and stdin is a terminal, offer
  (`[y/N]`, default no; `-Yes` = yes) `winget install --id OpenJS.NodeJS.LTS -e --source winget`
  (Windows) or `brew install node` (macOS, only if `brew` exists), then ask the user to open a new
  terminal and re-run; otherwise print `https://nodejs.org/en/download`. `setup.sh` on a non-macOS
  system prints `[warn]` and continues. Both print one line saying what they are about to run.
- [ ] **Step 4:** Run both test commands → PASS.

### Task 4: Themes and build-theme (agent C)

**Files:** Create `themes/neutral.tokens.json`, `themes/violet.tokens.json`, `themes/README.md`,
`scripts/build-theme.mjs`, `scripts/theme/load.mjs`, `scripts/theme/contrast.mjs`,
`scripts/theme/emit.mjs`, `tests/theme/contrast.test.mjs`, `tests/theme/themes.test.mjs`,
`tests/theme/build-theme.test.mjs`

**Interfaces:** Produces the token paths and output names in Shared Interfaces;
`loadTheme(path) → { name, tokens: Map<path, { type, value }> }` (aliases resolved, throws on an
unknown alias naming it); `contrastRatio(hexA, hexB) → number`; `toCss(theme)`, `toTailwind(theme)`,
`toPython(theme)` → string; CLI `node scripts/build-theme.mjs <theme.json> --out <dir>` writes
`tokens.css`, `tailwind-theme.css`, `tokens.py`.

- [ ] **Step 1: Write the tests.**
  - `contrast.test.mjs`: `contrastRatio('#000000','#ffffff')` ≈ 21 (±0.01);
    `contrastRatio('#777777','#ffffff')` ≈ 4.48 (±0.01).
  - `themes.test.mjs`, for both themes: every required token path exists; pairs pass —
    `text`/`bg` ≥ 4.5, `text`/`surface` ≥ 4.5, `text-secondary`/`surface` ≥ 4.5,
    `text-tertiary`/`surface` ≥ 3.0, `on-primary`/`primary` ≥ 4.5, `primary`/`surface` ≥ 4.5,
    `border-strong`/`surface` ≥ 3.0, and each of success/warning/danger/info/idle on its `-soft`
    ≥ 4.5; `font.family.sans[0] === 'Inter'`; violet `role.primary` (lowercased) is `#5b4193` or
    `#5f489e`.
  - `build-theme.test.mjs`: `toCss(violet)` contains `--dm-bg: #` and `--dm-space-4: 16px`;
    `toTailwind` contains `@theme {` and `--color-primary: var(--dm-primary);`; `toPython` contains
    `PRIMARY = "#` and `SPACE_4 = 16`; if a `python` executable exists, executing `tokens.py`
    yields a `TOKENS` dict with key `PRIMARY`; the CLI writes the three files; a theme with alias
    `{color.nope.500}` exits 1 and names `color.nope.500`.
- [ ] **Step 2:** Run `node --test "tests/theme/*.test.mjs"` → FAIL.
- [ ] **Step 3: Implement.** Neutral: polished slate-like neutrals with a blue-violet primary.
  Violet: the merged team purple; secondary/chart accents may come from green-600 `#16A34A`,
  amber, teal-700 `#0F766E`, indigo-700 `#4338CA`; warning text must be a dark amber to pass on its
  soft background. `themes/README.md`: how to make a theme, the output names, and a mapping table
  for two common naming styles (Python constants `BG/SURFACE/OK/OK_SOFT/BUSY`, shadcn
  `--color-background/card/primary/destructive`).
- [ ] **Step 4:** Run `node --test "tests/theme/*.test.mjs"` → PASS.

### Task 5: Skills (agent D)

**Files:** Create `skills/designmate-system/SKILL.md`,
`skills/designmate-system/references/variables.md`, `skills/designmate-system/references/components.md`,
`skills/designmate-screens/SKILL.md`, `skills/designmate-screens/references/patterns.md`,
`skills/designmate-screens/references/checklist.md`, `tests/skills/skills.test.mjs`

**Interfaces:** Consumes token paths and Figma names (Shared Interfaces), the tool fixture (Task 1)
and Figwright's own skills (read at `…/scratchpad/cands/figwright/skills/` for conventions).
Theme files are found at `themes/<name>.tokens.json` next to the installed `designmate-system`
SKILL.md, or at a path the user gives.

- [ ] **Step 1: Write `tests/skills/skills.test.mjs`**: for each skill, frontmatter `name` equals
  the folder name and `description` is 1–1024 chars mentioning `Figma`; a `## Figwright tools used`
  section lists ≥ 3 tools; every backticked identifier matching `/^[a-z]+(_[a-z0-9]+)+$/` in any
  of the skill's files is in `tests/fixtures/figwright-tools-0.8.1.txt`; every relative link
  resolves.
- [ ] **Step 2:** Run `node --test "tests/skills/*.test.mjs"` → FAIL.
- [ ] **Step 3: Write the skills** (content from the spec's two skill sections):
  `designmate-system` — confirm connection (`ping`), choose theme, create/update the two collections,
  text styles, effect styles and WEB code syntax, build the component set with variants on the
  "Design System" page, a Specimen section, idempotent by name, report changes; components.md gives
  anatomy, variants, sizes and tokens per component. `designmate-screens` — the layout, colour, data
  and accessibility rules, the team patterns, and the ≤ 3-pass screenshot review loop;
  checklist.md is the review checklist.
- [ ] **Step 4:** Run `node --test "tests/skills/*.test.mjs"` → PASS.

### Task 6: Docs (agent E)

**Files:** Create `README.md`, `docs/GUIDE.md`, `docs/PROMPTS.md`, `docs/MAINTAINING.md`,
`tests/docs/docs.test.mjs`

**Interfaces:** Consumes every Shared Interface name verbatim (commands, flags, paths, themes,
skills).

- [ ] **Step 1: Write `tests/docs/docs.test.mjs`**: every relative link in `README.md` and `docs/*.md`
  resolves; README contains `setup.ps1`, `setup.sh`, `Import plugin from manifest`, `Figwright`,
  `MIT`; no doc contains `npx -y @figwright/mcp@latest` as a recommendation.
- [ ] **Step 2:** Run `node --test "tests/docs/*.test.mjs"` → FAIL.
- [ ] **Step 3: Write the docs.** README: what and why, quickstart (Windows
  `powershell -ExecutionPolicy Bypass -File .\setup.ps1`, macOS `bash setup.sh`), what gets
  installed where, Figma import, new Claude Code session, first prompts, check/uninstall, themes and
  `build-theme`, privacy (all local), credits, licence. GUIDE: teammate walkthrough plus
  troubleshooting (plugin not connected, `figwright` already exists → `-Force`, Node too old, IT
  blocks scripts). PROMPTS: 8–12 prompts. MAINTAINING: upgrade with `node scripts/update-lock.mjs
  <version>`, the test checklist, never commit Figwright files.
- [ ] **Step 4:** Run `node --test "tests/docs/*.test.mjs"` → PASS (links to files from other tasks are checked
  again in Wave 3).

### Wave 3: Integration (orchestrator)

- [ ] `npm test` → all pass; both wrapper test commands → pass.
- [ ] Real install on the maintainer's PC: `powershell -ExecutionPolicy Bypass -File .\setup.ps1`,
  then `-Check` → all `[ok]`.
- [ ] Figma: import the plugin, new Claude Code session, `ping`, build the design system with
  `violet`, build the sample dashboard, re-run the design system (no duplicates), screenshots reviewed.
- [ ] `-Uninstall`, reinstall: both clean.
- [ ] Mac: before announcing to the team, a Mac teammate runs `bash setup.sh` and `bash setup.sh --check`.
- [ ] Commit per task; ask before pushing.
