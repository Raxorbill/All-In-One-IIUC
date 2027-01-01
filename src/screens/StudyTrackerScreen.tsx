import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  EmptyState,
  Feed,
  Heading,
  LinkCard,
  Modal,
  Panel,
  SectionHeader,
  SubPageHeader,
} from '../components/Common';
import { semesterLabel, type Course } from '../models/catalog';
import type { StudyProgress } from '../models/studyTopic';
import { useStore } from '../services/store';
import type { Route } from '../types/navigation';

export function ProgressBar({
  progress,
  compact = false,
}: {
  progress: StudyProgress;
  compact?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-medium text-[var(--ink-muted)]">
          {progress.total ? `${progress.done} of ${progress.total} topics` : 'No topics yet'}
        </span>
        {progress.total > 0 && (
          <span
            className={`font-heading tabular-nums font-extrabold text-[var(--primary)] ${
              compact ? 'text-[13px]' : 'text-[28px] leading-none'
            }`}
          >
            {progress.percent}%
          </span>
        )}
      </div>
      <div
        className={`mt-1.5 overflow-hidden rounded-full bg-[var(--outline)] ${
          compact ? 'h-[6px]' : 'h-2.5'
        }`}
        role="progressbar"
        aria-label="Syllabus checklist progress"
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={
          progress.total ? `${progress.done} of ${progress.total} topics` : 'No topics yet'
        }
      >
        <div
          className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      {!compact && (
        <p className="mt-2.5 flex items-center gap-2 text-[13px] font-semibold text-[var(--ink)]">
          {progress.complete ? (
            <CheckCircle2 size={17} className="shrink-0 text-[var(--primary)]" />
          ) : (
            <ListChecks size={17} className="shrink-0 text-[var(--primary)]" />
          )}
          <span>{progress.status}</span>
        </p>
      )}
    </div>
  );
}

export function TrackerShortcut({
  onClick,
  summary = false,
}: {
  onClick: () => void;
  summary?: boolean;
}) {
  const { data, tracker } = useStore();
  const term = data.terms.find((t) => t.number === tracker.activeTerm) ?? data.terms[0];
  const agg = tracker.aggregate(term.courses);

  return (
    <Panel onClick={onClick}>
      <div className="flex items-center gap-3">
        <Badge icon={<ClipboardList size={21} />} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <Heading className="text-[16px]">Study tracker</Heading>
            {summary && (
              <span className="shrink-0 rounded-full bg-[var(--primary-container)] px-2 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                {semesterLabel(term.number)}
              </span>
            )}
          </div>
          {summary ? (
            <div className="mt-1.5">
              <ProgressBar progress={agg} compact />
            </div>
          ) : (
            <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
              Check off syllabus topics &amp; track progress
            </p>
          )}
        </div>
        <ChevronRight size={18} className="shrink-0 text-[var(--ink-muted)]" />
      </div>
    </Panel>
  );
}

type CourseFilter = 'all' | 'active' | 'todo' | 'done';

const SHORT_TERM = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'] as const;

