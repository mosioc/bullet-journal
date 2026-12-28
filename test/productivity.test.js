import test from 'node:test';
import assert from 'node:assert/strict';
import BulletJournal from '../src/index.js';

const journal = () => new BulletJournal('test');

test('initializes new collections for older stored data', () => {
  const j = journal();
  assert.deepEqual(j.getInbox(), []);
  assert.deepEqual(j.getAllProjects(), {});
  assert.equal(j.getWeeklyReview('2026-12-28'), null);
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
