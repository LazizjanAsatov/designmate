// A fake stdio MCP server for the list-tools tests. It never starts Figwright and opens no port.
//
// FAKE_MCP_MODE picks what it does:
//   pages   (default) answers initialize, then tools/list in two pages; the second page repeats
//           one name, and the names come unsorted
//   silent  reads everything and answers nothing
//   crash   writes to stderr and exits with code 3 as soon as it starts
//   error   answers tools/list with a JSON-RPC error
// FAKE_MCP_PID_FILE gets its process id. FAKE_MCP_LOG gets every message it receives, one JSON
// line each.
import { appendFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const mode = process.env.FAKE_MCP_MODE || 'pages';
if (process.env.FAKE_MCP_PID_FILE) writeFileSync(process.env.FAKE_MCP_PID_FILE, String(process.pid));

if (mode === 'crash') {
  process.stderr.write('fake server: cannot start, the relay port is taken\n');
  process.exit(3);
}

const PAGES = {
  '': { tools: [{ name: 'zeta_tool' }, { name: 'create_frame' }, { name: 'ping' }], nextCursor: 'page-2' },
  'page-2': { tools: [{ name: 'alpha_tool' }, { name: 'ping' }] },
};

let initialized = false;
const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

// A line that is not JSON-RPC, as some servers print: the client must skip it.
process.stdout.write('fake server: ready\n');

createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (process.env.FAKE_MCP_LOG) appendFileSync(process.env.FAKE_MCP_LOG, `${JSON.stringify(message)}\n`);
  if (mode === 'silent' || message.id === undefined) {
    if (message.method === 'notifications/initialized') initialized = true;
    return;
  }
  if (message.method === 'initialize') {
    // A notification before the answer, as a real server may send: the client must ignore it.
    send({ method: 'notifications/message', params: { level: 'info', data: 'hello' } });
    send({
      id: message.id,
      result: {
        protocolVersion: message.params.protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'fake-figwright', version: '9.8.7' },
      },
    });
  } else if (message.method === 'tools/list' && mode === 'error') {
    send({ id: message.id, error: { code: -32603, message: 'fake failure' } });
  } else if (message.method === 'tools/list' && !initialized) {
    send({ id: message.id, error: { code: -32002, message: 'tools/list before notifications/initialized' } });
  } else if (message.method === 'tools/list') {
    const page = PAGES[(message.params && message.params.cursor) || ''];
    if (page) send({ id: message.id, result: page });
    else send({ id: message.id, error: { code: -32602, message: 'unknown cursor' } });
  } else {
    send({ id: message.id, error: { code: -32601, message: `unknown method ${message.method}` } });
  }
});
