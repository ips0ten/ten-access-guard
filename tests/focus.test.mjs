import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFocus, captureFocus, compareFocus } from '../src/focus.mjs';

const named = target => ({ focus: 'named', target, selection: null });
const select = { start: 2, end: 5, direction: 'backward' };
const spec = { id: 'search-rebuild', action: 'enter', before: { ...named('query'), selection: select },
  after: { ...named('query'), selection: select } };
const good = { ...named('query'), selection: select };

test('matches a backward selection in both states', () => {
  const result = compareFocus(spec, good, good);
  assert.equal(result.pass, true);
  assert.doesNotThrow(() => assertFocus(result));
  assert.deepEqual(result.mismatches, []);
});
test('detects direction loss despite equal target and range', () => {
  const result = compareFocus(spec, good, { ...good, selection: { ...select, direction: 'forward' } });
  assert.deepEqual(result.mismatches, [{
    checkpoint: 'after', field: 'selection', expected: select, observed: { ...select, direction: 'forward' },
  }]);
  assert.throws(() => assertFocus(result), /"direction": "forward"/);
});
test('does not treat a focus fallback as a selected input', () => {
  const result = compareFocus(spec, good, { focus: 'document', target: null, selection: null });
  assert.deepEqual(result.mismatches.map(item => item.field), ['focus', 'target', 'selection']);
});
test('an omitted selection in the contract is not checked', () => {
  assert.equal(compareFocus({ ...spec, after: { focus: 'named', target: 'query' } }, good, good).pass, true);
});
test('explicit null in the contract requires no observed selection', () => {
  assert.equal(compareFocus({ ...spec, after: named('query') }, good, good).pass, false);
});
test('rejects an unsupported focus boundary rather than asserting a pass', () => {
  const state = { focus: 'unsupported', target: null, selection: null };
  assert.equal(compareFocus(spec, good, state).pass, false);
  assert.throws(() => compareFocus({ ...spec, after: state }, good, state), /Invalid focus state/);
});
test('only emits permitted fields even if a caller passes private input', () => {
  const result = compareFocus(spec, { ...good, value: 'PRIVATE-INPUT' },
    { ...good, text: 'PRIVATE-INPUT', selection: { ...select, value: 'PRIVATE-INPUT' } });
  assert.equal(result.pass, true);
  assert.ok(!JSON.stringify(result).includes('PRIVATE-INPUT'));
});
test('rejects malformed intervals and dynamic labels', () => {
  assert.throws(() => compareFocus(spec, good, { ...good, selection: { ...select, end: 1 } }), /Invalid selection/);
  assert.throws(() => compareFocus({ ...spec, id: 'not a static id' }, good, good), /kebab-case/);
});

test('opaqueTargets rejects malformed or undeclared aliases before reading the DOM', () => {
  const targets = { host: '#host' };
  for (const opaqueTargets of ['host', null, {}, [null], ['missing']]) {
    assert.throws(() => captureFocus({ targets, opaqueTargets }), /opaqueTargets must name declared targets/);
  }
});
