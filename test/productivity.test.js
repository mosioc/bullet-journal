import test from 'node:test';
import assert from 'node:assert/strict';
import BulletJournal from '../src/index.js';

const journal = () => new BulletJournal('test');

test('migrates a stored v1.5 journal without losing legacy records', () => {
  const previousWindow = globalThis.window;
  const legacy = {
    dailyLogs: { '2026-12-28': { date: '2026-12-28', tasks: [{ text: 'Old task' }], notes: [], events: [], tags: [] } },
    monthlyLogs: { '2026-12': { month: '2026-12', goals: ['Old goal'] } },
    yearlyLogs: {}, habits: { reading: { id: 'reading', name: 'Reading' } },
    habitLogs: { reading: { '2026-12-28': { completed: true } } }
  };
  const storage = new Map([['legacy', JSON.stringify(legacy)]]);
  globalThis.window = { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  } };
  try {
    const j = new BulletJournal('legacy');
    assert.equal(j.getDailyLog('2026-12-28').tasks[0].text, 'Old task');
    assert.deepEqual(j.getMonthlyLog('2026-12').goals, ['Old goal']);
    assert.equal(j.getHabit('reading').name, 'Reading');
    assert.deepEqual(j.getInbox(), []);
    assert.deepEqual(j.getAllProjects(), {});
    assert.equal(j.getWeeklyReview('2026-12-28'), null);
    j.addInboxTask('New task');
    const persisted = JSON.parse(storage.get('legacy'));
    assert.equal(persisted.dailyLogs['2026-12-28'].tasks[0].text, 'Old task');
    assert.equal(persisted.inbox.length, 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('limits daily MITs to three valid tasks', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: ['A', 'B', 'C', 'D'] });
  j.setDailyPriorities('2026-12-28', [0, 2]);
  assert.equal(j.getDailyLog('2026-12-28').tasks[2].isMIT, true);
  assert.throws(() => j.setDailyPriorities('2026-12-28', [0, 1, 2, 3]));
});

test('tracks timebox estimates and actual sessions', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: ['Build feature'] });
  j.setTaskTimebox('2026-12-28', 0, { start: '09:00', end: '10:30', estimatedMinutes: 90 });
  j.addTaskTimeEntry('2026-12-28', 0, { startedAt: '2026-12-28T09:05:00Z', endedAt: '2026-12-28T10:20:00Z' });
  assert.deepEqual(j.getTaskTimeSummary('2026-12-28', 0), { estimatedMinutes: 90, actualMinutes: 75, differenceMinutes: -15 });
  assert.throws(() => j.setTaskTimebox('2026-12-28', 0, { start: '10:00', end: '09:00' }));
});

test('captures and schedules inbox tasks', () => {
  const j = journal();
  const item = j.addInboxTask('Review notes');
  j.scheduleInboxTask(item.id, '2026-12-29');
  assert.equal(j.getInbox().length, 0);
  assert.equal(j.getDailyLog('2026-12-29').tasks[0].text, 'Review notes');
});

test('creates projects and assigns tasks', () => {
  const j = journal();
  j.createProject('website', { name: 'Website' });
  j.addDailyLog('2026-12-28', { tasks: ['Ship release'] });
  j.assignTaskToProject('2026-12-28', 0, 'website');
  assert.equal(j.getDailyLog('2026-12-28').tasks[0].projectId, 'website');
});

test('stores Monday-based weekly reviews', () => {
  const j = journal();
  j.addWeeklyReview('2026-12-28', { wins: ['Shipped'] });
  assert.deepEqual(j.getWeeklyReview('2026-12-28').wins, ['Shipped']);
  assert.throws(() => j.addWeeklyReview('2026-12-29', {}));
});

test('exports a daily log as Markdown', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: ['Write docs'], notes: ['Useful note'] });
  const md = j.exportDailyLogMarkdown('2026-12-28');
  assert.match(md, /# 2026-12-28/);
  assert.match(md, /Write docs/);
  assert.match(md, /Useful note/);
});

test('rejects sparse MIT indexes without changing existing priorities', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: ['A', 'B'] });
  j.setDailyPriorities('2026-12-28', [0]);
  assert.throws(() => j.setDailyPriorities('2026-12-28', new Array(1)));
  assert.equal(j.getDailyLog('2026-12-28').tasks[0].isMIT, true);
});

