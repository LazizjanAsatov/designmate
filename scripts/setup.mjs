#!/usr/bin/env node
// Designmate setup: installs a locked Figwright (MCP server, Figma plugin, skills) for Claude
// Code, plus Designmate's own skills and themes. setup.ps1 and setup.sh only check Node and call
// this file. It never prompts.
//
//   node scripts/setup.mjs <install|check|uninstall> [--force]
//
// Exit codes: 0 success, 1 error, 2 check found problems. Every line starts with a status tag;
// extra lines are indented under it.
import { NODE_RANGE, nodeVersionOk } from './setup/env.mjs';

const COMMANDS = ['install', 'check', 'uninstall'];
const USAGE = 'Usage: node scripts/setup.mjs <install|check|uninstall> [--force]';

function makeOutput(write) {
  const say = (tag) => (message, ...details) => {
    write(`[${tag}] ${message}`);
    for (const detail of details) write(`${' '.repeat(tag.length + 3)}${detail}`);
  };
  const out = {};
  for (const tag of ['ok', 'done', 'skip', 'missing', 'wrong', 'warn', 'error']) out[tag] = say(tag);
  out.fail = (error) => out.error(error && error.message ? error.message : String(error), ...((error && error.hints) || []));
  return out;
}

async function run(argv, out) {
  const options = argv.filter((arg) => arg.startsWith('-'));
  const words = argv.filter((arg) => !arg.startsWith('-'));
  const unknown = options.find((option) => option !== '--force');
  if (unknown) {
    out.error(`Unknown option: ${unknown}`, USAGE);
    return 1;
  }
  if (words.length !== 1 || !COMMANDS.includes(words[0])) {
    let problem = 'Say what to do: install, check or uninstall.';
    if (words.length > 1) problem = `Give one command only, not: ${words.join(' ')}`;
    else if (words.length === 1) problem = `Unknown command: ${words[0]}`;
    out.error(problem, USAGE);
    return 1;
  }
  if (!nodeVersionOk(process.versions.node)) {
    out.error(
      `Designmate needs Node.js ${NODE_RANGE}. This is Node ${process.versions.node} (${process.execPath}).`,
      'Install the LTS version from https://nodejs.org/en/download, then run setup again.',
    );
    return 1;
  }
  // Loaded after the version check, so an old Node gets the message above instead of a crash.
  const { main } = await import('./setup/commands.mjs');
  return main(words[0], { force: options.includes('--force'), out });
}

const out = makeOutput((line) => process.stdout.write(`${line}\n`));
run(process.argv.slice(2), out).then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    out.fail(error);
    process.exitCode = 1;
  },
);
