# Designmate — design

Date: 2026-12-03 · Status: approved by Laziz on 2026-12-03

## Intent and the why

Laziz's team builds internal tools: a Python **PySide6 desktop app**, a **Tauri 2 + React 19 +
Tailwind 4** app, branded **PDF reports** (matplotlib), plus bots and scrapers.
They want those projects to look better and more consistent, and they want Figma in the loop so
screens can be designed and reviewed before (and alongside) code. It must be **free**, publishable
on Laziz's GitHub as **his own open-source project**, and then shared with the team (Windows and
some Macs, all using Claude Code).

Designmate is a small, opinionated kit on top of **Figwright** (MIT, awdr74100/figwright), the
open-source MCP server + Figma plugin that lets Claude Code read and write Figma on the free Figma
plan. Designmate does not fork or copy Figwright's code: it installs a locked, tested release of it
and adds what Figwright does not have — one-command setup, ready themes and a design system, design
rules that make Claude's screens look good, and one theme file that drives both Figma and code.

The name: Designmate — a design buddy for the team. Claude designs with you in Figma.

## Goals

1. **One-command setup on Windows (`setup.ps1`) and macOS (`setup.sh`)** that leaves a teammate with
   Figwright connected to Claude Code, the Figma plugin ready to import and all skills installed.
   Re-runnable, with a check mode and an uninstall mode.
2. **A design system you can drop into any Figma file** from a theme: variables, text styles,
   effect styles and a set of core components bound to them. Works on the free Figma plan.
3. **Design rules Claude follows when building screens**, tuned for the team's work (dashboards,
   data tables with amounts and statuses, forms, report pages), with a screenshot self-review loop.
4. **One theme drives Figma and code**: a script turns a theme into CSS variables, a Tailwind v4
   `@theme` block and a Python module, covering the team's web, desktop and report code.
5. **Two themes ship**: `neutral` (default, for anyone) and `violet` (the team's purple, merging the
   two purples the apps use today into one).
6. **Docs good enough for strangers**: README, team guide, example prompts, maintainer notes, clear
   credit to Figwright.

## Non-goals (v1)

- Forking, vendoring or modifying Figwright's code.
- A hosted service, accounts, telemetry or any server.
- Publishing a plugin to the Figma Community.
- The Claude chat app (non-Code); Linux.
- Changing the existing apps to use the generated theme files. That is follow-up work, one app at a
  time; v1 makes it easy by mapping theme names to what each app already uses.
- Figma's official MCP server, Code Connect, or paid-plan-only features (team libraries, branching).

## Anti-goals (would make this a failure even if it works)

- Anything that sends designs, file contents or prompts off the user's machine (other than Claude
  itself).
- Unlocked auto-updates: a bad upstream release, or a bad release of one of its dependencies, must
  not reach the whole team at once.
- Presenting Figwright's work as ours, or dropping its licence/credit.
- Company-specific branding in the public repo: the violet theme is colours and font only — no
  logo, company, person or processor names.
- A setup that silently changes other Claude Code settings or MCP servers.

## Constraints