test('clones time entries when tasks are copied to another day', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: ['Task'] });
  j.addTaskTimeEntry('2026-12-28', 0, { startedAt: '2026-12-28T09:00:00Z', endedAt: '2026-12-28T10:00:00Z' });
  j.addDailyLog('2026-12-29', { tasks: [j.getDailyLog('2026-12-28').tasks[0]] });
  j.addTaskTimeEntry('2026-12-29', 0, { startedAt: '2026-12-29T09:00:00Z', endedAt: '2026-12-29T09:30:00Z' });
  assert.equal(j.getTaskTimeSummary('2026-12-28', 0).actualMinutes, 60);
  assert.equal(j.getTaskTimeSummary('2026-12-29', 0).actualMinutes, 90);
});

test('inbox IDs cannot be overridden by caller task fields', () => {
  const j = journal();
  const first = j.addInboxTask({ id: 'duplicate', text: 'A' });
  const second = j.addInboxTask({ id: 'duplicate', text: 'B' });
  assert.notEqual(first.id, 'duplicate');
  assert.notEqual(first.id, second.id);
  j.scheduleInboxTask(second.id, '2026-12-29');
  assert.equal(j.getDailyLog('2026-12-29').tasks[0].text, 'B');
  assert.equal(j.getInbox()[0].text, 'A');
});

test('project lookup and assignment use own project IDs', () => {
  const j = journal();
  assert.equal(j.getProject('constructor'), null);
  j.addDailyLog('2026-12-28', { tasks: ['Task'] });
  assert.throws(() => j.assignTaskToProject('2026-12-28', 0, 'toString'));
  j.createProject('constructor', { name: 'Constructor project' });
  j.assignTaskToProject('2026-12-28', 0, 'constructor');
  assert.equal(j.getProject('constructor').name, 'Constructor project');
});

test('validates ISO timestamps and real calendar dates', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: ['Task'] });
  assert.throws(() => j.addTaskTimeEntry('2026-12-28', 0, {
    startedAt: '2026-02-30T09:00:00Z', endedAt: '2026-03-02T10:00:00Z'
  }));
  assert.throws(() => j.addTaskTimeEntry('2026-12-28', 0, {
    startedAt: 'December 28, 2026 09:00:00Z', endedAt: '2026-12-28T10:00:00Z'
  }));
});

test('Markdown exports retain task states and MIT completion', () => {
  const j = journal();
  j.addDailyLog('2026-12-28', { tasks: [
    { text: 'Done', status: 'completed', isMIT: true },
    { text: 'Working', status: 'in-progress' },
    { text: 'Cancelled', status: 'cancelled' }
  ] });
  const md = j.exportDailyLogMarkdown('2026-12-28');
  assert.ok(md.includes('## Most Important Tasks\n- [x] Done'));
  assert.ok(md.includes('Working (priority:: medium | status:: in-progress)'));
  assert.ok(md.includes('Cancelled (priority:: medium | status:: cancelled)'));
});

test('rejects conflicting writes from stale journal instances', () => {
  const previousWindow = globalThis.window;
  const storage = new Map();
  globalThis.window = { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  } };
  try {
    const first = new BulletJournal('shared');
    const second = new BulletJournal('shared');
    first.addInboxTask('First writer');
    assert.throws(() => second.addInboxTask('Stale writer'), /changed in another instance/);
    assert.equal(JSON.parse(storage.get('shared')).inbox.length, 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('rolls back inbox scheduling when persistence fails', () => {
  const previousWindow = globalThis.window;
  const storage = new Map();
  let failWrites = false;
  globalThis.window = { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('storage unavailable');
      storage.set(key, value);
    }
  } };
  try {
    const j = new BulletJournal('failure');
    const item = j.addInboxTask('Keep me');
    failWrites = true;
    assert.throws(() => j.scheduleInboxTask(item.id, '2026-12-29'), /storage unavailable/);
    assert.equal(j.getInbox().length, 1);
    assert.equal(j.getDailyLog('2026-12-29'), null);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
