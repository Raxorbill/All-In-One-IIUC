import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  ChevronRight,
  Moon,
  MoreHorizontal,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { TrackerShortcut } from './StudyTrackerScreen';
import { Repository } from '../data/repository';
import type { Resource } from '../models/catalog';
import { isAdminUser, subscribeAuth } from '../services/firebase';
import { useStore } from '../services/store';
import type { Route, TabIndex } from '../types/navigation';
import {
  Badge,
  BottomSheet,
  EmptyState,
  Favicon,
  Feed,
  Heading,
  LinkCard,
  Modal,
  Panel,
  SectionHeader,
  SubPageHeader,
} from '../components/Common';

export function HomeScreen({
  onSelectTab,
  onNavigate,
}: {
  onSelectTab: (tab: TabIndex) => void;
  onNavigate: (route: Route) => void;
}) {
  const { data, recent, saved, openResource } = useStore();
  const pinnedApps = useMemo(() => data.apps.filter((a) => a.pinned), [data.apps]);

  return (
    <Feed>
      <div className="flex items-center gap-2.5">
        <img src="/favicon.png" alt="All-In-One IIUC logo" className="h-[34px] w-[34px] shrink-0 rounded-[9px]" />
        <Heading className="flex-1 text-[17px]">All-In-One IIUC</Heading>
        <button
          type="button"
          aria-label="Settings"
          title="Settings"
          onClick={() => onNavigate({ name: 'settings' })}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)]"
        >
          <SlidersHorizontal className="h-5 w-5" />
        </button>
      </div>

      <Heading className="mt-6 text-[27px]">Assalamu Alaikum</Heading>
      <p className="mt-1 text-[14px] text-[var(--ink-muted)]">
        What would you like to study today?
      </p>

      <div className="mt-5">
        <Panel onClick={() => onNavigate({ name: 'finder' })}>
          <div className="flex items-center gap-2.5">
            <Search className="h-5 w-5 shrink-0 text-[var(--primary)]" />
            <span className="text-[14px] text-[var(--ink-muted)]">
              Search courses, notes, apps…
            </span>
          </div>
        </Panel>
      </div>

      <div className="mt-5">
        {recent ? (
          <button
            type="button"
            onClick={() => openResource(recent)}
            className="relative block w-full overflow-hidden rounded-[20px] bg-[#003716] p-[22px] text-left transition active:scale-[0.99]"
          >
            <HeroCardContent
              eyebrow="CONTINUE STUDYING"
              title={recent.title}
              cta="Open again"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSelectTab(1)}
            className="relative block w-full overflow-hidden rounded-[20px] bg-[#003716] p-[22px] text-left transition active:scale-[0.99]"
          >
            <HeroCardContent
              eyebrow="CSE  /  STUDY LIBRARY"
              title="Your eight semesters"
              cta="Browse lessons"
            />
          </button>
        )}
      </div>

      <div className="mt-3.5">
        <TrackerShortcut summary onClick={() => onNavigate({ name: 'studyTracker' })} />
      </div>

      <SectionHeader
        title="Quick access"
        action={
          <button
            type="button"
            onClick={() => onSelectTab(2)}
            className="rounded-lg px-2 py-1 text-[13px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            All apps
          </button>
        }
      />

      <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {pinnedApps.map((app) => (
          <a
            key={app.url}
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-[86px] shrink-0 flex-col items-center rounded-xl py-1 text-center transition hover:bg-[var(--primary-container)]/50"
          >
            <Favicon resource={app} />
            <span className="mt-[7px] text-[12px] font-semibold leading-tight text-[var(--ink)]">
              {app.title}
            </span>
          </a>
        ))}
      </div>

      <SectionHeader title="Your library" />

      <Panel onClick={() => onNavigate({ name: 'bookmarks' })}>
        <div className="flex items-center gap-3">
          <Badge icon={<Bookmark className="h-5 w-5" />} />
          <Heading className="flex-1 text-[16px]">Bookmarks</Heading>
          <span className="text-[13px] text-[var(--ink-muted)]">{saved.length} saved</span>
          <ChevronRight className="h-5 w-5 text-[var(--ink-muted)]" />
        </div>
      </Panel>

      <div className="mt-3">
        {data.extras.map((item) => (
          <LinkCard key={item.url} resource={item} />
        ))}
      </div>
    </Feed>
  );
}

