export interface StudyTopic {
  id: string;
  title: string;
  section: string;
  custom?: boolean;
}

export function parseStudyTopics(raw: unknown): StudyTopic[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid topic list');
  const seen = new Set<string>();
  return raw.map((value) => {
    if (!value || typeof value !== 'object' ||
        typeof value.id !== 'string' || !value.id.trim() || seen.has(value.id) ||
        typeof value.title !== 'string' || !value.title.trim() ||
        (value.section !== undefined && typeof value.section !== 'string')) {
      throw new Error('Invalid or duplicate study topic');
    }
    seen.add(value.id);
    return {
      id: value.id,
      title: value.title.trim(),
      section: value.section?.trim() || 'Course topics',
    };
  });
}

export interface StudyProgress {
  done: number;
  total: number;
  percent: number;
  complete: boolean;
  status: string;
}

export function studyProgress(done: number, total: number): StudyProgress {
  const complete = total > 0 && done === total;
  return {
    done, total, percent: total ? Math.floor(done * 100 / total) : 0, complete,
    status: !total ? 'No topics yet' : complete ? 'Checklist complete' : !done ? 'Not started' : 'In progress',
  };
}