- **Reference machine** (the maintainer's): Windows 11, Node 24, Figma desktop, the `claude` CLI, no
  other MCP servers configured.
- **Teammates**: Windows and some Macs, all on Claude Code. Their machines may lack Node or the
  `claude` CLI, or be IT-managed (script policy, proxy, no admin). Unknown in detail.
- **Existing app styling**: each app defines its own colours today, and they have drifted apart —
  two slightly different purples (`#5b4193`, `#5F489E`) and three naming styles: Python constants
  (`BG`, `SURFACE`, `TEXT_SECONDARY`, status colours with `_SOFT` variants) in the desktop app,
  shadcn-style Tailwind tokens (`--color-background`, `--color-card`, `--color-primary`, …) in the
  web app, and a matplotlib palette (Segoe UI) in the reports.
- **Figwright**: latest release `v0.8.1` (2026-11-24); npm `@figwright/mcp@0.8.1` published with SLSA
  provenance; Node `^20.19.0 || >=22.12.0`. Its runtime dependencies use caret ranges (MCP SDK, `ws`,
  `zod`, native `oxc-parser`) and are resolved fresh under `npx`, so pinning only the top package is
  not enough. Plugin ships as release asset `figwright-plugin-v0.8.1.zip`, imported via Figma
  desktop → Plugins → Development → Import plugin from manifest. Relay listens on `127.0.0.1:3055`
  with Host/Origin/User-Agent checks. 147 tools, including variable, style, component, instance and
  screenshot tools. Ships two skills: `figma-build`, `figma-codegen`.
- **Free Figma plan**: no team-library publishing, so the design system is rebuilt inside each file
  from the same theme. Variable-mode and file-count limits must be checked during the build.
- **Fonts**: Segoe UI does not exist on Macs, and a Figma file shared across Windows and Mac needs a
  font every teammate has. Inter ships with Figma on both.
- **MIT obligations**: keep Figwright's copyright and licence wherever its files are copied (its
  skills are copied to the user's machine at install time, never committed to our repo).

## Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| **A. Figwright (locked) + our own kit** | A few hours. Best tool underneath, maintained upstream; our repo holds only our own work, so it is publishable as our project. Depends on a young (6-month, mostly single-maintainer) upstream: mitigated by locking versions and MIT fork-ability. | **Chosen by Laziz** |
| B. Fork Flaude and fix it | 1–2 days plus permanent maintenance. Archived relay, security fixes needed, fewer features than Figwright. Publishable only as a renamed fork. | Rejected |
| C. Figwright as-is, no kit | ~30 min. Nothing of our own to publish; no design system or rules, so output is generic. | Rejected |
| D. Figma's official MCP server | Best maintained, but drawing needs a paid Full seat. | Rejected (not free) |

## The design

### Repo layout

```
designmate/
  README.md                 what it is, quickstart (Windows + Mac), credits, licence
  LICENSE                   MIT, (c) 2026 Lazizjan Asatov
  NOTICE.md                 credits Figwright (MIT); we install it, we don't bundle it
  setup.ps1                 Windows: install | -Check | -Uninstall [-Force]
  setup.sh                  macOS:   install | --check | --uninstall [--force]
  designmate.lock.json      Figwright version + SHA-256 of the plugin zip and the skills tarball
  mcp/
    package.json            depends on exactly @figwright/mcp 0.8.1
    package-lock.json       locks Figwright's whole dependency tree
  themes/
    neutral.tokens.json     default theme (W3C DTCG format)
    violet.tokens.json      the team's purple theme: colours and font only
    README.md               how to make a theme; mapping to common naming styles
  skills/
    designmate-system/      SKILL.md (+ references/) — build/update the design system in a Figma file
    designmate-screens/     SKILL.md (+ references/) — screen design rules + self-review loop
  scripts/
    build-theme.mjs         theme → tokens.css, tailwind-theme.css, tokens.py (no dependencies)
  docs/
    GUIDE.md                team onboarding, Windows and Mac, step by step
    PROMPTS.md              example prompts that work well
    MAINTAINING.md          how to test and roll out a new Figwright version
```

### Setup (setup.ps1 and setup.sh do the same steps)

1. **Prerequisites**: Node `^20.19 || >=22.12`, the `claude` CLI, Figma desktop (warn only). If Node
   is missing or old, offer to install it (winget on Windows, Homebrew on Mac if present), otherwise
   print the download link and stop. If `claude` is missing, print the official install command and
   stop. If something is blocked (script policy, proxy, no admin), stop with a plain message saying
   what to ask IT for. Never install anything without asking.
2. **MCP server**: copy `mcp/` to `~/.designmate/mcp/<version>/` and run `npm ci` there (no dev
   dependencies), so every machine gets exactly the locked tree. Register at user scope with
   `claude mcp add --scope user figwright -- node <absolute path to Figwright's entry file>` — no
   `npx`, no `cmd /c` wrapper. Identical existing entry → skip; different `figwright` entry → refuse
   unless forced.
3. **Plugin**: download `figwright-plugin-v<version>.zip` from the Figwright release, verify its
   SHA-256 against `designmate.lock.json`, unzip to `~/.designmate/figwright-plugin/<version>/`.
   > **Amendment (final review):** the plugin goes to one stable folder, `~/.designmate/figwright-plugin/`,
   > replaced in place on upgrade. Figma remembers an imported plugin by its manifest path, so a stable
   > folder keeps the one import working across upgrades, and no old plugin stays behind to run against
   > a new server.
4. **Skills**: download Figwright's source tarball for tag `v<version>`, verify its SHA-256, copy
   `skills/figma-build` and `skills/figma-codegen` (each with Figwright's LICENSE) into
   `~/.claude/skills/`; copy Designmate's two skills there too.
5. **Finish**: print the Figma import steps with the exact manifest path, and a first prompt to try.

- **Check mode**: report each piece as OK / missing / wrong version; changes nothing.
- **Uninstall**: remove only what Designmate installed — the `figwright` MCP entry (only if it
  points into `~/.designmate`), the four skills, and `~/.designmate`.
- **New Figwright version** (maintainer only, in `MAINTAINING.md`): bump `mcp/package.json`,
  regenerate the lock, update both SHA-256s in `designmate.lock.json`, test end to end, commit;
  teammates re-run setup.
  > **Amendment (final review):** after setup, teammates also close and reopen the Figwright plugin and
  > start a new Claude Code session. They do not import the plugin again, because its folder is stable.

### Themes

W3C DTCG JSON. Each theme defines: colour scales (neutral, primary); semantic colours `success`,
`warning`, `danger`, `info`, `idle`, each with a `-soft` variant; roles `bg`, `surface`,
`surface-muted`, `border`, `border-strong`, `text`, `text-secondary`, `text-tertiary`, `primary`,
`primary-hover`, `primary-soft`, `on-primary`; typography (font family, type scale with size /
line height / weight, tabular numbers for amounts); spacing (4-pt scale); radius; shadows.

Role names are chosen so common naming styles map onto them cleanly (`themes/README.md` shows how):
e.g. Python constants `BG → bg`, `SURFACE → surface`, `OK/OK_SOFT → success/success-soft`,
`BUSY → info`; shadcn-style `--color-background → bg`, `--color-card → surface`,
`--color-primary → primary`, `--color-destructive → danger`.

- `neutral`: polished, brand-free default.
- `violet`: the team's purple, one shade chosen from the two in use today (`#5b4193`, `#5F489E`),
  with secondary and chart accents taken from the existing apps; all text pairs pass contrast.
- Font: **Inter** in Figma for both themes (ships with Figma on Windows and Mac). The code font
  stack is `Inter, "Segoe UI", system-ui, sans-serif`.

### Skill: designmate-system

Builds the design system **inside the connected Figma file** on a page named "Design System", from
a theme (`neutral`, `violet`, or a path). Because the free plan has no shared libraries, every
project file gets its own identical copy, rebuilt from the same theme.

- Variable collections: Color (roles bound to scales), Spacing, Radius; text styles from the type
  scale; effect styles from the shadows.
- Core components, every value bound to a variable/style: Button (primary / secondary / ghost /
  danger × sm / md), Input, Select, Checkbox, Badge / status pill (success / warning / danger / info
  / idle), Card, KPI tile, Data table (header cell, body cell with an amount variant, row), Tabs,
  Sidebar nav item, Top bar, Modal, Toast, Empty state.
- A "Specimen" section showing the theme and components.
- **Idempotent**: re-running updates existing variables/styles/components by name instead of
  duplicating, and reports what changed.
- Uses Figwright's `figma-build` conventions for tool usage; this skill adds *what* to build.

### Skill: designmate-screens

Rules Claude follows when designing a screen, plus a review loop:

- Always instance components from the file's Design System page; never hardcode a colour, size or
  spacing value that has a token.
- Layout: desktop frame 1440 wide, 12-column grid, 4-pt spacing, consistent page padding; one
  primary action per view.
- Colour: neutrals for structure, the primary sparingly, semantic colours only for status.
- The team's patterns: amount columns (tabular, right-aligned, currency), status pills,
  transaction tables, KPI tiles, filters above tables, empty / loading / error states.
- Accessibility: text contrast ≥ 4.5:1 (3:1 for large text), minimum click sizes.
- **Self-review loop**: screenshot the frame, check it against a written checklist (alignment,
  spacing rhythm, hierarchy, contrast, overflow, token use), fix, repeat — at most 3 passes — then
  report what was checked.

### build-theme.mjs

`node scripts/build-theme.mjs themes/violet.tokens.json --out out/violet` writes:

- `tokens.css` — CSS custom properties, named like the Figma variables;
- `tailwind-theme.css` — a Tailwind v4 `@theme` block using the same names (for Tailwind apps);
- `tokens.py` — Python constants and a dict (for PySide6/Qt styles and matplotlib reports).

No npm dependencies; covered by tests on Node's built-in test runner.

### Verification

1. **Windows, on Laziz's machine**: `setup.ps1`, then `setup.ps1 -Check` all OK. Laziz imports the
   plugin in Figma desktop and opens an empty file; Claude runs `ping`. A new Claude Code session
   in the desktop app sees the `figwright` server.
2. Claude builds the design system from `violet`; screenshot reviewed. Re-run it to confirm it
   updates rather than duplicates.
3. Claude builds one sample screen — a reconciliation-style dashboard with KPI tiles, filters and a
   transactions table, using made-up data; screenshot reviewed.
4. `setup.ps1 -Uninstall`, then reinstall: both clean.
5. `build-theme.mjs` tests pass for both themes, including contrast checks.
6. **Mac**: `setup.sh` passes a syntax check and a careful review here, but it can only really be
   tested on a Mac. A Mac teammate runs it before it is announced to the team.

### Publishing

Only after verification passes and Laziz explicitly says so: create a public GitHub repo
`LazizjanAsatov/designmate` and push. Nothing is pushed before that.

## Decisions (Laziz, 2026-12-03)

- Name: Designmate. Approach A.
- The violet theme is public, in the repo: colours and font only.
- Teammates use Claude Code. Some use Macs, so `setup.sh` is in v1.

## Calls made by the designer (for Laziz to check)

1. Figwright's **whole dependency tree is locked** and run with `node` from `~/.designmate`, not
   through `npx` — this is what makes "a bad update can't reach everyone at once" actually true.
2. **Inter** is the Figma font for both themes, because Segoe UI is missing on Macs.
3. LICENSE copyright line: "Lazizjan Asatov".
4. Setup **offers** to install a missing Node but never installs anything without asking; when
   something is blocked it says what to ask IT for.
5. Existing apps are not changed in v1; the mapping table makes switching them over easy later.
6. Theme names: `neutral` (default), `violet` (team).

## Left to the builder

- Exact theme values, including which purple; every text pair must pass contrast.
- Exact component property names and variant structure.
- Whether the free plan's variable-mode limit allows a dark mode; if not, ship light only.
- Free-plan file limits: if they bite, recommend one Figma file per project with pages
  (Design System / Screens).
- `npm ci` flags (prefer `--ignore-scripts` if Figwright still runs) and checking that
  `oxc-parser`'s native binding installs on Windows x64 and Mac (arm64 and x64) from one lock file.
- What to do when `figma-build` / `figma-codegen` already exist in `~/.claude/skills`
  (identical → skip, different → back up and replace with a warning).
- Exact wording of the checklists, guide and prompts.