export function StudyTrackerScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (r: Route) => void;
}) {
  const { data, tracker, updateTracker } = useStore();
  const [courseFilter, setCourseFilter] = useState<CourseFilter>('all');

  const term = data.terms.find((t) => t.number === tracker.activeTerm) ?? data.terms[0];
  const aggregate = tracker.aggregate(term.courses);
  const rows = term.courses.map((course) => ({
    course,
    progress: tracker.progress(course),
  }));

  const completedCourses = rows.filter((r) => r.progress.complete).length;
  const activeCourses = rows.filter(
    (r) => r.progress.done > 0 && !r.progress.complete,
  ).length;
  const notStartedCourses = rows.filter(
    (r) => r.progress.total > 0 && r.progress.done === 0,
  ).length;
  const missingCourses = rows.filter((r) => !r.progress.total).length;
  const remainingTopics = Math.max(0, aggregate.total - aggregate.done);

  const visibleRows = rows.filter(({ progress }) => {
    if (courseFilter === 'done') return progress.complete;
    if (courseFilter === 'active') return progress.done > 0 && !progress.complete;
    if (courseFilter === 'todo') return progress.done === 0;
    return true;
  });

  const filters: Array<{ id: CourseFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: rows.length },
    { id: 'active', label: 'In progress', count: activeCourses },
    { id: 'todo', label: 'Not started', count: notStartedCourses + missingCourses },
    { id: 'done', label: 'Done', count: completedCourses },
  ];

  return (
    <div>
      <SubPageHeader title="Study tracker" onBack={onBack} />
      <Feed>
        {/* One-tap horizontal semester switcher */}
        <div className="no-scrollbar -mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-1">
          {data.terms.map((t) => {
            const active = t.number === term.number;
            const termAgg = tracker.aggregate(t.courses);
            return (
              <button
                key={t.number}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  updateTracker(() => tracker.setActiveTerm(t.number));
                  setCourseFilter('all');
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-bold transition ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                    : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--primary)]/50 hover:text-[var(--ink)]'
                }`}
              >
                <span>{SHORT_TERM[t.number] ?? `${t.number}th`}</span>
                {termAgg.total > 0 && (
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      active ? 'opacity-90' : 'opacity-70'
                    }`}
                  >
                    {termAgg.percent}%
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Semester summary hero card */}
        <div className="mt-4">
          <Panel>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--primary)]">
                  {semesterLabel(term.number)}
                </div>
                <Heading className="mt-1 text-[20px]">Semester progress</Heading>
              </div>
              {aggregate.complete && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--primary-container)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)]">
                  <CheckCircle2 size={13} />
                  <span>Done</span>
                </span>
              )}
            </div>

            <div className="mt-3">
              <ProgressBar progress={aggregate} />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-[12px] bg-[var(--bg)] px-2.5 py-2 text-center">
                <div className="font-heading text-[18px] font-extrabold tabular-nums text-[var(--primary)]">
                  {completedCourses}
                </div>
                <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  Completed
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg)] px-2.5 py-2 text-center">
                <div className="font-heading text-[18px] font-extrabold tabular-nums text-[var(--ink)]">
                  {activeCourses}
                </div>
                <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  In progress
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--bg)] px-2.5 py-2 text-center">
                <div className="font-heading text-[18px] font-extrabold tabular-nums text-[var(--ink)]">
                  {remainingTopics}
                </div>
                <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  Topics left
                </div>
              </div>
            </div>

            {missingCourses > 0 && (
              <p className="mt-3 rounded-xl bg-[var(--primary-container)]/70 px-3 py-2 text-[12px] text-[var(--ink)]">
                {missingCourses} {missingCourses === 1 ? 'course has' : 'courses have'} no
                pre-listed syllabus topics yet. Open it to add custom topics.
              </p>
            )}
            <p className="mt-2.5 text-[11.5px] text-[var(--ink-muted)]">
              Self-checked syllabus topics • Saved only on this device
            </p>
          </Panel>
        </div>

        <SectionHeader title="Courses" />

        {/* Quick course status filter chips */}
        <div className="no-scrollbar -mx-[18px] mb-3 flex gap-2 overflow-x-auto px-[18px] pb-1">
          {filters.map((f) => {
            const active = courseFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCourseFilter(f.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary-container)] text-[var(--primary)]'
                    : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--primary)]/50'
                }`}
              >
                {f.label} ({f.count})
              </button>
            );
          })}
        </div>

        {visibleRows.length === 0 ? (
          <EmptyState
            title="No courses in this filter"
            hint="Switch back to All to see every course in this semester."
            icon={<BookOpen size={20} />}
          />
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {visibleRows.map(({ course, progress }) => {
              const badgeText = !progress.total
                ? 'Empty'
                : progress.complete
                  ? 'Done'
                  : progress.done > 0
                    ? `${progress.total - progress.done} left`
                    : 'Start';

              return (
                <Panel
                  key={course.trackerId}
                  onClick={() => onNavigate({ name: 'courseTracker', course })}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-extrabold text-[var(--primary)]">
                      {course.code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        progress.complete
                          ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                          : progress.done > 0
                            ? 'bg-[var(--primary-container)] text-[var(--primary)]'
                            : 'bg-[var(--bg)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {badgeText}
                    </span>
                  </div>
                  <Heading className="mb-3 mt-1.5 break-words [overflow-wrap:anywhere] text-[16px] leading-snug">
                    {course.title}
                  </Heading>
                  <ProgressBar progress={progress} compact />
                </Panel>
              );
            })}
          </div>
        )}
      </Feed>
    </div>
  );
}

type TopicStatusFilter = 'all' | 'remaining' | 'done';

export function CourseTrackerScreen({
  course: routeCourse,
  onBack,
  onNavigate,
}: {
  course: Course;
  onBack: () => void;
  onNavigate?: (route: Route) => void;
}) {
  const { data, tracker, updateTracker } = useStore();
  const course = data.courses.find((c) => c.trackerId === routeCourse.trackerId) ?? routeCourse;
  const progress = tracker.progress(course);
  const topics = tracker.checklist(course);
  const groups = useMemo(
    () => [...new Set(topics.map((t) => t.section))],
    [topics],
  );

  const [statusFilter, setStatusFilter] = useState<TopicStatusFilter>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    if (topics.length <= 12 || groups.length <= 1) return new Set();
    const firstOpen =
      groups.find((g) => topics.some((t) => t.section === g && !t.checked)) ?? groups[0];
    return new Set(groups.filter((g) => g !== firstOpen));
  });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [section, setSection] = useState('Course topics');
  const [confirmation, setConfirmation] = useState<
    null | { kind: 'reset' } | { kind: 'delete'; id: string; title: string }
  >(null);

  const fullSyllabus = data.syllabus.find((r) => r.title === 'CSE four-year syllabus');
  const remainingCount = Math.max(0, progress.total - progress.done);
  const normalizedQuery = query.trim().toLowerCase();

  const toggleCollapsed = (group: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  const openAddModal = (defaultSection?: string) => {
    setTitle('');
    setSection(
      defaultSection || (sectionFilter !== 'All' ? sectionFilter : groups[0] ?? 'Course topics'),
    );
    setAdding(true);
  };

  const toggleGroupAll = (groupTopics: typeof topics) => {
    const allChecked = groupTopics.every((t) => t.checked);
    updateTracker(() => {
      let ok = true;
      for (const topic of groupTopics) {
        if (topic.checked === allChecked) {
          if (!tracker.setChecked(course, topic.id, !allChecked)) {
            ok = false;
            break;
          }
        }
      }
      return ok;
    });
  };

  const visibleGroups = sectionFilter === 'All' ? groups : groups.filter((g) => g === sectionFilter);
  const anyVisibleTopic = visibleGroups.some((group) =>
    topics.some(
      (t) =>
        t.section === group &&
        (statusFilter === 'all' || (statusFilter === 'done' ? t.checked : !t.checked)) &&
        (!normalizedQuery || t.title.toLowerCase().includes(normalizedQuery)),
    ),
  );

  const fieldClass =
    'mt-1.5 w-full rounded-xl border border-[var(--outline)] bg-[var(--surface)] px-3 py-2.5 text-[15px] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]';
  const primaryButton =
    'rounded-xl bg-[var(--primary)] px-4 py-2.5 text-[14px] font-bold text-[var(--on-primary)] transition hover:opacity-90 disabled:opacity-50';
  const secondaryButton =
    'rounded-xl border border-[var(--outline)] px-4 py-2.5 text-[14px] font-semibold text-[var(--ink)] transition hover:bg-[var(--primary-container)]/50';

  const sectionOptions = [
    ...new Set([
      'Course topics',
      'Midterm',
      'Final',
      ...groups,
    ]),
  ];

  return (
    <div>
      <SubPageHeader
        onBack={onBack}
        titleNode={
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading truncate text-[20px] font-extrabold">{course.code}</h1>
            <button
              type="button"
              aria-label="Reset course progress"
              title="Reset progress"
              disabled={progress.done === 0}
              onClick={() => setConfirmation({ kind: 'reset' })}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--primary)] transition hover:bg-[var(--primary-container)] disabled:opacity-30"
            >
              <RotateCcw size={19} />
            </button>
          </div>
        }
      />

      <Feed>
        <Heading className="break-words [overflow-wrap:anywhere] text-[22px] leading-snug">
          {course.title}
        </Heading>
        <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
          Take it one topic at a time — check items off as you finish them.
        </p>

        {/* Course progress overview */}
        <div className="mt-3.5">
          <Panel>
            <ProgressBar progress={progress} />

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddModal()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--on-primary)] transition hover:opacity-90"
              >
                <Plus size={15} />
                <span>Add topic</span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'course', course })}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--outline)] bg-[var(--bg)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--ink)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                >
                  <BookOpen size={14} />
                  <span>Notes &amp; sheets</span>
                </button>
              )}
            </div>

            {course.topicSourcePage !== null && (
              <p className="mt-3 text-[12px] text-[var(--ink-muted)]">
                Source: CSE four-year syllabus (p. {course.topicSourcePage})
              </p>
            )}
            {course.topicSourceNote && (
              <p className="mt-1 text-[12px] text-[var(--ink-muted)]">{course.topicSourceNote}</p>
            )}
            {course.topics.length === 0 && (
              <p className="mt-2 text-[12.5px] text-[var(--ink-muted)]">
                No verified syllabus table yet — add topics from your lecturer.
              </p>
            )}
          </Panel>
        </div>

        {topics.length > 0 && (
          <div className="mt-5 space-y-2.5">
            {/* Search bar for longer courses */}
            {topics.length > 8 && (
              <Panel paddingClass="px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Search size={16} className="shrink-0 text-[var(--primary)]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Find among ${topics.length} topics…`}
                    className="w-full bg-transparent text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                </div>
              </Panel>
            )}

            {/* Status filter row */}
            <div className="no-scrollbar -mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-0.5">
              {(
                [
                  ['all', 'All', progress.total],
                  ['remaining', 'Remaining', remainingCount],
                  ['done', 'Done', progress.done],
                ] as const
              ).map(([id, label, count]) => {
                const active = statusFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(id)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--primary)]/50'
                    }`}
                  >
                    {label} ({count})
                  </button>
                );
              })}

              {groups.length > 1 && (
                <>
                  <span className="mx-0.5 self-center text-[var(--outline)]">|</span>
                  {['All', ...groups].map((name) => {
                    const active = sectionFilter === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSectionFilter(name)}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary-container)] text-[var(--primary)]'
                            : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--primary)]/50'
                        }`}
                      >
                        {name === 'All' ? 'All sections' : name}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* Empty states */}
        {!topics.length && (
          <EmptyState
            title="Start your checklist"
            hint="Tap Add topic above to add items from your course syllabus."
            icon={<BookOpen size={21} />}
          />
        )}

        {topics.length > 0 && !anyVisibleTopic && (
          <EmptyState
            title={statusFilter === 'remaining' && progress.complete ? 'All caught up!' : 'No matching topics'}
            hint={
              statusFilter === 'remaining' && progress.complete
                ? 'Every listed topic is checked. Great work — review past questions next.'
                : 'Try clearing your search or switching filters.'
            }
            icon={<CheckCircle2 size={21} />}
          />
        )}

        {/* Collapsible grouped checklists */}
        <div className="mt-4 space-y-3">
          {visibleGroups.map((group) => {
            const groupAll = topics.filter((t) => t.section === group);
            const visible = groupAll.filter(
              (t) =>
                (statusFilter === 'all' || (statusFilter === 'done' ? t.checked : !t.checked)) &&
                (!normalizedQuery || t.title.toLowerCase().includes(normalizedQuery)),
            );
            if (!visible.length) return null;

            const doneInGroup = groupAll.filter((t) => t.checked).length;
            const allChecked = doneInGroup === groupAll.length && groupAll.length > 0;
            const pct = groupAll.length ? Math.round((doneInGroup / groupAll.length) * 100) : 0;
            const isCollapsed =
              collapsed.has(group) && !normalizedQuery && sectionFilter === 'All';

            return (
              <Panel key={group} paddingClass="p-0">
                <div className="flex items-center gap-2 px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => toggleCollapsed(group)}
                    aria-expanded={!isCollapsed}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary-container)] text-[var(--primary)]">
                      {isCollapsed ? (
                        <ChevronRight size={15} />
                      ) : (
                        <ChevronDown size={15} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-heading truncate text-[15px] font-extrabold text-[var(--ink)]">
                          {group}
                        </span>
                        <span className="shrink-0 text-[12px] font-bold tabular-nums text-[var(--primary)]">
                          {doneInGroup}/{groupAll.length}
                        </span>
                      </div>
                      <div className="mt-1 h-[4px] overflow-hidden rounded-full bg-[var(--outline)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleGroupAll(groupAll)}
                    className="shrink-0 rounded-full border border-[var(--outline)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-muted)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                  >
                    {allChecked ? 'Uncheck' : 'Mark all'}
                  </button>
                </div>

                {!isCollapsed && (
                  <div className="border-t border-[var(--outline)]">
                    {visible.map((topic) => (
                      <div
                        key={topic.id}
                        className="flex items-center border-b border-[var(--outline)] last:border-b-0"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 px-3.5 py-3 transition hover:bg-[var(--primary-container)]/35">
                          <input
                            type="checkbox"
                            checked={topic.checked}
                            onChange={(e) =>
                              updateTracker(() =>
                                tracker.setChecked(course, topic.id, e.target.checked),
                              )
                            }
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${
                              topic.checked
                                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                : 'border-[var(--outline)] bg-[var(--surface)]'
                            }`}
                          >
                            {topic.checked && <Check size={13} strokeWidth={3} />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <span
                              className={`block break-words [overflow-wrap:anywhere] text-[14px] leading-snug ${
                                topic.checked
                                  ? 'text-[var(--ink-muted)] line-through'
                                  : 'font-medium text-[var(--ink)]'
                              }`}
                            >
                              {topic.title}
                            </span>
                            {topic.custom && (
                              <span className="mt-0.5 inline-block text-[11px] font-semibold text-[var(--primary)]">
                                Custom topic
                              </span>
                            )}
                          </div>
                        </label>
                        {topic.custom && (
                          <button
                            aria-label={`Delete ${topic.title}`}
                            type="button"
                            onClick={() =>
                              setConfirmation({
                                kind: 'delete',
                                id: topic.id,
                                title: topic.title,
                              })
                            }
                            className="mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition hover:bg-[var(--primary-container)] hover:text-[var(--ink)]"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>

        {fullSyllabus && (
          <div className="mt-5">
            <LinkCard resource={fullSyllabus} />
          </div>
        )}
      </Feed>

      <Modal open={adding} title="Add a study topic" onClose={() => setAdding(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (updateTracker(() => tracker.add(course, title, section))) {
              setAdding(false);
            }
          }}
        >
          <label className="block text-[13px] font-semibold">
            Topic name
            <input
              autoFocus
              maxLength={160}
              required
              placeholder="e.g. Recursion practice problems"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="mt-4 block text-[13px] font-semibold">
            Section
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className={fieldClass}
            >
              {sectionOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setAdding(false)} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={!title.trim()} className={primaryButton}>
              Add topic
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirmation !== null}
        title={confirmation?.kind === 'delete' ? 'Delete topic?' : 'Reset this course?'}
        onClose={() => setConfirmation(null)}
      >
        <p className="text-[14px] text-[var(--ink-muted)]">
          {confirmation?.kind === 'delete'
            ? `Remove “${confirmation.title}” and its checkmark?`
            : 'Clear every checkmark for this course. Your custom topics will stay.'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmation(null)} className={secondaryButton}>
            Cancel
          </button>
          <button
            type="button"
            className={primaryButton}
            onClick={() => {
              if (!confirmation) return;
              if (
                updateTracker(() =>
                  confirmation.kind === 'reset'
                    ? tracker.reset(course)
                    : tracker.remove(course, confirmation.id),
                )
              ) {
                setConfirmation(null);
              }
            }}
          >
            {confirmation?.kind === 'delete' ? 'Delete' : 'Reset'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
