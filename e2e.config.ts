import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';

const cdp = process.env.ACCESS_GUARD_CDP;
if (cdp && !cdp.startsWith('ws://127.0.0.1:')) throw new Error('Use a disposable loopback Chromium only.');
const connect = cdp ? { cdpEndpoint: async () => cdp } : undefined;
const app = {
  url: 'http://127.0.0.1:0',
  command: { executable: 'node', args: ['tests/serve.mjs', '{port}'] },
};
export default {
  workers: 1,
  retries: 0,
  targets: [
    { name: 'wide', engine: web({ connect, viewport: { width: 1280, height: 900 } }), app },
    { name: 'narrow', engine: web({ connect, viewport: { width: 390, height: 900 } }), app },
  ],
} satisfies E2EConfig;
