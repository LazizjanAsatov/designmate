# Maintaining Designmate

Notes for the person who moves Designmate to a new Figwright version. Teammates do not need this.

## Why versions are locked

Designmate installs one tested Figwright version, and everything it needs is checked:

- `designmate.lock.json` holds the Figwright version, the plugin zip's size and SHA-256, and a size and SHA-256 for each Figwright file that setup copies, taken at the release's commit.
- `mcp/package.json` names that exact version of `@figwright/mcp`, and `mcp/package-lock.json` locks its whole dependency tree.

A bad upstream release, or a bad release of one of its dependencies, cannot reach the team until a maintainer changes these files and teammates re-run setup.

## Move to a new Figwright version

1. Read Figwright's release notes for the new version. Check that its Node range still matches ours.
2. Run:

```
node scripts/update-lock.mjs <version>
```

   This refreshes `designmate.lock.json` (plugin zip hash, and a size and SHA-256 for each Figwright file at the release's commit) and `mcp/` (exact version and a regenerated lock). Look at the diff and check that it makes sense.
3. Run the tests:

```
npm test
```

4. Do a real install on a clean setup: run setup, then run check and make sure every line is ok.
5. Test in Figma: import the new plugin, start a new Claude Code session, ping, build the design system with `violet`, build one sample screen, and run the design system again to confirm it updates and does not duplicate. Look at the screenshots.
6. Uninstall, then install again. Both should be clean.
7. On macOS, have a Mac teammate run `bash setup.sh` and `bash setup.sh --check` before you announce it.
8. Commit the changes to `designmate.lock.json` and `mcp/`.
9. Tell teammates to pull the new version and run setup again.

## Never commit Figwright's files

This repository holds only Designmate's own work. Never commit Figwright's code, plugin, skills or `LICENSE`. Setup downloads them onto each person's computer, and the copies there keep Figwright's own `LICENSE`. See [NOTICE.md](../NOTICE.md).

## Keep the public repository clean

No company, person or processor names, and no logos. The only names are Figwright's credit and, through [LICENSE](../LICENSE), the author.

## Tests

`npm test` runs everything. Tests never touch the real `~/.claude`, `~/.claude.json` or `~/.designmate`: they point the `DESIGNMATE_*` settings at temporary folders. The docs test checks that every relative link in the README and in `docs/` resolves.
