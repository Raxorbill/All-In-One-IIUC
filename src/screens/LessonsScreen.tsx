import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  FileText,
  GraduationCap,
  Layers,
  SearchX,
  Youtube,
} from 'lucide-react';
import { ProgressBar, TrackerShortcut } from './StudyTrackerScreen';
import { semesterLabel, type Course, type Resource, type Term } from '../models/catalog';
import { useStore } from '../services/store';
import type { Route } from '../types/navigation';
import {
  EmptyState,
  Feed,
  Heading,
  LinkCard,
  Panel,
  SectionHeader,
  SubPageHeader,
} from '../components/Common';

export function LessonsScreen({ onNavigate }: { onNavigate: (route: Route) => void }) {
  const { data } = useStore();

  return (
    <Feed>
      <Heading className="text-[28px]">Lessons</Heading>
      <p className="mt-1.5 text-[14px] text-[var(--ink-muted)]">
        Computer Science &amp; Engineering
      </p>

      <div className="mt-3.5">
        <TrackerShortcut onClick={() => onNavigate({ name: 'studyTracker' })} />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 min-[300px]:grid-cols-2 min-[650px]:grid-cols-4">
        {data.terms.map((t) => (
          <Panel key={t.number} onClick={() => onNavigate({ name: 'term', term: t })}>
            <div className="flex items-center justify-between">
              <Heading className="text-[25px] text-[var(--primary)]">0{t.number}</Heading>
              <ArrowUpRight className="h-[18px] w-[18px] text-[var(--ink)]" />
            </div>
            <Heading className="mt-[18px] text-[15px]">{semesterLabel(t.number)}</Heading>
            <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
              {t.courses.length} courses
            </p>
          </Panel>
        ))}
      </div>

      <SectionHeader title="Study resources" />
      {[...data.syllabus, ...data.extras].map((r) => (
        <LinkCard key={r.url} resource={r} />
      ))}
    </Feed>
  );
}

export function TermScreen({
  term,
  onBack,
  onNavigate,
}: {
  term: Term;
  onBack: () => void;
  onNavigate: (route: Route) => void;
}) {
  return (
    <div>
      <SubPageHeader title={semesterLabel(term.number)} onBack={onBack} />
      <Feed>
        {term.number === 8 && (
          <p className="mb-3 text-[14px] text-[var(--ink-muted)]">
            Option slots follow the curriculum overview. Check your registration for elective
            titles.
          </p>
        )}
        {term.courses.map((course, idx) => (
          <CourseRow
            key={`${course.code}-${course.title}-${idx}`}
            course={course}
            onClick={() => onNavigate({ name: 'course', course })}
          />
        ))}
        {(term.extras.length > 0 || term.syllabus.length > 0) && (
          <>
            <SectionHeader title="Semester resources" />
            {[...term.syllabus, ...term.extras].map((r) => (
              <LinkCard key={r.url} resource={r} />
            ))}
          </>
        )}
      </Feed>
    </div>
  );
}

export function CourseRow({ course, onClick }: { course: Course; onClick: () => void }) {
  const { tracker } = useStore();
  const parts: string[] = [];
  if (course.notes.length > 0) {
    parts.push(`${course.notes.length} ${course.notes.length === 1 ? 'note' : 'notes'}`);
  }
  if (course.sheets.length > 0) {
    parts.push(`${course.sheets.length} ${course.sheets.length === 1 ? 'sheet' : 'sheets'}`);
  }
  if (course.videos.length > 0) {
    parts.push(`${course.videos.length} ${course.videos.length === 1 ? 'video' : 'videos'}`);
  }

  return (
    <div className="mb-2.5">
      <Panel onClick={onClick}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="text-[12px] font-extrabold text-[var(--primary)]">{course.code}</div>
            <Heading className="mt-1.5 break-words [overflow-wrap:anywhere] text-[16px]">
              {course.title}
            </Heading>
            {parts.length > 0 && (
              <p className="mt-1 text-[12px] font-medium text-[var(--ink-muted)]">
                {parts.join(' • ')}
              </p>
            )}
            <div className="mt-2.5"><ProgressBar progress={tracker.progress(course)} compact /></div>
          </div>
          {course.credits && (
            <span className="shrink-0 rounded-[9px] bg-[var(--primary-container)] px-2 py-2 text-[12px] font-bold text-[var(--primary)]">
              {course.credits} cr
            </span>
          )}
        </div>
      </Panel>
    </div>
  );
}

