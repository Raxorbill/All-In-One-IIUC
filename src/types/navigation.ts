import type { Course, Resource, Term } from '../models/catalog';

export type TabIndex = 0 | 1 | 2 | 3;

export type GameMode = 'ai' | 'local';
export type Difficulty = 'easy' | 'medium' | 'hard';

export type Route =
  | { name: 'settings' }
  | { name: 'studyTracker' }
  | { name: 'courseTracker'; course: Course }
  | { name: 'bookmarks' }
  | { name: 'finder' }
  | { name: 'term'; term: Term }
  | { name: 'course'; course: Course }
  | { name: 'folder'; folderId: string; title: string; url: string }
  | { name: 'viewer'; resource: Resource; fileId: string }
  | {
      name: 'match';
      game: 0 | 1 | 2;
      playerName: string;
      mode: GameMode;
      difficulty: Difficulty;
    };
