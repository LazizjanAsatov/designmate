# Notice

Designmate is a kit built on top of **Figwright**. Figwright does the hard part: it is the MCP
server and Figma plugin that let Claude Code read and write Figma. Designmate sets it up and adds
themes, a design system and design rules.

## Figwright

- Project: https://github.com/awdr74100/figwright
- Licence: MIT. Copyright (c) 2026-present Roya
- Version used: 0.8.1, pinned in [`designmate.lock.json`](designmate.lock.json)

Designmate does not bundle, fork or change Figwright. This repository contains none of
Figwright's files.

When you run setup, it:

- downloads the Figwright plugin from Figwright's official GitHub release;
- downloads Figwright's `figma-build` and `figma-codegen` skills and its `LICENSE` from Figwright's
  repository at one pinned commit;
- checks each of these downloads against the size and SHA-256 hash in `designmate.lock.json`, and
  stops if anything differs;
- installs Figwright's npm package `@figwright/mcp` and all of its dependencies from the locked
  tree in [`mcp/package-lock.json`](mcp/package-lock.json), whose hashes npm checks.

The two Figwright skills that setup copies to your computer each keep Figwright's `LICENSE` file
next to them. The plugin is Figwright's unmodified release asset. Figwright's npm dependencies keep
their own licences.
