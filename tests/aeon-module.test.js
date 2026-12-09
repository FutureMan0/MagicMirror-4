const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const aeon = require(path.join(ROOT, 'modules/aeon/backend.js'));

const { defaults, buildRequests, transform } = aeon._definition;
const config = (extra = {}) => ({ ...defaults, ...extra });

test('nothing is requested without a valid address', () => {
  assert.deepEqual(buildRequests(config({ cortexUrl: '' })), []);
  assert.deepEqual(buildRequests(config({ cortexUrl: 'cortex.local' })), []);
});

test('the token goes along as a bearer, nothing else does', () => {
  const [plain] = buildRequests(config());
  assert.equal(plain.headers.Authorization, undefined);
  const [paired] = buildRequests(config({ token: 'abc' }));
  assert.equal(paired.headers.Authorization, 'Bearer abc');
  assert.match(buildRequests(config({ days: 99 }))[1].url, /days=7$/);
});

// What went to a phone or was held back in front of guests was not meant
// for the hallway.
test('only what AEON said aloud, newest first', () => {
  const feed = { enabled: true, feed: [
    { at: '07:00', text: 'Good morning.', outcome: 'said' },
    { at: '08:00', text: 'Private.', outcome: 'pushed' },
    { at: '09:00', text: 'The report is ready.', outcome: 'said' }
  ] };
  const data = transform([feed, { enabled: true, entries: [] }], config({ maxSaid: 5 }));
  assert.deepEqual(data.said.map(s => s.text), ['The report is ready.', 'Good morning.']);
});

test('entries with a time, all-day ones without', () => {
  const now = new Date(2026, 8, 29, 7, 0);
  const calendar = { enabled: true, entries: [
    { start: new Date(2026, 8, 29, 9, 30).toISOString(), all_day: false, title: 'Dentist' },
    { start: new Date(2026, 8, 30).toISOString(), all_day: true, title: 'Holiday' }
  ] };
  const data = transform([{ enabled: true, feed: [] }, calendar], config(), now);
  assert.deepEqual(data.entries, [
    { day: 'today', at: '09:30', title: 'Dentist' },
    { day: 'tomorrow', at: null, title: 'Holiday' }
  ]);
});

test('a Cortex that does not answer gives an empty display, not a broken one', () => {
  const data = transform([null, null], config());
  assert.deepEqual(data, { said: [], entries: [], calendar: false, governor: false });
});
