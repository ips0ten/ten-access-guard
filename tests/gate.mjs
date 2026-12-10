import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve('.evidence');
mkdirSync(root, { recursive: true });
const directory = mkdtempSync(join(root, 'gate-'));
const ids = ['dialog-return-second', 'dialog-tab-inside', 'list-remove-second', 'rtl-search-leave', 'rtl-search-replace'];
const widths = [390, 1280];
const expectedFiles = ids.flatMap(id => widths.map(width => id + '-' + width + '.json')).sort();
const faults = {
  'dialog-return-second': [{ checkpoint: 'after', field: 'target', expected: 'second', observed: 'first' }],
  'list-remove-second': [
    { checkpoint: 'after', field: 'focus', expected: 'named', observed: 'document' },
    { checkpoint: 'after', field: 'target', expected: 'filter', observed: null },
  ],
  'rtl-search-replace': [{ checkpoint: 'after', field: 'selection',
    expected: { start: 2, end: 6, direction: 'backward' }, observed: { start: 2, end: 6, direction: 'forward' } }],
};
const verdicts = [];
for (const [mode, status] of [['fixed', 0], ['broken', 1]]) {
  const output = join(directory, mode);
  const env = { ...process.env, ACCESS_GUARD_MUTANT: mode === 'broken' ? '1' : '0', ACCESS_GUARD_RECEIPTS: output };
  const result = process.env.CHROMIUM_BIN
    ? spawnSync('bash', ['tests/run-chromium.sh'], { env, stdio: 'inherit' })
    : spawnSync(process.execPath, [resolve('node_modules/e2e/dist/cli/bin.js'), 'run'], { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  assert.equal(result.status, status, mode + ' runner exit was unexpected');
  assert.deepEqual(readdirSync(output).sort(), expectedFiles, mode + ' did not reach each observation');
  for (const id of ids) for (const width of widths) {
    const result = JSON.parse(readFileSync(join(output, id + '-' + width + '.json'), 'utf8'));
    const want = mode === 'broken' && Object.hasOwn(faults, id) ? faults[id] : [];
    assert.equal(result.schema, 1);
    assert.equal(result.id, id);
    assert.equal(result.pass, want.length === 0);
    assert.deepEqual(result.mismatches, want, mode + ': ' + id);
    verdicts.push({ mode, id, width, pass: result.pass, mismatches: result.mismatches });
  }
}
const counts = {
  corrected: verdicts.filter(r => r.mode === 'fixed' && r.pass).length,
  injectedFaultsDetected: verdicts.filter(r => r.mode === 'broken' && !r.pass).length,
  mutantControlsPassing: verdicts.filter(r => r.mode === 'broken' && r.pass).length,
};
writeFileSync(join(directory, 'summary.json'), JSON.stringify({ schema: 1, counts, verdicts }, null, 2) + '\n');
console.log('Mutation gate:', counts, '\nEvidence:', directory);
