# Team guide

This guide takes you from nothing to a first design in Figma, one step at a time. You do not need to be a developer. You do need to type a few commands.

## Before you start

You need three things:

1. **Node**, version 20.19 or later in the 20 line, or 22.12 or later. Node 21 and Node 22.0 to 22.11 are not supported. To see what you have, open a terminal and type `node --version`. If it says "not found", get Node from https://nodejs.org (choose the LTS version).
2. **Claude Code**, the `claude` command. Type `claude --version` to check.
3. **Figma desktop**, the app. The browser version cannot run this plugin.

If you are not sure what a "terminal" is: on Windows, open the Start menu and type PowerShell. On a Mac, open the Terminal app.

## 1. Run setup

Open a terminal in the Designmate folder. On Windows you can open the folder in File Explorer, click the address bar, type `powershell` and press Enter.

Windows:

```
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

macOS:

```
bash setup.sh
```

Setup checks your computer, downloads what it needs, checks every download, and installs it in your home folder. It takes a few minutes. It is safe to run again.

At the end it prints a path to a file called `manifest.json`. Keep that window open or copy the path.

## 2. Import the plugin into Figma

You only do this once per computer.

1. Open Figma desktop and open any design file.
2. In the menu, go to Plugins, then Development, then **Import plugin from manifest...**
3. Choose the `manifest.json` file whose path setup printed.

## 3. Start a new Claude Code session

Close any Claude Code session that was open during setup and start a new one. Claude Code loads its tools when a session starts, so an old session will not see Figwright.

## 4. Run the plugin and say hello

1. In Figma, open a design file.
2. Go to Plugins, then Development, then run **Figwright**.
3. Keep the plugin window open. Claude can only reach Figma while it runs.
4. In Claude Code, type:

```
Ping Figma to check the connection, then tell me the name of the open file.
```

If Claude answers with the file name, you are connected.

## 5. Build the design system

The design system is a page in your Figma file with colours, text styles, shadows and ready-made parts such as buttons, inputs, status pills and tables. Each Figma file needs its own copy, because the free plan cannot share libraries between files.

```
Use the designmate-system skill to build the design system in this file with the violet theme.
```

Use `neutral` instead of `violet` for the plain default. Running it again updates what is there. It does not make duplicates.

## 6. Design a screen

```
Use the designmate-screens skill to design a dashboard for a payments team: four KPI tiles, filters, and a transactions table with amounts and statuses. Make up the data.
```

Claude draws the screen from the design system, takes a screenshot, checks it against a list, and fixes what it finds. It does this up to three times, then tells you what it checked.

More prompts are in [PROMPTS.md](PROMPTS.md).

## 7. Use the theme in code

If you also build the screen in code, turn the same theme into code files:

```
node scripts/build-theme.mjs themes/violet.tokens.json --out out/violet
```

This writes `tokens.css`, `tailwind-theme.css` and `tokens.py` into `out/violet`. Use `themes/neutral.tokens.json` for the neutral theme. See [themes/README.md](../themes/README.md) for the details.

## Check that everything is installed

```
powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Check
```

On a Mac, use `bash setup.sh --check`. Check changes nothing. It lists each piece as ok, missing or wrong.

## Remove Designmate

Windows: `powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Uninstall`. macOS: `bash setup.sh --uninstall`.

This removes only what setup installed. Anything you added yourself stays.

## Troubleshooting

**Claude says it cannot see Figma, or the plugin is "not connected".**
Check in this order: (1) the Figwright plugin is running in the Figma file you are looking at, and its window is still open; (2) you started a new Claude Code session after setup; (3) you are using Figma desktop, not the browser. Then ask Claude to ping Figma again.

**Setup says a `figwright` entry already exists.**
You, or another tool, already added an MCP server called `figwright`, and it is not the one Designmate installs. Setup will not overwrite it silently. If you want Designmate's version, run setup again with `-Force` (Windows) or `--force` (macOS). That replaces the entry.

**Setup says Node is too old or missing.**
Install Node 20.19 or later in the 20 line, or Node 22.12 or later (not 21, and not 22.0 to 22.11), from https://nodejs.org. Open a new terminal and run `node --version` to confirm. Then run setup again.

**Windows says running scripts is disabled.**
Use the command in this guide exactly as written. It includes `-ExecutionPolicy Bypass`, which allows this one script. If your company blocks even that, skip the script and run the core directly:

```
node scripts/setup.mjs install
```

For check or uninstall, use `check` or `uninstall` in place of `install`. Add `--force` if you need to replace a `figwright` entry.

**Setup cannot download anything.**
Your network may block it. Ask IT to allow `github.com`, `*.githubusercontent.com` and `registry.npmjs.org`. Setup only uses those three.

If your computer uses a proxy (it sets `HTTPS_PROXY` or `HTTP_PROXY`), the setup scripts make Node's own downloads use it too, by setting `NODE_USE_ENV_PROXY=1`. npm already uses `HTTPS_PROXY`. If you run `node scripts/setup.mjs` directly instead of the setup script, set `NODE_USE_ENV_PROXY=1` yourself first.

**Setup says a download does not match its hash.**
Do not work around it. Setup stopped on purpose, because the file is not the one that was tested. Try again; if it keeps failing, tell the maintainer.

**Where did my own `figma-build` skill go?**
If you already had a different version of one of the four skills, setup did not delete it. It moved your copy to `~/.claude/designmate-skill-backups/<name>-<yyyymmddHHMMSS>/` (for example `figma-build-20261203141500`), printed a warning, and installed Designmate's copy. The backup is outside the skills folder so Claude Code does not load it twice. To get yours back, uninstall Designmate, then copy your folder from the backup into `~/.claude/skills/`. Uninstall leaves backups alone and prints where they are.

**The `claude` command is not found.**
Install Claude Code first, then run setup again.
