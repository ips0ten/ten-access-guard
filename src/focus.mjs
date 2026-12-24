// This function is serialized by a browser runner; keep all helpers inside it.
export function captureFocus({ targets, selectionFor = [], opaqueTargets = [] }) {
  const entries = Object.entries(targets);
  const known = new Set(entries.map(([name]) => name));
  if (!Array.isArray(selectionFor) || selectionFor.some(name => !known.has(name))) {
    throw new TypeError('selectionFor must name declared targets');
  }

  if (!Array.isArray(opaqueTargets) || opaqueTargets.some(name => !known.has(name))) {
    throw new TypeError('opaqueTargets must name declared targets');
  }
  const active = document.activeElement;
  let alias = null;
  for (const [name, selector] of entries) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(name)) {
      throw new TypeError('Use short, static kebab-case target aliases');
    }
    if (typeof selector !== 'string' || !selector.trim()) {
      throw new TypeError('Target ' + name + ' needs a CSS selector');
    }
    let matches;
    try { matches = document.querySelectorAll(selector); }
    catch { throw new TypeError('Invalid CSS selector for target ' + name); }
    if (matches.length > 1) throw new Error('Ambiguous target ' + name);
    if (active && matches[0] === active) {
      if (alias !== null) throw new Error('More than one alias names the active element');
      alias = name;
    }
  }

  if (!active || active === document.body || active === document.documentElement) {
    return { focus: 'document', target: null, selection: null };
  }
  if (active.localName === 'iframe' || active.localName === 'frame' || active.shadowRoot?.activeElement || opaqueTargets.includes(alias)) {
    return { focus: 'unsupported', target: null, selection: null };
  }
  if (alias === null) return { focus: 'unmapped', target: null, selection: null };
  let selection = null;
  if (selectionFor.includes(alias) && ['input', 'textarea'].includes(active.localName)) {
    const { selectionStart: start, selectionEnd: end, selectionDirection: direction } = active;
    if (Number.isInteger(start) && Number.isInteger(end) &&
        ['forward', 'backward', 'none'].includes(direction)) {
      selection = { start, end, direction };
    }
  }
  return { focus: 'named', target: alias, selection };
}

function safeLabel(value, field) {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(value)) {
    throw new TypeError(field + ' must be a short, static kebab-case label');
  }
  return value;
}
function safeSelection(value) {
  if (value === null) return null;
  const { start, end, direction } = value ?? {};
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < 0 || end < start || !['forward', 'backward', 'none'].includes(direction)) {
    throw new TypeError('Invalid selection coordinates');
  }
  return { start, end, direction };
}
function clean(value, actual = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Expected a focus state');
  if (!['named', 'document', 'unmapped', ...(actual ? ['unsupported'] : [])].includes(value.focus)) {
    throw new TypeError('Invalid focus state');
  }
  if (value.focus !== 'named' && value.target !== null && value.target !== undefined) {
    throw new TypeError('Only named focus can have a target');
  }
  if (value.focus !== 'named' && value.selection != null) throw new TypeError('Selection requires named focus');
  const state = {
    focus: value.focus,
    target: value.focus === 'named' ? safeLabel(value.target, 'target') : null,
  };
  if (actual || Object.hasOwn(value, 'selection')) state.selection = safeSelection(value.selection);
  return state;
}

// Check two intentional checkpoints. This does not press keys or wait for UI.
export function compareFocus({ id, action, before, after }, observedBefore, observedAfter) {
  const expected = { before: clean(before), after: clean(after) };
  const observed = { before: clean(observedBefore, true), after: clean(observedAfter, true) };
  const mismatches = [];
  for (const checkpoint of ['before', 'after']) {
    for (const [field, want] of Object.entries(expected[checkpoint])) {
      const got = observed[checkpoint][field];
      if (JSON.stringify(want) !== JSON.stringify(got)) {
        mismatches.push({ checkpoint, field, expected: want, observed: got });
      }
    }
  }
  return {
    schema: 1, id: safeLabel(id, 'id'), action: safeLabel(action, 'action'),
    pass: mismatches.length === 0, expected, observed, mismatches,
  };
}

export function assertFocus(receipt) {
  if (!receipt.pass) throw new Error('Keyboard focus regression:\n' + JSON.stringify(receipt, null, 2));
}
