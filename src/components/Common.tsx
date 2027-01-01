import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Bus,
  Compass,
  FileText,
  Film,
  FolderOpen,
  Globe,
  MoreVertical,
  Play,
  Smartphone,
  X,
} from 'lucide-react';
import type { Resource } from '../models/catalog';
import { prefetchDriveFile } from '../services/pdfCache';
import { useStore } from '../services/store';

export function Panel({
  children,
  onClick,
  className = '',
  paddingClass = 'p-4',
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  paddingClass?: string;
}) {
  if (onClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className={`panel-surface overflow-hidden text-left transition active:scale-[0.99] cursor-pointer hover:border-[var(--primary)]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${paddingClass} ${className}`}
      >
        {children}
      </div>
    );
  }
  return (
    <div className={`panel-surface overflow-hidden ${paddingClass} ${className}`}>
      {children}
    </div>
  );
}

export function Heading({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <h2 className={`font-heading font-extrabold leading-snug ${className}`}>{children}</h2>;
}

export function SectionHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 pt-[22px] pb-3">
      <Heading className="text-[18px]">{title}</Heading>
      {action}
    </div>
  );
}

export function Badge({
  icon,
  className = '',
}: {
  icon: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary-container)] text-[var(--primary)] ${className}`}
    >
      {icon}
    </div>
  );
}

function FallbackIcon({ group }: { group: string }) {
  const cls = 'h-5 w-5 text-[#0a5c36]';
  switch (group) {
    case 'Library':
      return <BookOpen className={cls} />;
    case 'Transport':
      return <Bus className={cls} />;
    case 'Campus tools':
      return <Compass className={cls} />;
    case 'Android apps':
      return <Smartphone className={cls} />;
    default:
      return <Globe className={cls} />;
  }
}

export function Favicon({ resource }: { resource: Resource }) {
  const [assetFailed, setAssetFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  const src =
    resource.assetUrl && !assetFailed
      ? resource.assetUrl
      : resource.icon && !iconFailed
        ? resource.icon
        : '';

  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[var(--outline)] bg-white p-[9px]">
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-contain"
          onError={() => {
            if (resource.assetUrl && !assetFailed) {
              setAssetFailed(true);
            } else {
              setIconFailed(true);
            }
          }}
        />
      ) : (
        <FallbackIcon group={resource.group} />
      )}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  icon,
}: {
  title: string;
  hint: string;
  icon: ReactNode;
}) {
  return (
    <div className="py-[22px]">
      <Panel>
        <div className="flex flex-col items-center text-center">
          <Badge icon={icon} />
          <Heading className="mt-3 text-[16px]">{title}</Heading>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">{hint}</p>
        </div>
      </Panel>
    </div>
  );
}

export function Feed({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-[18px] pt-3 pb-8 ${className}`}>{children}</div>;
}

export function SubPageHeader({
  title,
  onBack,
  titleNode,
}: {
  title?: string;
  titleNode?: ReactNode;
  onBack: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-[var(--bg)]/95 px-2 backdrop-blur-sm">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)]"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
      {titleNode ? (
        <div className="min-w-0 flex-1 pr-2">{titleNode}</div>
      ) : (
        <h1 className="font-heading truncate text-[20px] font-extrabold text-[var(--ink)]">
          {title}
        </h1>
      )}
    </header>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[420px] rounded-[24px] border border-[var(--outline)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="mb-4 flex items-center justify-between gap-2">
            <Heading className="text-[20px]">{title}</Heading>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--primary-container)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function BottomSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--overlay)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[820px] rounded-t-[24px] border border-[var(--outline)] bg-[var(--surface)] p-4 pb-6 text-[var(--ink)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--outline)]" />
        {children}
      </div>
    </div>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.className = 'fixed opacity-0 pointer-events-none';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

