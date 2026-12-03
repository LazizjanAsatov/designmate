// Fake node for wrapper tests. Prints $FAKE_NODE_VERSION for --version.
// Otherwise appends its arguments (one line) to $FAKE_NODE_LOG and exits with $FAKE_NODE_EXIT (default 0).
import { appendFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args[0] === '--version') {
  process.stdout.write((process.env.FAKE_NODE_VERSION || 'v0.0.0') + '\n');
  process.exit(0);
}
if (process.env.FAKE_NODE_LOG) appendFileSync(process.env.FAKE_NODE_LOG, args.join(' ') + '\n');
if (process.env.FAKE_NODE_ENV_LOG) {
  const v = process.env.NODE_USE_ENV_PROXY;
  appendFileSync(process.env.FAKE_NODE_ENV_LOG, 'NODE_USE_ENV_PROXY=' + (v === undefined ? 'unset' : v) + '\n');
}
process.exit(Number(process.env.FAKE_NODE_EXIT || 0));