function HeroCardContent({
  eyebrow,
  title,
  cta,
}: {
  eyebrow: string;
  title: string;
  cta: string;
}) {
  return (
    <>
      <BookOpen
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-11 -right-9 h-[204px] w-[204px] -rotate-[14deg] text-[var(--hero-watermark)]"
        strokeWidth={1.6}
      />
      <div className="relative z-10">
        <div className="flex items-center gap-2 text-[#91f4cd]">
          <BookOpen className="h-[18px] w-[18px] shrink-0" />
          <span className="text-[11px] font-bold tracking-[0.15em]">{eyebrow}</span>
        </div>
        <Heading className="mt-[15px] break-words [overflow-wrap:anywhere] text-[22px] text-white">
          {title}
        </Heading>
        <div className="mt-5 inline-flex items-center gap-1.5 rounded-[12px] bg-[#c5f7df] px-3.5 py-2.5 text-[14px] font-bold text-[#003716]">
          <span>{cta}</span>
          <ArrowRight className="h-[18px] w-[18px]" />
        </div>
      </div>
    </>
  );
}

export function AppsScreen() {
  const { data } = useStore();
  const [selectedApp, setSelectedApp] = useState<Resource | null>(null);

  const groups = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, Resource[]>();
    for (const app of data.apps) {
      if (!map.has(app.group)) {
        order.push(app.group);
        map.set(app.group, []);
      }
      map.get(app.group)!.push(app);
    }
    return order.map((name) => ({ name, items: map.get(name)! }));
  }, [data.apps]);

  return (
    <Feed>
      <Heading className="text-[28px]">Apps &amp; portals</Heading>
      {groups.map(({ name, items }) => (
        <div key={name}>
          <SectionHeader title={name} />
          <div className="grid grid-cols-1 gap-2.5 min-[290px]:grid-cols-2 min-[610px]:grid-cols-3">
            {items.map((app) => (
              <div
                key={app.url}
                className="panel-surface flex flex-col p-3 transition hover:border-[var(--primary)]/40"
              >
                <div className="flex items-center justify-between gap-1">
                  <a
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0"
                    aria-label={app.title}
                  >
                    <Favicon resource={app} />
                  </a>
                  <button
                    type="button"
                    aria-label="Details and bookmarks"
                    title="Details and bookmarks"
                    onClick={() => setSelectedApp(app)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)]"
                  >
                    <MoreHorizontal className="h-5 w-5" />
                  </button>
                </div>
                <a
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex-1 text-left"
                >
                  <Heading className="text-[15px]">{app.title}</Heading>
                  <p className="mt-1 text-[12px] leading-[1.4] text-[var(--ink-muted)]">
                    {app.description}
                  </p>
                </a>
              </div>
            ))}
          </div>
        </div>
      ))}

      <BottomSheet open={selectedApp !== null} onClose={() => setSelectedApp(null)}>
        {selectedApp && <LinkCard resource={selectedApp} />}
      </BottomSheet>
    </Feed>
  );
}

export function BookmarksScreen({ onBack }: { onBack: () => void }) {
  const { saved, allResources } = useStore();
  const items = useMemo(
    () =>
      saved
        .map((url) => allResources.get(url))
        .filter((item): item is Resource => item !== undefined),
    [saved, allResources],
  );

  return (
    <div>
      <SubPageHeader title="Bookmarks" onBack={onBack} />
      <Feed>
        {items.length === 0 ? (
          <EmptyState
            title="Nothing saved yet"
            hint="Tap a bookmark on a resource or open an app’s menu."
            icon={<Bookmark className="h-5 w-5" />}
          />
        ) : (
          items.map((r) => <LinkCard key={r.url} resource={r} />)
        )}
      </Feed>
    </div>
  );
}

const LICENSE_FILES = [
  { name: 'Inter', path: '/assets/Inter.txt' },
  { name: 'Plus Jakarta Sans', path: '/assets/PlusJakartaSans.txt' },
  { name: 'DejaVu Sans (Pieces)', path: '/assets/Pieces.txt' },
];

