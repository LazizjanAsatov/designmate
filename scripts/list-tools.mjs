#!/usr/bin/env node
// Maintainer tool: write the list of Figwright's MCP tool names that tests/skills checks the
// Designmate skills against.
//
//   node scripts/list-tools.mjs [server entry]
//
// Starts Figwright's MCP server over stdio, sends initialize (protocol 2025-06-18) and
// notifications/initialized, pages tools/list by cursor, and writes the tool names, sorted and
// unique, one per line, to tests/fixtures/figwright-tools-<version>.txt, where <version> is the
// one in designmate.lock.json. By default the server is the one setup installed for that version:
// <DESIGNMATE_HOME or ~/.designmate>/mcp/<version>/node_modules/@figwright/mcp/dist/index.mjs.
// A path given as the argument is used instead. Gives up after 30 seconds.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadLock } from './setup/artifacts.mjs';
import { resolveEnv } from './setup/env.mjs';
import { layout } from './setup/steps.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROTOCOL = '2025-06-18';
const TIMEOUT_MS = 30_000;
const CLIENT = { name: 'designmate-list-tools', version: '1.0.0' };

export const fixturePath = (version) => join(ROOT, 'tests', 'fixtures', `figwright-tools-${version}.txt`);

// The last lines the server wrote to stderr, to explain a failure.
function stderrTail(text) {
  const tail = text.split(/\r?\n/).filter((line) => line.trim() !== '').slice(-10);
  return tail.length > 0 ? `\nThe server wrote:\n${tail.join('\n')}` : '';
}

// Starts the MCP server `entry` with this Node, lists its tools and stops it. Returns
// { server, names }: the serverInfo the server sent, and the tool names, sorted and unique.
export async function listTools(entry, { timeoutMs = TIMEOUT_MS, env = process.env } = {}) {
  const child = spawn(process.execPath, [entry], { stdio: ['pipe', 'pipe', 'pipe'], env, windowsHide: true });
  const exited = new Promise((done) => {
    child.once('exit', done);
    child.once('error', done);
  });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr = (stderr + chunk).slice(-8000);
  });
  child.stdin.on('error', () => {}); // a server that stopped early; reported below

  const pending = new Map();
  let failure = null;
  const failAll = (error) => {
    failure = failure || error;
    for (const waiter of pending.values()) waiter.reject(failure);
    pending.clear();
  };
  child.once('error', (error) => failAll(new Error(`Could not start ${entry}: ${error.message}`)));
  // 'close' comes after the last line of output, so an answer written just before exit still counts.
  child.once('close', (code, signal) => {
    const how = signal ? `signal ${signal}` : `exit code ${code}`;
    failAll(new Error(`The server stopped (${how}) before it listed its tools: ${entry}${stderrTail(stderr)}`));
  });

  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return; // not JSON-RPC: a log line
    }
    if (!message || typeof message !== 'object') return;
    if (typeof message.method === 'string') {
      // A request from the server. Notifications (no id) need no answer.
      if (message.id === undefined || message.id === null) return;
      if (message.method === 'ping') send({ id: message.id, result: {} });
      else send({ id: message.id, error: { code: -32601, message: `Method not found: ${message.method}` } });
      return;
    }
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) {
      const reason = message.error.message || JSON.stringify(message.error);
      waiter.reject(new Error(`The server answered ${waiter.method} with an error: ${reason}`));
    } else {
      waiter.resolve(message.result);
    }
  });

  let nextId = 1;
  const request = (method, params) =>
    new Promise((resolveRequest, rejectRequest) => {
      if (failure) {
        rejectRequest(failure);
        return;
      }
      const id = nextId++;
      pending.set(id, { method, resolve: resolveRequest, reject: rejectRequest });
      send({ id, method, params });
    });

  let timer;
  const timeout = new Promise((_, rejectTimeout) => {
    timer = setTimeout(() => {
      const seconds = timeoutMs / 1000;
      rejectTimeout(new Error(`The server did not answer within ${seconds} seconds: ${entry}${stderrTail(stderr)}`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([talk(request, send), timeout]);
  } finally {
    clearTimeout(timer);
    await stop(child, exited);
  }
}

async function talk(request, send) {
  const init = await request('initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT });
  send({ method: 'notifications/initialized' });
  const names = [];
  const cursors = new Set();
  let cursor;
  do {
    const result = await request('tools/list', cursor === undefined ? {} : { cursor });
    if (!result || !Array.isArray(result.tools)) throw new Error('The server answered tools/list without a list of tools.');
    for (const tool of result.tools) {
      if (tool && typeof tool.name === 'string') names.push(tool.name);
    }
    cursor = typeof result.nextCursor === 'string' && result.nextCursor !== '' ? result.nextCursor : undefined;
    if (cursor !== undefined && cursors.has(cursor)) throw new Error(`The server sent the cursor ${cursor} twice.`);
    if (cursor !== undefined) cursors.add(cursor);
  } while (cursor !== undefined);
  return { server: (init && init.serverInfo) || null, names: [...new Set(names)].sort() };
}

// Stops the server and waits until it has gone. A server that ignores the polite stop is killed.
async function stop(child, exited) {
  if (child.exitCode === null && child.signalCode === null) child.kill();
  const force = setTimeout(() => child.kill('SIGKILL'), 2000);
  await exited;
  clearTimeout(force);
  for (const stream of [child.stdin, child.stdout, child.stderr]) if (stream) stream.destroy();
}

const USAGE = 'Usage: node scripts/list-tools.mjs [path to the server entry, .../@figwright/mcp/dist/index.mjs]';

async function main(args) {
  if (args[0] === '-h' || args[0] === '--help') {
    console.log(USAGE);
    return 0;
  }
  if (args.length > 1 || args.some((arg) => arg.startsWith('-'))) {
    console.error(USAGE);
    return 1;
  }
  const cfg = resolveEnv(process.env, homedir());
  const { version } = (await loadLock(cfg.lockPath)).figwright;
  const entry = args[0] ? resolve(args[0]) : layout(cfg, version).entry;
  if (!existsSync(entry)) {
    console.error(`Error: ${entry} does not exist.`);
    console.error(`Run setup first, so it installs Figwright ${version}, or give the path to the server entry.`);
    return 1;
  }
  console.log(`Starting the Figwright MCP server: ${entry}`);
  const { server, names } = await listTools(entry);
  if (server && server.name) console.log(`It says it is ${server.name} ${server.version || ''}`.trimEnd());
  if (names.length === 0) throw new Error('The server listed no tools, so nothing was written.');
  const file = fixturePath(version);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${names.join('\n')}\n`);
  console.log(`Wrote ${names.length} tool names to ${relative(ROOT, file)} (Figwright ${version} in the lock).`);
  return 0;
}

const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && samePath(resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`Error: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
