// What setup tells people when something is in the way: network hints and the next steps.
// These call the functions directly, with a pretend environment and Node version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchErrorCode } from '../../scripts/setup/artifacts.mjs';
import {
  NETWORK_HINT,
  PROXY_HINT,
  networkErrorCode,
  networkHints,
  nodeHasEnvProxy,
  nodeHasSystemCa,
} from '../../scripts/setup/env.mjs';
import { printNextSteps } from '../../scripts/setup/steps.mjs';

const NO_PROXY_HINT = 'If your company uses a proxy, ask IT for its address, set HTTPS_PROXY to it, and run setup again.';
const PROXY = { HTTPS_PROXY: 'http://proxy.invalid:8080' };
const isAscii = (text) => /^[\x00-\x7f]*$/.test(text);

test('which Node versions can use a proxy and the system certificates (Node CLI docs)', () => {
  // NODE_USE_ENV_PROXY: "Added in: v24.0.0, v22.21.0".
  for (const version of ['24.0.0', '24.15.0', '25.1.0', '22.21.0', 'v22.22.1']) {
    assert.equal(nodeHasEnvProxy(version), true, version);
  }
  for (const version of ['20.19.0', '22.12.0', '22.20.0', '23.11.0', 'banana']) {
    assert.equal(nodeHasEnvProxy(version), false, version);
  }
  // NODE_USE_SYSTEM_CA: "Added in: v24.6.0, v22.19.0".
  for (const version of ['24.6.0', '24.15.0', '25.0.0', '22.19.0']) assert.equal(nodeHasSystemCa(version), true, version);
  for (const version of ['24.5.0', '23.11.0', '22.18.0', '20.19.5']) assert.equal(nodeHasSystemCa(version), false, version);
});

test('a proxy with a Node too old to use it: say so, and suggest Node 24 LTS', () => {
  const line = 'A proxy is set, but Node 22.12.0 cannot use it for downloads. Install Node 24 LTS (or 22.21 or later), then run setup again.';
  assert.deepEqual(networkHints('ECONNREFUSED', { env: PROXY, version: '22.12.0' }), [NETWORK_HINT, line]);
  // NODE_USE_ENV_PROXY does nothing on this Node, so it is no answer either.
  const set = networkHints(null, { env: { ...PROXY, NODE_USE_ENV_PROXY: '1' }, version: '22.12.0' });
  assert.deepEqual(set, [NETWORK_HINT, line]);
  assert.match(networkHints(null, { env: { http_proxy: 'http://p.invalid:3128' }, version: '23.11.0' })[1], /Node 23\.11\.0 cannot use it/);
});

test('a proxy with a Node that can use it: NODE_USE_ENV_PROXY, unless it is set', () => {
  assert.deepEqual(networkHints(null, { env: PROXY, version: '24.15.0' }), [NETWORK_HINT, PROXY_HINT]);
  assert.deepEqual(networkHints('ETIMEDOUT', { env: PROXY, version: '22.21.0' }), [NETWORK_HINT, PROXY_HINT]);
  assert.deepEqual(networkHints('ETIMEDOUT', { env: { ...PROXY, NODE_USE_ENV_PROXY: '1' }, version: '24.15.0' }), [NETWORK_HINT]);
});

test('a timeout or a failed connection with no proxy set: ask IT for the proxy', () => {
  for (const code of ['TIMEOUT', 'ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']) {
    assert.deepEqual(networkHints(code, { env: {}, version: '24.15.0' }), [NETWORK_HINT, NO_PROXY_HINT], code);
  }
  // The server answered (an HTTP error), so a proxy is not what is missing.
  assert.deepEqual(networkHints(null, { env: {}, version: '24.15.0' }), [NETWORK_HINT]);
});

