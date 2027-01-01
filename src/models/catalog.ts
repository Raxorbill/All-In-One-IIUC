import { parseStudyTopics, type StudyTopic } from './studyTopic.ts';

export type RawJson = Record<string, unknown>;

const ORDINALS = ['', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'] as const;

export function semesterLabel(n: number): string {
  return `${n}${ORDINALS[n] ?? 'th'} Semester`;
}

const YOUTUBE_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'youtu.be',
  'm.youtube.com',
  'music.youtube.com',
]);

export interface DriveEntry {
  id: string;
  title: string;
  kind: 'file' | 'folder';
  mime: string;
  modified: string;
  url: string;
}

export type DriveIndex = Record<string, DriveEntry[]>;

export function getDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'drive.google.com') return null;
    const match = parsed.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function getDriveFolderId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'drive.google.com') return null;
    const match = parsed.pathname.match(/^\/drive\/folders\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function getDrivePreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

export function getDriveImageUrl(fileId: string): string {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
}

export function getDriveThumbUrl(fileId: string, width = 1200): string {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`;
}

export function getDriveDirectUrl(fileId: string): string {
  return `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`;
}

export function getDriveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${fileId}`;
}

export function getDriveFolderEmbedUrl(folderId: string): string {
  return `https://drive.google.com/embeddedfolderview?id=${folderId}#list`;
}

export function formatMimeLabel(mime: string): string {
  if (mime === 'folder') return 'Folder';
  if (mime === 'application/pdf') return 'PDF';
  if (mime.includes('presentation')) return 'Slides';
  if (mime.includes('wordprocessingml') || mime === 'application/msword') return 'Doc';
  if (mime.includes('spreadsheet') || mime === 'text/csv') return 'Sheet';
  if (mime.startsWith('video/')) return 'Video';
  if (mime.startsWith('image/')) return 'Image';
  if (mime === 'text/plain') return 'Text';
  return 'File';
}

export class Resource {
  readonly title: string;
  readonly group: string;
  readonly description: string;
  readonly section: string;
  readonly icon: string;
  readonly asset: string;
  readonly type: string;
  readonly thumbnail: string;
  readonly pinned: boolean;
  readonly url: string;
  readonly uri: URL;

  constructor(raw: RawJson) {
    if (typeof raw.title !== 'string' || typeof raw.url !== 'string') {
      throw new Error('Invalid link');
    }
    this.title = raw.title;
    this.group = typeof raw.group === 'string' ? raw.group : '';
    this.description = typeof raw.description === 'string' ? raw.description : '';
    this.section = typeof raw.section === 'string' ? raw.section : '';
    this.icon = typeof raw.favicon === 'string' ? raw.favicon : '';
    this.asset = typeof raw.asset === 'string' ? raw.asset : '';
    this.type = typeof raw.type === 'string' ? raw.type : '';
    this.thumbnail = typeof raw.thumbnail === 'string' ? raw.thumbnail : '';
    this.pinned = Boolean(raw.pinned);

    let parsed: URL;
    try {
      parsed = new URL(raw.url);
    } catch {
      throw new Error('Invalid link');
    }

    if (
      this.title.trim().length === 0 ||
      parsed.protocol !== 'https:' ||
      parsed.hostname.length === 0 ||
      parsed.username.length > 0 ||
      parsed.password.length > 0
    ) {
      throw new Error('Invalid link');
    }

    this.uri = parsed;
    this.url = parsed.toString();
  }

  get app(): boolean {
    return this.group.length > 0;
  }

  get video(): boolean {
    return this.type === 'video' || this.type === 'playlist';
  }

  get driveVideo(): boolean {
    return this.type === 'drive_video';
  }

  get assetUrl(): string {
    if (!this.asset) return '';
    return this.asset.startsWith('/') ? this.asset : `/${this.asset}`;
  }

  get driveFileId(): string | null {
    return getDriveFileId(this.url);
  }

  get driveFolderId(): string | null {
    return getDriveFolderId(this.url);
  }
}

export function resourceFromDriveEntry(entry: DriveEntry): Resource {
  const mimeLabel = formatMimeLabel(entry.mime);
  const description = entry.modified ? `${mimeLabel} • ${entry.modified}` : mimeLabel;
  return new Resource({
    title: entry.title,
    url: entry.url,
    description,
  });
}

function parseLinks(rows: unknown): Resource[] {
  if (!Array.isArray(rows)) {
    throw new Error('Invalid links list');
  }
  return rows.map((entry) => new Resource(entry as RawJson));
}

export class Course {
  readonly term: number;
  readonly code: string;
  readonly title: string;
  readonly credits: string;
  readonly sheets: Resource[];
  readonly notes: Resource[];
  readonly outlines: Resource[];
  readonly videos: Resource[];
  readonly topics: StudyTopic[];
  readonly topicSourcePage: number | null;
  readonly topicSourceNote: string;
  get trackerId(): string {
    return `${this.term}:${this.code}${this.code.toLowerCase().includes('xy') ? ':' + this.title : ''}`;
  }

  constructor(term: number, raw: RawJson) {
    this.term = term;
    this.code = String(raw.code ?? '');
    this.title = String(raw.title ?? '');
    this.credits = typeof raw.credits === 'string' ? raw.credits : '';
    this.sheets = Array.isArray(raw.sheets) ? parseLinks(raw.sheets) : [];
    this.notes = parseLinks(raw.notes);
    this.outlines = Array.isArray(raw.outlines) ? parseLinks(raw.outlines) : [];
    this.videos = parseLinks(raw.youtube);
    this.topics = parseStudyTopics(raw.topics);
    this.topicSourcePage = typeof raw.topic_source_page === 'number' ? raw.topic_source_page : null;
    this.topicSourceNote = typeof raw.topic_source_note === 'string' ? raw.topic_source_note : '';

    for (const v of this.videos) {
      if (v.driveVideo) {
        if (!v.driveFileId) throw new Error('Invalid video');
        continue;
      }
      if (!v.video || !YOUTUBE_HOSTS.has(v.uri.hostname)) {
        throw new Error('Invalid video');
      }
    }
  }
}

export class Term {
  readonly number: number;
  readonly courses: Course[];
  readonly syllabus: Resource[];
  readonly extras: Resource[];

  constructor(number: number, raw: RawJson) {
    this.number = number;
    if (!Array.isArray(raw.courses)) {
      throw new Error('Invalid courses list');
    }
    this.courses = raw.courses.map((c) => new Course(number, c as RawJson));
    this.syllabus = parseLinks(raw.syllabus);
    this.extras = parseLinks(raw.resources);
  }
}

export class Catalog {
  readonly terms: Term[];
  readonly apps: Resource[];
  readonly extras: Resource[];
  readonly syllabus: Resource[];
  readonly courses: Course[];
  readonly all: Map<string, Resource>;

  static parse(raw: string): Catalog {
    return new Catalog(JSON.parse(raw) as RawJson);
  }

  private constructor(raw: RawJson) {
    this.apps = parseLinks(raw.apps);
    this.extras = parseLinks(raw.resources);
    this.syllabus = parseLinks(raw.syllabus);

    if (
      raw.version !== 1 ||
      !Array.isArray(raw.semesters) ||
      raw.semesters.length !== 8 ||
      this.apps.length === 0
    ) {
      throw new Error('Invalid catalog');
    }

    this.terms = raw.semesters.map((s, i) => new Term(i + 1, s as RawJson));
    if (this.terms.some((s) => s.courses.length === 0)) {
      throw new Error('Invalid catalog');
    }

    this.courses = this.terms.flatMap((s) => s.courses);
    this.all = new Map<string, Resource>();

    const entries: Resource[] = [
      ...this.apps,
      ...this.extras,
      ...this.syllabus,
      ...this.terms.flatMap((t) => [...t.extras, ...t.syllabus]),
      ...this.courses.flatMap((c) => [...c.sheets, ...c.notes, ...c.outlines, ...c.videos]),
    ];

    for (const r of entries) {
      this.all.set(r.url, r);
    }
  }
}
