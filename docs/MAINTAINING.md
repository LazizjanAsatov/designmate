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

   It starts the server, lists its tools and stops it; Figma does not need to be open. It writes `tests/fixtures/figwright-tools-<version>.txt`. Delete the old version's file with `git rm`. Read the diff of the names: the skills test in step 5 fails if a Designmate skill names a tool that is gone.
4. **Update the files that name the version:** `README.md` ("What you get" and the table of what gets installed where) and `NOTICE.md` ("Version used"). Then search for the old version, `git grep -n -F "<old version>"`, and update anything else that names it. These hits stay:
   - The dated spec and plan in `docs/superpowers/`.
   - The usage example in `scripts/update-lock.mjs`.
   - `tests/setup/helpers.mjs` lines 31 and 177, and the comment in `tests/setup/upgrade.test.mjs` that names the same version. The setup tests make their own lock from that version, so it need not change. If you change it, change the two lines and the comment together.
   - The two `figwright-notes.md` files, which step 7 updates.
5. **Run the Node tests:**

```
npm test
```

6. **Run the wrapper tests.** `npm test` does not run them. On Windows (`-File` runs the test in its own PowerShell, so its environment changes do not stay in yours):

```
powershell -NoProfile -ExecutionPolicy Bypass -File tests/wrappers/setup-ps1.test.ps1
```

   On a Mac (or in Git Bash on Windows):

```
bash tests/wrappers/setup-sh.test.sh
```

7. **Re-check the Figwright notes.** Each Designmate skill has a copy of `references/figwright-notes.md`, which says how Figwright's tools behaved in a real Figma file. Open a new, blank Figma file, run the Figwright plugin in it, start a new Claude Code session, and re-test these:
   - `get_fonts`, first, while the file is still blank: does it still list no fonts? The designmate-system skill's step 3 (Fonts) and its `references/variables.md` rely on this.
   - Batch timeouts: does a batch that answers with a timeout still run on in Figma? A batch of 10 text writes, sent while the Figma window is minimized, is likely to time out.
   - `create_text` names: is a `name` still ignored?
   - `create_vector` default strokes: does a new vector still get a 1 px black stroke? And does `strokes: []` leave it with no stroke?
   - The `reorder_nodes` index: within one parent, does a move to a later index still land one place early?
   - The publishing default: called without `hiddenFromPublishing`, does `create_variable_collection` still answer `false`, against its own description?
   - Clone bindings: does a copy of a component member, made with `clone_node`, still lose its component-property bindings?
   - Clone placement: does the copy still land at the end of its parent, not next to the original as the tool's description says?
   - Combine order: does `combine_as_variants` still keep the members' layer order, whatever order the ids come in? Are a property's values still listed in the order the members were made?
   - `strokesIncludedInLayout`: do new auto-layout frames still come out with `true`, against the `set_auto_layout` description?
   - `clipsContent`: do a new frame and a new variant set still clip their content?
   - The section's default fill: does `create_section` still make a dark grey (#444444) fill?
   - ABSOLUTE children: does a child that is made ABSOLUTE, placed and sized in the batch that creates it still stay at its auto-layout parent's padding corner?
   - The size of audit reads: on a whole 1440 screen, do a full-depth `get_design_context` and `scan_text_nodes` still answer too big, so that a screen is audited one section at a time?

   Change both copies the same way, and put the new version and month in their opening paragraph. Remove a note that no longer holds. Run `npm test` again: it checks that the two copies match. Then run setup again, so the installed skills get the new notes.
8. **Test in Figma.** Close the Figwright plugin and open it again (you do not import it again), start a new Claude Code session, ping, build the design system with `violet`, build one sample screen, and run the design system again to confirm it updates and does not duplicate. Look at the screenshots. Then uninstall and install again: both should be clean. Have a Mac teammate run `bash setup.sh` and `bash setup.sh --check` before you announce it.
9. **Commit** `designmate.lock.json`, `mcp/`, the new fixture (and the removal of the old one), the files from step 4, and both `figwright-notes.md` files.
10. **Tell teammates to update**, with the steps in the guide's [Update Designmate](GUIDE.md#update-designmate) section: get the new Designmate folder, run setup again, close and reopen the Figwright plugin in Figma, and start a new Claude Code session. They do not import the plugin again: its folder stays the same.

## Never commit Figwright's files

This repository holds only Designmate's own work. Never commit Figwright's code, plugin, skills or `LICENSE`. Setup downloads them onto each person's computer. The copies of Figwright's two skills keep Figwright's own `LICENSE` next to them. The plugin is Figwright's unmodified release asset, from Figwright's own release. See [NOTICE.md](../NOTICE.md).

## Keep the public repository clean

No company, person or processor names, and no logos. The only names are Figwright's credit and, through [LICENSE](../LICENSE), the author.

## Tests

`npm test` runs the Node tests: every `*.test.mjs` file. The two wrapper tests are separate commands (step 6 above). Tests never touch the real `~/.claude`, `~/.claude.json` or `~/.designmate`: they point the `DESIGNMATE_*` settings at temporary folders. No test starts the real Figwright server: the `list-tools` test uses a fake one. The docs test checks that every relative link in the README and in `docs/` resolves.
