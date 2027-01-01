import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Catalog, Course } from '../src/models/catalog.ts';
import { studyProgress } from '../src/models/studyTopic.ts';
import { StudyTracker } from '../src/services/studyTracker.ts';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

function example(term = 1, code = 'CSE-1121', title = 'Programming', empty = false) {
  return new Course(term, {
    code, title, notes: [], youtube: [],
    topics: empty ? [] : [
      { id: 'intro', title: 'Introduction', section: 'Midterm' },
      { id: 'functions', title: 'Functions', section: 'Final' },
    ],
  });
}

test('catalog includes 617 topics and preserves distinct course identifiers', () => {
  const raw = readFileSync('public/assets/data/iiuc_data.json', 'utf8');
  assert.equal(raw, readFileSync('assets/data/iiuc_data.json', 'utf8'));
  const catalog = Catalog.parse(raw);
  assert.equal(catalog.terms.length, 8);
  assert.equal(catalog.courses.length, 81);
  assert.equal(catalog.courses.filter(c => c.topics.length).length, 71);
  assert.equal(catalog.courses.flatMap(c => c.topics).length, 617);
  assert.equal(new Set(catalog.courses.map(c => c.trackerId)).size, 81);
  assert.ok(catalog.courses.every(c => !c.topics.length || c.topicSourcePage !== null));
  assert.ok(catalog.courses.some(c => c.sheets.length > 0));
  assert.ok(catalog.courses.some(c => c.videos.length > 0));
});

test('zero, partial and completed progress use the listed-topic denominator', () => {
  assert.deepEqual(studyProgress(0, 0), { done: 0, total: 0, percent: 0, complete: false, status: 'No topics yet' });
  assert.equal(studyProgress(0, 2).status, 'Not started');
  assert.equal(studyProgress(1, 2).percent, 50);
  assert.equal(studyProgress(99, 100).complete, false);
  assert.equal(studyProgress(2, 2).percent, 100);
  assert.equal(studyProgress(2, 2).complete, true);
});

test('course isolation, elective isolation, persistence, active semester and aggregate', () => {
  const storage = memoryStorage();
  const tracker = new StudyTracker(storage);
  const a = example(1), b = example(2);
  const option1 = example(8, 'CSE-48xy', 'Option 1');
  const option2 = example(8, 'CSE-48xy', 'Option 2');
  assert.equal(tracker.setChecked(a, 'intro', true), true);
  assert.equal(tracker.setChecked(option1, 'intro', true), true);
  assert.equal(tracker.progress(a).percent, 50);
  assert.equal(tracker.progress(b).percent, 0);
  assert.equal(tracker.progress(option2).percent, 0);
  assert.equal(tracker.aggregate([a,b]).percent, 25);
  assert.equal(tracker.setActiveTerm(2), true);
  assert.equal(tracker.setActiveTerm(9), false);
  const next = new StudyTracker(storage);
  assert.equal(next.activeTerm, 2);
  assert.equal(next.progress(a).percent, 50);
  assert.equal(next.setChecked(a, 'functions', true), true);
  assert.equal(next.progress(a).complete, true);
  assert.equal(next.setChecked(a, 'intro', false), true);
  assert.equal(next.progress(a).percent, 50);
  assert.equal(next.setChecked(a, 'missing', true), false);
});

test('custom topic creation, completion, reset, removal and validation', () => {
  const tracker = new StudyTracker(memoryStorage());
  const course = example(1, 'CSE-1121', 'Programming', true);
  assert.equal(tracker.progress(course).complete, false);
  assert.equal(tracker.add(course, '   ', 'Final'), false);
  assert.equal(tracker.add(course, 'x'.repeat(161), 'Final'), false);
  assert.equal(tracker.add(course, ' Lecturer practice ', 'Final'), true);
  const [topic] = tracker.checklist(course);
  assert.equal(topic.title, 'Lecturer practice');
  assert.equal(topic.custom, true);
  assert.equal(tracker.setChecked(course, topic.id, true), true);
  assert.equal(tracker.progress(course).complete, true);
  assert.equal(tracker.reset(course), true);
  assert.equal(tracker.checklist(course).length, 1);
  assert.equal(tracker.progress(course).percent, 0);
  assert.equal(tracker.remove(course, topic.id), true);
  assert.equal(tracker.progress(course).total, 0);
  assert.equal(tracker.remove(example(), 'intro'), false);
});

test('corrupt local state and storage denial do not crash the application', () => {
  const denied = new StudyTracker({
    getItem() { throw new Error('Denied'); },
    setItem() { throw new Error('Denied'); },
  });
  assert.equal(denied.progress(example()).percent, 0);
  assert.equal(denied.setChecked(example(), 'intro', true), false);
  assert.equal(denied.setActiveTerm(2), false);
  const corrupt = new StudyTracker({ getItem: () => 'not JSON', setItem() {} });
  assert.equal(corrupt.progress(example()).percent, 0);
  assert.equal(corrupt.activeTerm, 1);
});

test('topic IDs are stable across title updates and duplicate IDs are rejected', () => {
  const tracker = new StudyTracker(memoryStorage());
  const course = example();
  tracker.setChecked(course, 'intro', true);
  const renamed = new Course(1, { code: course.code, title: course.title, notes: [], youtube: [], topics: [{ id: 'intro', title: 'Renamed' }] });
  assert.equal(tracker.progress(renamed).complete, true);
  assert.throws(() => new Course(1, { code: course.code, title: course.title, notes: [], youtube: [], topics: [
    { id: 'intro', title: 'First' }, { id: 'intro', title: 'Duplicate' },
  ] }), /duplicate/);
});