function groupBySection(items: Resource[]): Array<{ name: string; items: Resource[] }> {
  const order: string[] = [];
  const map = new Map<string, Resource[]>();
  for (const item of items) {
    const key = item.section || 'General';
    if (!map.has(key)) {
      order.push(key);
      map.set(key, []);
    }
    map.get(key)!.push(item);
  }
  return order.map((name) => ({ name, items: map.get(name)! }));
}

function SectionedList({
  items,
  emptyTitle,
  emptyHint,
  emptyIcon,
}: {
  items: Resource[];
  emptyTitle: string;
  emptyHint: string;
  emptyIcon: React.ReactNode;
}) {
  const groups = useMemo(() => groupBySection(items), [items]);
  const [filter, setFilter] = useState<string>('All');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    // Keep long resource tabs calm by expanding only the first two groups initially
    if (items.length <= 10 || groups.length <= 2) return new Set();
    return new Set(groups.slice(2).map((g) => g.name));
  });

  if (items.length === 0) {
    return <EmptyState title={emptyTitle} hint={emptyHint} icon={emptyIcon} />;
  }

  const toggleGroup = (name: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const visibleGroups =
    filter === 'All' ? groups : groups.filter((g) => g.name === filter);

  return (
    <div>
      {groups.length > 1 && (
        <div className="no-scrollbar -mx-[18px] mb-3.5 flex gap-2 overflow-x-auto px-[18px] pb-1">
          {['All', ...groups.map((g) => g.name)].map((name) => {
            const active = filter === name;
            const count =
              name === 'All'
                ? items.length
                : groups.find((g) => g.name === name)?.items.length ?? 0;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setFilter(name)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white dark:text-[#003716]'
                    : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--primary)]/50'
                }`}
              >
                {name} ({count})
              </button>
            );
          })}
        </div>
      )}

      {visibleGroups.map((group, idx) => {
        const showHeader = groups.length > 1;
        const isClosed = showHeader && filter === 'All' && collapsed.has(group.name);
        return (
          <div key={group.name} className={idx > 0 ? 'mt-3' : ''}>
            {showHeader && (
              <button
                type="button"
                aria-expanded={!isClosed}
                onClick={() => toggleGroup(group.name)}
                className="mb-2 flex w-full items-center justify-between gap-2 rounded-xl px-1 py-1 text-left transition hover:bg-[var(--primary-container)]/40"
              >
                <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {group.name} ({group.items.length})
                </span>
                <span className="text-[11px] font-semibold text-[var(--primary)]">
                  {isClosed ? 'Show' : 'Hide'}
                </span>
              </button>
            )}
            {!isClosed && group.items.map((r) => <LinkCard key={r.url} resource={r} />)}
          </div>
        );
      })}
    </div>
  );
}

const COURSE_TABS = ['Notes', 'Sheets', 'Videos', 'Syllabus'] as const;

export function CourseScreen({ course, onBack, onNavigate }: { course: Course; onBack: () => void; onNavigate: (route: Route) => void }) {
  const { data, tracker } = useStore();
  const [tab, setTab] = useState<0 | 1 | 2 | 3>(0);

  const syllabusLinks = useMemo(
    () => [...course.outlines, ...data.terms[course.term - 1].syllabus, ...data.syllabus],
    [data, course.term, course.outlines],
  );

  const tabCounts = [
    course.notes.length,
    course.sheets.length,
    course.videos.length,
    syllabusLinks.length,
  ];

  return (
    <div className="flex flex-col">
      <SubPageHeader title={course.code} onBack={onBack} />
      <div className="px-[18px] pt-1.5 pb-[14px]">
        <Heading className="break-words [overflow-wrap:anywhere] text-[21px]">
          {course.title}
        </Heading>
      </div>
      <div className="grid grid-cols-4 border-b border-[var(--outline)]">
        {COURSE_TABS.map((label, idx) => {
          const active = tab === idx;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setTab(idx as 0 | 1 | 2 | 3)}
              className={`relative py-3 text-[12.5px] font-semibold transition ${
                active ? 'text-[var(--primary)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              <span>{label}</span>
              {tabCounts[idx] > 0 && (
                <span className="ml-1 text-[11px] opacity-75">{tabCounts[idx]}</span>
              )}
              {active && (
                <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[var(--primary)]" />
              )}
            </button>
          );
        })}
      </div>

      <Feed>
        {tab === 0 && (
          <SectionedList
            key="notes"
            items={course.notes}
            emptyTitle="No notes yet"
            emptyHint="Hand notes, reference books, and past questions will appear here when added."
            emptyIcon={<FileText className="h-5 w-5" />}
          />
        )}

        {tab === 1 && (
          <SectionedList
            key="sheets"
            items={course.sheets}
            emptyTitle="No lecture sheets yet"
            emptyHint="Midterm, final, and lab lecture sheets will appear here when added."
            emptyIcon={<Layers className="h-5 w-5" />}
          />
        )}

        {tab === 2 && (
          <SectionedList
            key="videos"
            items={course.videos}
            emptyTitle="Lectures coming soon"
            emptyHint={`Videos and playlists for ${course.code} will appear here.`}
            emptyIcon={<Youtube className="h-5 w-5" />}
          />
        )}

        {tab === 3 && <>
          <div className="mb-3">
            <Panel onClick={() => onNavigate({ name: 'courseTracker', course })}>
              <div className="mb-2 flex items-center justify-between">
                <Heading className="text-[17px]">Study tracker</Heading>
                <ChevronRight size={18} className="text-[var(--primary)]" />
              </div>
              <ProgressBar progress={tracker.progress(course)} compact />
            </Panel>
          </div>
          {syllabusLinks.map((r) => <LinkCard key={r.url} resource={r} />)}
        </>}
      </Feed>
    </div>
  );
}

