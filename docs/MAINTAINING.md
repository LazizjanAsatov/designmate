# Maintaining Designmate

Notes for the person who moves Designmate to a new Figwright version. Teammates do not need this.

## Why versions are locked

Designmate installs one tested Figwright version, and everything it needs is checked:

- `designmate.lock.json` holds the Figwright version, the plugin zip's size and SHA-256, and a size and SHA-256 for each Figwright file that setup copies, taken at the release's commit.
- `mcp/package.json` names that exact version of `@figwright/mcp`, and `mcp/package-lock.json` locks its whole dependency tree.

A bad upstream release, or a bad release of one of its dependencies, cannot reach the team until a maintainer changes these files and teammates re-run setup.

## Move to a new Figwright version

Do every step, in order. The tests read the version from the lock, so `npm test` fails until steps 1 to 3 are done.

1. **Lock the new version.** Read Figwright's release notes first, and check that its Node range still matches ours. Then run:

```
node scripts/update-lock.mjs <version>
```

   This refreshes `designmate.lock.json` (plugin zip hash, and a size and SHA-256 for each Figwright file at the release's commit) and `mcp/` (exact version and a regenerated lock). Look at the diff and check that it makes sense.
2. **Run setup on your own computer**, then check, and make sure every line is ok:

```
powershell -ExecutionPolicy Bypass -File .\setup.ps1
powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Check
```

   On a Mac, run `bash setup.sh`, then `bash setup.sh --check`. Setup says Figwright was updated and removes the old MCP server folder.
3. **Regenerate the tool-name fixture** from the server that setup just installed:

```
node scripts/list-tools.mjs
```

   It starts the server, lists its tools and stops it; Figma does not need to be open. It writes `tests/fixtures/figwright-tools-<version>.txt`. Delete the old version's file with `git rm`. Read the diff of the names: the skills test in the next step fails if a Designmate skill names a tool that is gone.
4. **Run the Node tests:**

```
npm test
```

5. **Run the wrapper tests.** `npm test` does not run them. On Windows (`-File` runs the test in its own PowerShell, so its environment changes do not stay in yours):

```
powershell -NoProfile -ExecutionPolicy Bypass -File tests/wrappers/setup-ps1.test.ps1
```

   On a Mac (or in Git Bash on Windows):

```
bash tests/wrappers/setup-sh.test.sh
```

6. **Update the files that name the version:** `README.md` ("What you get" and the table of what gets installed where) and `NOTICE.md` ("Version used"). Then search for the old version, `git grep -n -F "<old version>"`, and update anything else that names it.
7. **Test in Figma.** Close the Figwright plugin and open it again (you do not import it again), start a new Claude Code session, ping, build the design system with `violet`, build one sample screen, and run the design system again to confirm it updates and does not duplicate. Look at the screenshots. Then uninstall and install again: both should be clean. Have a Mac teammate run `bash setup.sh` and `bash setup.sh --check` before you announce it.
8. **Commit** `designmate.lock.json`, `mcp/`, the new fixture (and the removal of the old one), and the files from step 6.
9. **Tell teammates to update**, with the steps in the guide's [Update Designmate](GUIDE.md#update-designmate) section: get the new Designmate folder, run setup again, close and reopen the Figwright plugin in Figma, and start a new Claude Code session. They do not import the plugin again: its folder stays the same.

## Never commit Figwright's files

This repository holds only Designmate's own work. Never commit Figwright's code, plugin, skills or `LICENSE`. Setup downloads them onto each person's computer. The copies of Figwright's two skills keep Figwright's own `LICENSE` next to them. The plugin is Figwright's unmodified release asset, from Figwright's own release. See [NOTICE.md](../NOTICE.md).

## Keep the public repository clean

No company, person or processor names, and no logos. The only names are Figwright's credit and, through [LICENSE](../LICENSE), the author.

## Tests

`npm test` runs the Node tests: every `*.test.mjs` file. The two wrapper tests are separate commands (step 5 above). Tests never touch the real `~/.claude`, `~/.claude.json` or `~/.designmate`: they point the `DESIGNMATE_*` settings at temporary folders. No test starts the real Figwright server: the `list-tools` test uses a fake one. The docs test checks that every relative link in the README and in `docs/` resolves.