test('a certificate error: the network inspects HTTPS', () => {
  for (const code of [
    'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
    'SELF_SIGNED_CERT_IN_CHAIN',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'CERT_UNTRUSTED',
  ]) {
    const text = networkHints(code, { env: PROXY, version: '24.15.0' }).join('\n');
    assert.match(text, /inspects HTTPS/, code);
    assert.match(text, /NODE_USE_SYSTEM_CA=1, which trusts the certificates installed on this computer/);
    assert.match(text, /NODE_EXTRA_CA_CERTS/);
    assert.match(text, /run setup again/);
    assert.ok(!text.includes(NETWORK_HINT), 'nothing is blocked, so IT need not allow the hosts');
  }
  // NODE_USE_SYSTEM_CA needs Node 24.6 or 22.19: an older Node gets NODE_EXTRA_CA_CERTS first.
  const old = networkHints('SELF_SIGNED_CERT_IN_CHAIN', { env: {}, version: '22.12.0' });
  assert.match(old[1], /^Set NODE_EXTRA_CA_CERTS/);
  assert.match(old.join('\n'), /Node 24\.6 or later \(or 22\.19 or later\)/);
});

test('npm reads the proxy variables itself, on any Node', () => {
  assert.deepEqual(networkHints('ECONNREFUSED', { npm: true, env: PROXY, version: '22.12.0' }), [NETWORK_HINT]);
  assert.deepEqual(networkHints('ETIMEDOUT', { npm: true, env: {}, version: '22.12.0' }), [NETWORK_HINT, NO_PROXY_HINT]);
  assert.match(networkHints('SELF_SIGNED_CERT_IN_CHAIN', { npm: true, env: {}, version: '24.15.0' }).join('\n'), /inspects HTTPS/);
});

test('every hint is ASCII', () => {
  for (const code of [null, 'TIMEOUT', 'CERT_UNTRUSTED']) {
    for (const version of ['20.19.0', '24.15.0']) {
      for (const env of [{}, PROXY]) {
        for (const line of networkHints(code, { env, version })) assert.ok(isAscii(line), line);
      }
    }
  }
});

test('error codes are found in fetch errors and in npm output', () => {
  const timeout = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
  assert.equal(fetchErrorCode(timeout), 'TIMEOUT');
  const certificate = Object.assign(new Error('unable to get local issuer certificate'), {
    code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  });
  assert.equal(fetchErrorCode(new TypeError('fetch failed', { cause: certificate })), 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY');
  const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:9'), { code: 'ECONNREFUSED' });
  const both = new TypeError('fetch failed', { cause: new AggregateError([refused]) });
  assert.equal(fetchErrorCode(both), 'ECONNREFUSED');
  assert.equal(fetchErrorCode(new TypeError('fetch failed')), null);

  assert.equal(networkErrorCode('npm error code SELF_SIGNED_CERT_IN_CHAIN\nnpm error errno SELF_SIGNED_CERT_IN_CHAIN'), 'SELF_SIGNED_CERT_IN_CHAIN');
  assert.equal(networkErrorCode('npm ERR! code ETIMEDOUT'), 'ETIMEDOUT');
  assert.equal(networkErrorCode('npm error request to https://registry.npmjs.org/ws failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org'), 'ENOTFOUND');
  assert.equal(networkErrorCode('npm error code EPERM'), null);
});

test('the next steps say how to paste the path into the file dialog', () => {
  const manifest = '/Users/me/.designmate/figwright-plugin/manifest.json';
  const shown = (platform) => {
    let printed = null;
    printNextSteps({ done: (...printedLines) => { printed = printedLines; } }, manifest, platform);
    return printed.map((line) => line.trim());
  };
  const mac = shown('darwin');
  assert.equal(mac[mac.indexOf(manifest) + 1], 'In the file dialog, press Cmd+Shift+G, paste the path and press Enter.');
  const windows = shown('win32');
  assert.equal(windows[windows.indexOf(manifest) + 1], 'Paste the path into the File name box and press Enter.');
  for (const printed of [mac, windows]) {
    assert.ok(printed.every(isAscii));
    assert.match(printed.join('\n'), /once per computer/i);
  }
});
