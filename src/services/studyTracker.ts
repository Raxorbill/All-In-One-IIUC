import type { Course } from '../models/catalog.ts';
import { parseStudyTopics, studyProgress, type StudyTopic, type StudyProgress } from '../models/studyTopic.ts';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
type RecordData = { custom: StudyTopic[]; done: Set<string> };
const PREFIX = 'iiuc.study_tracker.v1.';
const TERM_KEY = PREFIX + 'activeTerm';

export class StudyTracker {
  private readonly storage: StorageLike;
  constructor(storage: StorageLike) {
    this.storage = storage;
  }

  private key(course: Course): string {
    return PREFIX + course.trackerId;
  }

  private read(course: Course): RecordData {
    try {
      const raw = this.storage.getItem(this.key(course));
      if (raw) {
        const parsed = JSON.parse(raw);
        const custom = parseStudyTopics(parsed.custom)
          .filter((t) => !course.topics.some((base) => base.id === t.id))
          .map((t) => ({ ...t, custom: true }));
        const done = new Set<string>(Array.isArray(parsed.done)
          ? parsed.done.filter((id: unknown): id is string => typeof id === 'string') : []);
        return { custom, done };
      }
    } catch {
      // Invalid or unavailable local data must not prevent catalog use.
    }
    return { custom: [], done: new Set() };
  }

  private write(course: Course, state: RecordData): boolean {
    try {
      this.storage.setItem(this.key(course), JSON.stringify({
        custom: state.custom, done: [...state.done],
      }));
      return true;
    } catch {
      return false;
    }
  }

  get activeTerm(): number {
    try {
      const term = Number(this.storage.getItem(TERM_KEY));
      return Number.isInteger(term) && term >= 1 && term <= 8 ? term : 1;
    } catch {
      return 1;
    }
  }

  setActiveTerm(term: number): boolean {
    if (!Number.isInteger(term) || term < 1 || term > 8) return false;
    try {
      this.storage.setItem(TERM_KEY, String(term));
      return true;
    } catch {
      return false;
    }
  }

  checklist(course: Course) {
    const { custom, done } = this.read(course);
    return [...course.topics, ...custom].map((topic) => ({
      ...topic, checked: done.has(topic.id),
    }));
  }

  progress(course: Course): StudyProgress {
    const topics = this.checklist(course);
    return studyProgress(topics.filter((topic) => topic.checked).length, topics.length);
  }

  aggregate(courses: readonly Course[]): StudyProgress {
    let done = 0, total = 0;
    for (const course of courses) {
      const p = this.progress(course);
      done += p.done;
      total += p.total;
    }
    return studyProgress(done, total);
  }

  setChecked(course: Course, id: string, checked: boolean): boolean {
    const state = this.read(course);
    if (![...course.topics, ...state.custom].some((t) => t.id === id)) return false;
    if (checked) state.done.add(id);
    else state.done.delete(id);
    return this.write(course, state);
  }

  add(course: Course, title: string, section: string): boolean {
    title = title.trim();
    if (!title || title.length > 160) return false;
    const state = this.read(course);
    let id = 'custom-' + Date.now().toString(36);
    while ([...course.topics, ...state.custom].some((t) => t.id === id)) id += '-1';
    state.custom.push({ id, title, section: section.trim() || 'Course topics', custom: true });
    return this.write(course, state);
  }

  remove(course: Course, id: string): boolean {
    const state = this.read(course);
    if (!state.custom.some((t) => t.id === id)) return false;
    state.custom = state.custom.filter((t) => t.id !== id);
    state.done.delete(id);
    return this.write(course, state);
  }

  reset(course: Course): boolean {
    const state = this.read(course);
    state.done.clear();
    return this.write(course, state);
  }
}
