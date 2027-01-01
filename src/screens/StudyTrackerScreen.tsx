import { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronRight, ClipboardList, ListChecks, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Badge, EmptyState, Feed, Heading, LinkCard, Modal, Panel, SectionHeader, SubPageHeader } from '../components/Common';
import { semesterLabel, type Course } from '../models/catalog';
import type { StudyProgress } from '../models/studyTopic';
import { useStore } from '../services/store';
import type { Route } from '../types/navigation';

export function ProgressBar({ progress, compact = false }: { progress: StudyProgress; compact?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-[var(--ink-muted)]">{progress.total ? `${progress.done} of ${progress.total} topics` : 'No checklist yet'}</span>
        {progress.total > 0 && <span className={`font-heading font-extrabold text-[var(--primary)] ${compact ? 'text-[14px]' : 'text-[28px]'}`}>{progress.percent}%</span>}
      </div>
      <div
        className={`mt-2 overflow-hidden rounded-full bg-[var(--outline)] ${compact ? 'h-[6px]' : 'h-2.5'}`}
        role="progressbar"
        aria-label="Syllabus checklist progress"
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={progress.total ? `${progress.done} of ${progress.total} topics` : 'No topics yet'}
      >
        <div className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress.percent}%` }} />
      </div>
      {!compact && (
        <p className="mt-3 flex items-center gap-2 text-[14px] font-semibold">
          {progress.complete ? <CheckCircle2 size={18} className="shrink-0 text-[var(--primary)]" /> : <ListChecks size={18} className="shrink-0 text-[var(--primary)]" />}
          {progress.status}
        </p>
      )}
    </div>
  );
}

export function TrackerShortcut({ onClick, summary = false }: { onClick: () => void; summary?: boolean }) {
  const { data, tracker } = useStore();
  const term = data.terms.find((t) => t.number === tracker.activeTerm) ?? data.terms[0];
  return (
    <Panel onClick={onClick}>
      <div className="flex items-center gap-3">
        <Badge icon={<ClipboardList size={22} />} />
        <div className="min-w-0 flex-1">
          <Heading className="text-[16px]">Study tracker</Heading>
          {summary ? <div className="mt-1.5">
            <p className="mb-1 text-[12px] text-[var(--ink-muted)]">{semesterLabel(term.number)} · Listed topics</p>
            <ProgressBar progress={tracker.aggregate(term.courses)} compact />
          </div> : <p className="mt-1 text-[12px] text-[var(--ink-muted)]">Track syllabus completion by course</p>}
        </div>
        <ChevronRight size={18} className="shrink-0 text-[var(--ink-muted)]" />
      </div>
    </Panel>
  );
}

export function StudyTrackerScreen({ onBack, onNavigate }: { onBack: () => void; onNavigate: (r: Route) => void }) {
  const { data, tracker, updateTracker } = useStore();
  const term = data.terms.find((t) => t.number === tracker.activeTerm) ?? data.terms[0];
  const rows = term.courses.map((course) => ({ course, progress: tracker.progress(course) }));
  const completed = rows.filter((r) => r.progress.complete).length;
  const missing = rows.filter((r) => !r.progress.total).length;

  return (
    <div>
      <SubPageHeader title="Study tracker" onBack={onBack} />
      <Feed>
        <label className="block text-[13px] font-semibold text-[var(--ink-muted)]" htmlFor="tracker-semester">Your semester</label>
        <select
          id="tracker-semester"
          value={term.number}
          onChange={(e) => updateTracker(() => tracker.setActiveTerm(Number(e.target.value)))}
          className="mt-2 w-full rounded-[14px] border border-[var(--outline)] bg-[var(--surface)] px-3 py-3 text-[15px] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
        >
          {data.terms.map((t) => <option key={t.number} value={t.number}>{semesterLabel(t.number)}</option>)}
        </select>
        <div className="mt-4">
          <Panel>
            <Heading className="mb-3 text-[18px]">Listed-topic coverage</Heading>
            <ProgressBar progress={tracker.aggregate(term.courses)} />
            <p className="mt-3 text-[14px]">{completed} of {rows.length} course checklists complete</p>
            {missing > 0 && <p className="mt-2 rounded-xl bg-[var(--primary-container)] p-2.5 text-[12px] text-[var(--ink)]">{missing} {missing === 1 ? 'course has' : 'courses have'} no listed topics. Add the lecturer’s topics to include them in coverage.</p>}
            {term.courses.some((c) => c.topicSourceNote.includes('Learning outcomes')) && <p className="mt-2 text-[12px] text-[var(--ink-muted)]">Some checklists use learning outcomes rather than detailed topic tables.</p>}
            <p className="mt-2 text-[12px] text-[var(--ink-muted)]">Coverage measures self-checked topics, not predicted exam scores.</p>
          </Panel>
        </div>
        <SectionHeader title="Your courses" />
        <div className="grid gap-2.5 sm:grid-cols-2">
          {rows.map(({ course, progress }) => (
            <Panel key={course.trackerId} onClick={() => onNavigate({ name: 'courseTracker', course })}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-extrabold text-[var(--primary)]">{course.code}</span>
                <ChevronRight size={16} className="shrink-0 text-[var(--ink-muted)]" />
              </div>
              <Heading className="mb-3 mt-1 text-[16px]">{course.title}</Heading>
              <ProgressBar progress={progress} compact />
            </Panel>
          ))}
        </div>
      </Feed>
    </div>
  );
}

export function CourseTrackerScreen({ course: routeCourse, onBack }: { course: Course; onBack: () => void }) {
  const { data, tracker, updateTracker } = useStore();
  const course = data.courses.find((c) => c.trackerId === routeCourse.trackerId) ?? routeCourse;
  const progress = tracker.progress(course);
  const topics = tracker.checklist(course);
  const [remaining, setRemaining] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [section, setSection] = useState('Course topics');
  const [confirmation, setConfirmation] = useState<null | { kind: 'reset' } | { kind: 'delete'; id: string; title: string }>(null);
  const groups = [...new Set(topics.map((t) => t.section))];
  const fullSyllabus = data.syllabus.find((r) => r.title === 'CSE four-year syllabus');
  const fieldClass = 'mt-1.5 w-full rounded-xl border border-[var(--outline)] bg-[var(--surface)] px-3 py-2.5 text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]';
  const primaryButton = 'rounded-xl bg-[var(--primary)] px-4 py-2.5 text-[14px] font-bold text-[var(--on-primary)] disabled:opacity-50';
  const secondaryButton = 'rounded-xl border border-[var(--outline)] px-4 py-2.5 text-[14px] font-semibold text-[var(--ink)]';

  return (
    <div>
      <SubPageHeader onBack={onBack} titleNode={<div className="flex items-center justify-between gap-2">
        <h1 className="font-heading text-[20px] font-extrabold">{course.code}</h1>
        <button type="button" aria-label="Reset course progress" title="Reset progress" disabled={progress.done === 0} onClick={() => setConfirmation({ kind: 'reset' })} className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--primary)] hover:bg-[var(--primary-container)] disabled:opacity-30"><RotateCcw size={20} /></button>
      </div>} />
      <Feed>
        <Heading className="mb-4 text-[24px]">{course.title}</Heading>
        <Panel>
          <Heading className="mb-3 text-[17px]">Syllabus progress</Heading>
          <ProgressBar progress={progress} />
          <p className="mt-3 text-[13px] text-[var(--ink-muted)]">{progress.complete ? 'Every listed topic is checked. Review past questions and practise before the exam.' : 'Check a topic once you have studied and practised it.'}</p>
          {course.topicSourcePage !== null && <p className="mt-2 text-[12px] text-[var(--ink-muted)]">CSE four-year syllabus · course synopsis p. {course.topicSourcePage}</p>}
          {course.topicSourceNote && <p className="mt-2 text-[12px] text-[var(--ink-muted)]">{course.topicSourceNote}</p>}
          {course.topics.length === 0 && <p className="mt-2 text-[13px] text-[var(--ink-muted)]">A verified topic table is unavailable. Add topics from your lecturer’s syllabus.</p>}
        </Panel>
        <SectionHeader title="Topics" action={<button type="button" onClick={() => { setTitle(''); setSection('Course topics'); setAdding(true); }} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-[var(--primary)] hover:bg-[var(--primary-container)]"><Plus size={17} />Add topic</button>} />
        <button type="button" aria-pressed={remaining} onClick={() => setRemaining((v) => !v)} className={`mb-2 rounded-full border px-3 py-2 text-[12px] font-semibold ${remaining ? 'border-[var(--primary)] bg-[var(--primary-container)] text-[var(--primary)]' : 'border-[var(--outline)] bg-[var(--surface)] text-[var(--ink-muted)]'}`}>
          Remaining only
        </button>
        {!topics.length && <EmptyState title="Start your checklist" hint="Add the first topic from your course syllabus." icon={<BookOpen size={22} />} />}
        {remaining && progress.complete && <EmptyState title="All caught up" hint="You have checked every listed topic." icon={<CheckCircle2 size={22} />} />}
        {groups.map((group) => {
          const rows = topics.filter((t) => t.section === group);
          const visible = remaining ? rows.filter((t) => !t.checked) : rows;
          if (!visible.length) return null;
          return (
            <section key={group}>
              <SectionHeader title={group} action={<span className="text-[13px] font-medium text-[var(--ink-muted)]">{rows.filter((t) => t.checked).length}/{rows.length}</span>} />
              <Panel paddingClass="p-0">
                {visible.map((topic) => (
                  <div key={topic.id} className="flex items-center border-b border-[var(--outline)] last:border-b-0">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 p-3.5 hover:bg-[var(--primary-container)]/40">
                      <input type="checkbox" checked={topic.checked} onChange={(e) => updateTracker(() => tracker.setChecked(course, topic.id, e.target.checked))} className="h-5 w-5 shrink-0 accent-[var(--primary)]" />
                      <span className={`break-words text-[14px] ${topic.checked ? 'text-[var(--ink-muted)] line-through' : ''}`}>{topic.title}</span>
                    </label>
                    {topic.custom && <button aria-label={`Delete ${topic.title}`} type="button" onClick={() => setConfirmation({ kind: 'delete', id: topic.id, title: topic.title })} className="mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--primary-container)]"><Trash2 size={17} /></button>}
                  </div>
                ))}
              </Panel>
            </section>
          );
        })}
        {fullSyllabus && <div className="mt-5"><LinkCard resource={fullSyllabus} /></div>}
      </Feed>

      <Modal open={adding} title="Add a study topic" onClose={() => setAdding(false)}>
        <form onSubmit={(e) => {
          e.preventDefault();
          if (updateTracker(() => tracker.add(course, title, section))) setAdding(false);
        }}>
          <label className="block text-[13px] font-semibold">Topic name
            <input autoFocus maxLength={160} required value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} />
          </label>
          <label className="mt-4 block text-[13px] font-semibold">Section
            <select value={section} onChange={(e) => setSection(e.target.value)} className={fieldClass}>
              {['Course topics', 'Midterm', 'Final', ...groups.filter((g) => !['Course topics', 'Midterm', 'Final'].includes(g))].map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setAdding(false)} className={secondaryButton}>Cancel</button>
            <button type="submit" disabled={!title.trim()} className={primaryButton}>Add</button>
          </div>
        </form>
      </Modal>
      <Modal open={confirmation !== null} title={confirmation?.kind === 'delete' ? 'Delete topic?' : 'Reset this course?'} onClose={() => setConfirmation(null)}>
        <p className="text-[14px] text-[var(--ink-muted)]">{confirmation?.kind === 'delete' ? `Remove “${confirmation.title}” and its checkmark?` : 'Clear every checkmark for this course. Your custom topics will stay.'}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmation(null)} className={secondaryButton}>Cancel</button>
          <button type="button" className={primaryButton} onClick={() => {
            if (!confirmation) return;
            if (updateTracker(() => confirmation.kind === 'reset' ? tracker.reset(course) : tracker.remove(course, confirmation.id))) setConfirmation(null);
          }}>{confirmation?.kind === 'delete' ? 'Delete' : 'Reset'}</button>
        </div>
      </Modal>
    </div>
  );
}