export function LinkCard({ resource }: { resource: Resource }) {
  const { marked, toggleBookmark, recordRecent, showMessage, openResource, driveIndex } =
    useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const saved = marked(resource);
  const isDrive = Boolean(resource.driveFileId || resource.driveFolderId);
  const indexedItems =
    resource.driveFolderId && Array.isArray(driveIndex[resource.driveFolderId])
      ? driveIndex[resource.driveFolderId].length
      : null;

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const handleCopy = async (isReport: boolean) => {
    setMenuOpen(false);
    const payload = isReport
      ? `All-In-One IIUC • Broken link\n${resource.title}\n${resource.url}\nIssue: `
      : resource.url;
    const ok = await copyText(payload);
    if (!ok) {
      showMessage('Could not copy to clipboard.');
      return;
    }
    showMessage(
      isReport
        ? 'Report copied. Paste it into a message to the maintainer.'
        : 'Link copied',
    );
  };

  const isPdf = Boolean(resource.driveFileId) || resource.uri.pathname.includes('/file/');
  const subtitle =
    resource.description ||
    (indexedItems !== null ? `${indexedItems} items • Opens in app` : isDrive ? 'Opens in app' : '');

  const content = (
    <>
      {!resource.video &&
        (resource.app ? (
          <Favicon resource={resource} />
        ) : (
          <Badge
            icon={
              resource.driveVideo ? (
                <Film className="h-5 w-5" />
              ) : isPdf ? (
                <FileText className="h-5 w-5" />
              ) : (
                <FolderOpen className="h-5 w-5" />
              )
            }
          />
        ))}
      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="break-words [overflow-wrap:anywhere] text-[14px] font-bold leading-snug text-[var(--ink)]">
          {resource.title}
        </div>
        {subtitle && (
          <div className="mt-0.5 break-words [overflow-wrap:anywhere] text-[12px] leading-snug text-[var(--ink-muted)]">
            {subtitle}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="relative mb-2.5">
      <div className="panel-surface overflow-visible">
        {resource.video && (
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => recordRecent(resource)}
            className="relative block aspect-video w-full overflow-hidden rounded-t-[17px] bg-[var(--primary-container)]"
          >
            {resource.thumbnail && !thumbFailed && (
              <img
                src={resource.thumbnail}
                alt=""
                className="h-full w-full object-cover"
                onError={() => setThumbFailed(true)}
              />
            )}
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-md">
                <Play className="ml-0.5 h-5 w-5 fill-red-600 text-red-600" />
              </span>
            </div>
            <span className="absolute bottom-2.5 left-3 rounded-lg border border-[var(--outline)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink)]">
              {resource.type === 'video' ? 'Video' : 'Playlist'}
            </span>
          </a>
        )}
        <div className="flex items-center py-3 pl-3 pr-1">
          {isDrive ? (
            <button
              type="button"
              onClick={() => openResource(resource)}
              onPointerEnter={() => {
                const fileId = resource.driveFileId;
                if (fileId && !resource.driveVideo) {
                  let mime = '';
                  for (const list of Object.values(driveIndex)) {
                    const hit = list.find((e) => e.id === fileId);
                    if (hit) {
                      mime = hit.mime;
                      break;
                    }
                  }
                  prefetchDriveFile(fileId, mime);
                }
              }}
              onTouchStart={() => {
                const fileId = resource.driveFileId;
                if (fileId && !resource.driveVideo) {
                  let mime = '';
                  for (const list of Object.values(driveIndex)) {
                    const hit = list.find((e) => e.id === fileId);
                    if (hit) {
                      mime = hit.mime;
                      break;
                    }
                  }
                  prefetchDriveFile(fileId, mime);
                }
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              {content}
            </button>
          ) : (
            <a
              href={resource.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => recordRecent(resource)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              {content}
            </a>
          )}
          <button
            type="button"
            aria-label={saved ? 'Remove bookmark' : 'Bookmark'}
            title={saved ? 'Remove bookmark' : 'Bookmark'}
            onClick={() => toggleBookmark(resource)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            <Bookmark className={`h-5 w-5 ${saved ? 'fill-current' : ''}`} />
          </button>
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label="More options"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)]"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
            {menuOpen && (
              <div className="absolute right-1 top-10 z-30 min-w-[180px] rounded-[12px] border border-[var(--outline)] bg-[var(--surface)] py-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => void handleCopy(false)}
                  className="block w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--ink)] hover:bg-[var(--primary-container)]"
                >
                  Copy link
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(true)}
                  className="block w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--ink)] hover:bg-[var(--primary-container)]"
                >
                  Report broken link
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Toast() {
  const { toast, clearMessage } = useStore();
  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[84px] z-50 flex justify-center px-4">
      <button
        type="button"
        onClick={clearMessage}
        className="pointer-events-auto max-w-[460px] rounded-[12px] bg-[var(--snackbar-bg)] px-4 py-3 text-left text-sm font-medium text-[var(--snackbar-ink)] shadow-lg"
      >
        {toast}
      </button>
    </div>
  );
}
