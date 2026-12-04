# Designmate

Designmate lets you design in Figma with Claude Code. It is a small kit that sets everything up with one command, then adds ready-made themes, a design system and design rules, so the screens Claude draws look good.

It is built on [Figwright](https://github.com/awdr74100/figwright), an open-source MCP server and Figma plugin by Roya that lets Claude Code read and write Figma. Figwright does the hard part. Designmate does not copy or change it. See [NOTICE.md](NOTICE.md).

## What you get

- One setup command for Windows and one for macOS. Safe to run again.
- A locked copy of Figwright 0.8.1, so an upstream update cannot reach you by surprise. A project can still have its own `figwright` server (for example in its `.mcp.json`), which runs there instead of Designmate's; setup and check warn you about each one they find.
- Two themes: `neutral` (the default) and `violet`.
- A skill that builds a design system (variables, text styles, effect styles, core components) inside your Figma file.
- A skill with design rules for screens: dashboards, data tables with amounts and statuses, forms and report pages. Claude checks its own screenshots and fixes what it finds.
- A script that turns a theme into CSS variables, a Tailwind v4 theme and a Python module, so code can use the same colours as Figma.

It works on the free Figma plan.

## What you need

- Node 20.19 or later in the 20 line, or Node 22.12 or later. Node 21 and Node 22.0 to 22.11 are not supported.
- Claude Code (the `claude` command).
- Figma desktop (the app, not the browser).

## Quickstart

Download or clone this repository, open a terminal in its folder, and run one command.

Windows:

```
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

macOS:

```
bash setup.sh
```

If Node is missing or too old, setup explains what to install and stops. It never installs anything without asking.

When setup ends it prints the path of a plugin file called `manifest.json`. You need it for the next step.

### Import the plugin into Figma

You do this once per computer. The plugin stays in the same folder when you update Designmate, so the import keeps working.

1. Open Figma desktop and open any design file.
2. Go to Plugins, then Development, then **Import plugin from manifest...**
3. Choose the `manifest.json` path that setup printed. The easiest way is to paste the path: on a Mac, press Cmd+Shift+G in the file dialog, paste the path and press Enter (Finder hides folders whose names start with a dot, such as `.designmate`); on Windows, paste it into the File name box and press Enter.

### Start working

1. Start a **new** Claude Code session. Claude Code only loads MCP servers when a session starts, so an already open session will not see Figwright.
2. In Figma, open a design file and run the Figwright plugin from Plugins, then Development. Keep it open while Claude works.
3. Try a first prompt:

```
Ping Figma to check the connection, then tell me the name of the open file.
```

Claude Code asks for your permission before Claude uses a Figwright tool, and asks again each time until you choose the "don't ask again" option for that tool. To allow every Figwright tool at once, type `/permissions` in Claude Code and add the allow rule `mcp__figwright`; saved in your user settings, it applies to every project. Setup does not allow them for you: that choice is yours.

More ideas are in [docs/PROMPTS.md](docs/PROMPTS.md). A step-by-step walkthrough with troubleshooting is in [docs/GUIDE.md](docs/GUIDE.md).

## What gets installed, and where

Everything lives in your home folder. Nothing is installed system-wide.

| What | Where |
|---|---|
| Figwright's MCP server (locked version) | `~/.designmate/mcp/0.8.1/` |
| Figwright's Figma plugin (one folder that stays the same across updates) | `~/.designmate/figwright-plugin/manifest.json` |
| A record of what setup did | `~/.designmate/install.json` |
| Four Claude skills: `figma-build`, `figma-codegen`, `designmate-system`, `designmate-screens` | `~/.claude/skills/` |
| One MCP server named `figwright`, user scope | your Claude Code settings |

The `figwright` entry runs Figwright with the Node you used for setup. It does not use `npx`. That is on purpose: `npx` fetches the newest versions each time, and Designmate wants every machine to run exactly the version that was tested. Setup installs from a lock file, so Figwright's dependencies are locked too.

If one of the four skills is already installed in a different version (for example your own `figma-build`), setup moves that copy to `~/.claude/designmate-skill-backups/<name>-<yyyymmddHHMMSS>/`, prints a warning and installs Designmate's copy. The backup is outside the skills folder so Claude Code does not load it twice. Uninstall leaves backups where they are and prints where they are.

Setup never edits any other Claude Code setting or MCP server. If your user-wide `figwright` entry already exists and is different, setup stops and tells you. Re-run with `-Force` (Windows) or `--force` (macOS) to replace it. A `figwright` entry for one project (in that project's `.mcp.json`, or added there with `claude mcp add`) runs instead of Designmate's in that project. Setup and check warn about each one they find, and leave it alone. The [guide](docs/GUIDE.md#troubleshooting) says how to remove one.

## Check and uninstall

Check changes nothing. It reports each piece as ok, missing or wrong.

| | Windows | macOS |
|---|---|---|
| Check | `powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Check` | `bash setup.sh --check` |
| Uninstall | `powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Uninstall` | `bash setup.sh --uninstall` |

Close every Claude Code session before you uninstall, because a running session keeps the files of Figwright's MCP server in use.

Uninstall removes only what setup installed. Anything it did not install, such as a `figwright` entry you added yourself, is left alone.

Other flags: `-Force` / `--force` replaces a different `figwright` entry, and `-Yes` / `--yes` answers yes to the offer to install Node.

If your company blocks PowerShell scripts, run the core directly. It does the same work:

```
node scripts/setup.mjs install
node scripts/setup.mjs check
node scripts/setup.mjs uninstall
```

Add `--force` to replace a different `figwright` entry.

## Update Designmate

When there is a new version, get the new Designmate folder and run setup again. Then, in Figma, close the Figwright plugin and open it again, and start a new Claude Code session. You do not import the plugin again. Setup reminds you of both steps when it updates Figwright. Details are in the [guide](docs/GUIDE.md#update-designmate).

## Themes

Two themes ship in `themes/`:

- `neutral`: the default. Slate greys with an indigo primary.
- `violet`: a purple theme. Colours and font only.

Both use the Inter font, which comes with Figma on Windows and Mac.

To use a theme in Figma, ask Claude to build the design system from it (see [docs/PROMPTS.md](docs/PROMPTS.md)). To use the same theme in code:

```
node scripts/build-theme.mjs themes/violet.tokens.json --out out/violet
```

This writes three files into `out/violet`: `tokens.css` (CSS variables), `tailwind-theme.css` (a Tailwind v4 theme block) and `tokens.py` (Python constants). The names match the Figma variables. How a theme file is built, and how its names map to other naming styles, is in [themes/README.md](themes/README.md).

## Privacy

There is no telemetry, no account and no server of ours.

- Setup downloads only from Figwright's GitHub release, from Figwright's repository at one fixed commit, and from the npm registry. The plugin zip and Figwright's files are checked against the SHA-256 hashes in [designmate.lock.json](designmate.lock.json), and npm checks every package against the hashes in [mcp/package-lock.json](mcp/package-lock.json). If anything differs, setup stops.
- The Figma plugin talks to Figwright's relay on your own computer (`127.0.0.1:3055`). Figwright's plugin manifest also lets it reach any web address, which its tools use to load images from a URL.
- Claude itself still receives what you and Claude work on, as with any Claude Code session.

If a company network blocks the downloads, ask IT to allow `github.com`, `*.githubusercontent.com` and `registry.npmjs.org`. Proxies, and networks that inspect HTTPS, are covered in the [guide](docs/GUIDE.md#troubleshooting).

## For maintainers

How to move to a new Figwright version, and every test command, is in [docs/MAINTAINING.md](docs/MAINTAINING.md). `npm test` runs the Node tests; the two wrapper tests are separate commands listed there.

## Credits

Designmate would not exist without [Figwright](https://github.com/awdr74100/figwright) (MIT, copyright 2026-present Roya). Designmate installs Figwright; it does not bundle it. Details are in [NOTICE.md](NOTICE.md).

## Licence

MIT. See [LICENSE](LICENSE).