export function SettingsScreen({
  onBack,
  onOpenAdmin,
}: {
  onBack: () => void;
  onOpenAdmin?: () => void;
}) {
  const { dark, setDark, sync, showMessage } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [licenses, setLicenses] = useState<Array<{ name: string; text: string }>>([]);
  const [authUser, setAuthUser] = useState<User | null>(null);

  useEffect(() => {
    return subscribeAuth(setAuthUser);
  }, []);

  const showAdminEntry = Boolean(onOpenAdmin && isAdminUser(authUser));

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await sync();
      showMessage('Updated');
    } catch {
      showMessage('Update failed. Using the saved catalog.');
    } finally {
      setRefreshing(false);
    }
  };

  const openLicenses = async () => {
    setLicensesOpen(true);
    if (licenses.length > 0) return;
    const loaded = await Promise.all(
      LICENSE_FILES.map(async (file) => {
        try {
          const res = await fetch(file.path);
          return { name: file.name, text: res.ok ? await res.text() : 'License unavailable.' };
        } catch {
          return { name: file.name, text: 'License unavailable.' };
        }
      }),
    );
    setLicenses(loaded);
  };

  return (
    <div>
      <SubPageHeader title="Settings" onBack={onBack} />
      <Feed>
        <Panel paddingClass="p-0">
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            onClick={() => setDark(!dark)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--primary-container)]/40"
          >
            <div className="flex items-center gap-3.5">
              <Moon className="h-5 w-5 text-[var(--ink-muted)]" />
              <span className="text-[15px] font-medium text-[var(--ink)]">Dark mode</span>
            </div>
            <span
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 transition-colors ${
                dark
                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                  : 'border-[var(--ink-muted)]/50 bg-[var(--bg)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full transition-transform ${
                  dark
                    ? 'translate-x-[22px] bg-[#003716]'
                    : 'translate-x-[2px] bg-[var(--ink-muted)]'
                }`}
              />
            </span>
          </button>
        </Panel>

        {showAdminEntry && onOpenAdmin && (
          <div className="mt-2.5">
            <Panel onClick={onOpenAdmin} paddingClass="px-4 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <ShieldCheck className="h-5 w-5 text-[var(--primary)]" />
                  <span className="text-[15px] font-semibold text-[var(--ink)]">Admin Panel</span>
                </div>
                <ChevronRight className="h-5 w-5 text-[var(--ink-muted)]" />
              </div>
            </Panel>
          </div>
        )}

        {Repository.endpoint.length > 0 && (
          <div className="mt-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-medium text-[var(--ink)] transition hover:bg-[var(--primary-container)] disabled:opacity-60"
            >
              {refreshing ? 'Refreshing course catalog…' : 'Refresh course catalog'}
            </button>
          </div>
        )}

        <SectionHeader title="About" />
        <p className="text-[14px] leading-relaxed text-[var(--ink)]">
          All-In-One IIUC is an independent student project for IIUC CSE. Course listings follow the
          CSE-61 curriculum overview. Check official notices for changes.
        </p>

        <SectionHeader title="Privacy & offline use" />
        <p className="text-[14px] leading-relaxed text-[var(--ink)]">
          Your Arena ID, bookmarks, study progress and recent study link stay on this device. Opening links requires
          internet access. Icons load through Google’s favicon service.
        </p>

        <SectionHeader title="Credits" />
        <div className="space-y-2 text-[14px] leading-relaxed text-[var(--ink)]">
          <p>
            Study collection compiled by{' '}
            <strong className="font-bold text-[var(--ink)]">Humaira Afroja</strong>. University
            branding belongs to IIUC.
          </p>
          <p>
            Developed by{' '}
            <a
              href="https://raxorbill.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[var(--primary)] underline decoration-[var(--primary)]/50 underline-offset-2 transition hover:decoration-[var(--primary)]"
            >
              S M Tanjimul Hoque Tajim
            </a>
            .
          </p>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => void openLicenses()}
            className="w-full rounded-xl px-4 py-2.5 text-center text-[14px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            Open-source licenses
          </button>
        </div>
      </Feed>

      <Modal open={licensesOpen} onClose={() => setLicensesOpen(false)} title="Open-source licenses">
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1 text-xs">
          {licenses.length === 0 ? (
            <p className="text-[var(--ink-muted)]">Loading licenses…</p>
          ) : (
            licenses.map((lic) => (
              <div key={lic.name} className="rounded-xl border border-[var(--outline)] p-3">
                <div className="mb-1.5 text-sm font-bold text-[var(--ink)]">{lic.name}</div>
                <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[var(--ink-muted)]">
                  {lic.text}
                </pre>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