function cleanQuery(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function FinderScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (route: Route) => void;
}) {
  const { data, allResources } = useStore();
  const [query, setQuery] = useState('');

  const q = cleanQuery(query);
  const { terms, courses, links } = useMemo(() => {
    if (!q) {
      return { terms: [], courses: [], links: [] };
    }
    const matches = (text: string) => cleanQuery(text).includes(q);
    return {
      terms: data.terms.filter((s) => matches(`${semesterLabel(s.number)} semester ${s.number}`)),
      courses: data.courses.filter((c) => matches(`${c.code} ${c.title}`)),
      links: Array.from(allResources.values())
        .filter((r) => matches(`${r.title} ${r.group} ${r.description} ${r.section} ${r.type}`))
        .slice(0, 40),
    };
  }, [data, allResources, q]);

  return (
    <div>
      <SubPageHeader
        onBack={onBack}
        titleNode={
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search everything"
            className="w-full bg-transparent text-[16px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
        }
      />
      <Feed>
        {!q ? (
          <p className="text-[14px] text-[var(--ink-muted)]">
            Try a course code, semester, lecture or portal.
          </p>
        ) : terms.length === 0 && courses.length === 0 && links.length === 0 ? (
          <EmptyState
            title="No matches"
            hint="Try fewer words or a course code."
            icon={<SearchX className="h-5 w-5" />}
          />
        ) : (
          <>
            {terms.map((t) => (
              <button
                key={t.number}
                type="button"
                onClick={() => onNavigate({ name: 'term', term: t })}
                className="mb-1 flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left transition hover:bg-[var(--primary-container)]/50"
              >
                <GraduationCap className="h-5 w-5 text-[var(--ink-muted)]" />
                <span className="text-[15px] font-medium text-[var(--ink)]">
                  {semesterLabel(t.number)}
                </span>
              </button>
            ))}

            {links.length > 0 && (
              <>
                <SectionHeader title="Resources & apps" />
                {links.map((r) => (
                  <LinkCard key={r.url} resource={r} />
                ))}
              </>
            )}

            {courses.length > 0 && (
              <>
                <SectionHeader title="Courses" />
                {courses.map((c, idx) => (
                  <CourseRow
                    key={`${c.code}-${c.title}-${idx}`}
                    course={c}
                    onClick={() => onNavigate({ name: 'course', course: c })}
                  />
                ))}
              </>
            )}
          </>
        )}
      </Feed>
    </div>
  );
}
