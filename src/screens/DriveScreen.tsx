import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  ExternalLink,
  File,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  Image as ImageIcon,
  Presentation,
  Search,
} from 'lucide-react';
import {
  formatMimeLabel,
  getDriveDownloadUrl,
  getDriveFolderEmbedUrl,
  getDriveImageUrl,
  getDrivePreviewUrl,
  getDriveThumbUrl,
  Resource,
  resourceFromDriveEntry,
  type DriveEntry,
} from '../models/catalog';
import {
  isKnownNonPdf,
  isKnownNonPdfMime,
  prefetchDriveFile,
} from '../services/pdfCache';
import { useStore } from '../services/store';
import {
  Badge,
  EmptyState,
  Feed,
  Panel,
  SubPageHeader,
} from '../components/Common';

const PdfViewer = lazy(() => import('../components/PdfViewer'));

function EntryIcon({ entry }: { entry: DriveEntry }) {
  if (entry.kind === 'folder') return <Folder className="h-5 w-5" />;
  if (entry.mime === 'application/pdf') return <FileText className="h-5 w-5" />;
  if (entry.mime.includes('presentation')) return <Presentation className="h-5 w-5" />;
  if (entry.mime.includes('spreadsheet')) return <FileSpreadsheet className="h-5 w-5" />;
  if (entry.mime.startsWith('video/')) return <Film className="h-5 w-5" />;
  if (entry.mime.startsWith('image/')) return <ImageIcon className="h-5 w-5" />;
  return <File className="h-5 w-5" />;
}

export function FolderScreen({
  folderId,
  title,
  url,
  onBack,
}: {
  folderId: string;
  title: string;
  url: string;
  onBack: () => void;
}) {
  const { driveIndex, marked, toggleBookmark, openResource, recordRecent } = useStore();
  const [filter, setFilter] = useState('');

  useEffect(() => {
    try {
      recordRecent(new Resource({ title, url }));
    } catch {
      // Ignore invalid URL
    }
  }, [title, url, recordRecent]);

  const entries = driveIndex[folderId];
  const hasIndex = Array.isArray(entries);

  const { folders, files } = useMemo(() => {
    if (!hasIndex) return { folders: [], files: [] };
    const q = filter.trim().toLowerCase();
    const filtered = q
      ? entries.filter((e) => e.title.toLowerCase().includes(q))
      : entries;
    return {
      folders: filtered.filter((e) => e.kind === 'folder'),
      files: filtered.filter((e) => e.kind === 'file'),
    };
  }, [entries, hasIndex, filter]);

  const handleOpen = (entry: DriveEntry) => {
    try {
      const resource = resourceFromDriveEntry(entry);
      openResource(resource);
    } catch {
      // Malformed entry ignored
    }
  };

  const handlePrefetch = (entry: DriveEntry) => {
    if (entry.kind === 'file') {
      prefetchDriveFile(entry.id, entry.mime);
    }
  };

  const renderEntry = (entry: DriveEntry) => {
    let resource: Resource | null = null;
    try {
      resource = resourceFromDriveEntry(entry);
    } catch {
      return null;
    }
    const isSaved = marked(resource);
    const mimeLabel = formatMimeLabel(entry.mime);

    return (
      <div key={entry.id} className="mb-2.5">
        <div
          onPointerEnter={() => handlePrefetch(entry)}
          onTouchStart={() => handlePrefetch(entry)}
          className="panel-surface flex items-center py-3 pl-3 pr-1.5 transition hover:border-[var(--primary)]/40"
        >
          <button
            type="button"
            onClick={() => handleOpen(entry)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <Badge icon={<EntryIcon entry={entry} />} />
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="break-words [overflow-wrap:anywhere] text-[14px] font-bold leading-snug text-[var(--ink)]">
                {entry.title}
              </div>
              <div className="mt-0.5 break-words [overflow-wrap:anywhere] text-[12px] text-[var(--ink-muted)]">
                {entry.kind === 'folder' && Array.isArray(driveIndex[entry.id])
                  ? `${driveIndex[entry.id].length} items`
                  : entry.modified
                    ? `${mimeLabel} • ${entry.modified}`
                    : mimeLabel}
              </div>
            </div>
          </button>

          {entry.kind === 'file' && (
            <a
              href={getDriveDownloadUrl(entry.id)}
              target="_blank"
              rel="noopener noreferrer"
              title="Download file"
              aria-label={`Download ${entry.title}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition hover:bg-[var(--primary-container)] hover:text-[var(--primary)]"
            >
              <Download className="h-[18px] w-[18px]" />
            </a>
          )}

          <button
            type="button"
            aria-label={isSaved ? 'Remove bookmark' : 'Bookmark'}
            title={isSaved ? 'Remove bookmark' : 'Bookmark'}
            onClick={() => resource && toggleBookmark(resource)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            <Bookmark className={`h-[18px] w-[18px] ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col">
      <SubPageHeader
        onBack={onBack}
        titleNode={
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading truncate text-[18px] font-extrabold text-[var(--ink)]">
              {title}
            </h1>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              title="Open folder in Google Drive"
              aria-label="Open folder in Google Drive"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition hover:bg-[var(--primary-container)] hover:text-[var(--primary)]"
            >
              <ExternalLink className="h-[18px] w-[18px]" />
            </a>
          </div>
        }
      />

      {!hasIndex ? (
        <div className="flex flex-1 flex-col px-3 pb-4">
          <div className="panel-surface flex-1 overflow-hidden">
            <iframe
              src={getDriveFolderEmbedUrl(folderId)}
              title={title}
              className="h-[calc(100vh-88px)] w-full border-0 bg-white"
            />
          </div>
        </div>
      ) : (
        <Feed>
          {entries.length > 5 && (
            <div className="mb-4">
              <Panel paddingClass="px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Search className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <input
                    type="text"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder={`Filter ${entries.length} items…`}
                    className="w-full bg-transparent text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                </div>
              </Panel>
            </div>
          )}

          {folders.length === 0 && files.length === 0 ? (
            <EmptyState
              title={filter ? 'No matching files' : 'Empty folder'}
              hint={
                filter
                  ? 'Try a shorter keyword.'
                  : 'No files were found in this folder.'
              }
              icon={<Folder className="h-5 w-5" />}
            />
          ) : (
            <>
              {folders.length > 0 && (
                <div className="mb-2">
                  <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Folders ({folders.length})
                  </div>
                  {folders.map(renderEntry)}
                </div>
              )}
              {files.length > 0 && (
                <div>
                  <div className="mb-2 mt-3 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Files ({files.length})
                  </div>
                  {files.map(renderEntry)}
                </div>
              )}
            </>
          )}
        </Feed>
      )}
    </div>
  );
}

function InstantThumbPlaceholder({
  fileId,
  label,
}: {
  fileId: string;
  label: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative flex h-full w-full flex-col items-center overflow-auto rounded-[16px] border border-[var(--outline)] bg-[var(--bg)] p-2">
      {!failed ? (
        <div className="mx-auto w-full max-w-[980px] overflow-hidden rounded-[8px] border border-[var(--outline)] bg-white shadow-sm">
          <img
            src={getDriveThumbUrl(fileId, 1200)}
            alt="Preview"
            loading="eager"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="block h-auto w-full object-contain"
          />
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
        </div>
      )}

      <div className="pointer-events-none sticky bottom-3 z-20 mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--outline)] bg-[var(--surface)]/95 px-3.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] shadow-md backdrop-blur-sm">
        <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
        <span>{label}</span>
      </div>
    </div>
  );
}

/**
 * Persistent LRU viewer container:
 * - Images load straight from Drive's thumbnail CDN (~650 ms).
 * - PDFs stream directly via `pdfjs-dist` from Drive CORS endpoint (no iframe bloat) with instant page-1 thumbnail.
 * - PPTX/DOCX/MP4 (or PDF fallback) show the instant first-page thumbnail while Drive's viewer boots.
 * - Keeps up to 3 recently opened previews mounted for 0 ms instant re-opening.
 */
export function CachedViewerLayer({
  active,
  cachedIds,
  onBack,
  onLoaded,
  loadedSet,
}: {
  active: { resource: Resource; fileId: string } | null;
  cachedIds: string[];
  loadedSet: Set<string>;
  onLoaded: (fileId: string) => void;
  onBack: () => void;
}) {
  const { driveIndex, marked, toggleBookmark, recordRecent } = useStore();
  const [imageFallbackSet, setImageFallbackSet] = useState<Set<string>>(() => new Set());
  const [pdfFallbackSet, setPdfFallbackSet] = useState<Set<string>>(() => new Set());
  const [thumbFailedSet, setThumbFailedSet] = useState<Set<string>>(() => new Set());

  const mimeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const entries of Object.values(driveIndex)) {
      for (const entry of entries) {
        map.set(entry.id, entry.mime);
      }
    }
    return map;
  }, [driveIndex]);

  const handlePdfFallback = useCallback((fileId: string) => {
    setPdfFallbackSet((prev) => {
      if (prev.has(fileId)) return prev;
      const next = new Set(prev);
      next.add(fileId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (active) {
      recordRecent(active.resource);
    }
  }, [active, recordRecent]);

  const activeFileId = active?.fileId ?? null;
  const activeResource = active?.resource ?? null;
  const isSaved = activeResource ? marked(activeResource) : false;

  if (cachedIds.length === 0) return null;

  return (
    <div
      className={
        active
          ? 'mx-auto flex h-screen w-full max-w-[1100px] flex-col bg-[var(--bg)]'
          : 'hidden'
      }
    >
      {activeResource && activeFileId && (
        <SubPageHeader
          onBack={onBack}
          titleNode={
            <div className="flex items-center justify-between gap-1">
              <h1 className="font-heading min-w-0 flex-1 truncate text-[17px] font-extrabold text-[var(--ink)]">
                {activeResource.title}
              </h1>
              <a
                href={getDriveDownloadUrl(activeFileId)}
                target="_blank"
                rel="noopener noreferrer"
                title="Download file"
                aria-label="Download file"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)] hover:text-[var(--primary)]"
              >
                <Download className="h-[18px] w-[18px]" />
              </a>
              <button
                type="button"
                onClick={() => toggleBookmark(activeResource)}
                title={isSaved ? 'Remove bookmark' : 'Bookmark'}
                aria-label={isSaved ? 'Remove bookmark' : 'Bookmark'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
              >
                <Bookmark className={`h-[18px] w-[18px] ${isSaved ? 'fill-current' : ''}`} />
              </button>
              <a
                href={activeResource.url}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in Google Drive"
                aria-label="Open in Google Drive"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition hover:bg-[var(--primary-container)] hover:text-[var(--primary)]"
              >
                <ExternalLink className="h-[18px] w-[18px]" />
              </a>
            </div>
          }
        />
      )}

      <div className="relative flex-1 bg-[var(--bg)] px-2 pb-2">
        {cachedIds.map((fileId) => {
          const isCurrent = activeFileId === fileId;
          const mime = mimeMap.get(fileId) ?? '';
          const renderAsImage = mime.startsWith('image/') && !imageFallbackSet.has(fileId);
          const renderAsPdf =
            !renderAsImage &&
            !isKnownNonPdfMime(mime) &&
            !isKnownNonPdf(fileId) &&
            !pdfFallbackSet.has(fileId);
          const isLoaded = loadedSet.has(fileId);
          const thumbFailed = thumbFailedSet.has(fileId);
          const isVideo = mime.startsWith('video/');

          if (renderAsImage) {
            return (
              <div
                key={fileId}
                className={
                  isCurrent
                    ? 'relative flex h-full w-full items-center justify-center overflow-auto rounded-[16px] border border-[var(--outline)] bg-[var(--surface)] p-2'
                    : 'hidden'
                }
              >
                {!isLoaded && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
                  </div>
                )}
                <img
                  src={getDriveImageUrl(fileId)}
                  alt=""
                  loading="eager"
                  referrerPolicy="no-referrer"
                  onLoad={() => onLoaded(fileId)}
                  onError={() => {
                    setImageFallbackSet((prev) => {
                      const next = new Set(prev);
                      next.add(fileId);
                      return next;
                    });
                  }}
                  className="max-h-full max-w-full rounded-lg object-contain"
                />
              </div>
            );
          }

          if (renderAsPdf) {
            return (
              <Suspense
                key={fileId}
                fallback={
                  isCurrent ? (
                    <InstantThumbPlaceholder fileId={fileId} label="Opening PDF viewer…" />
                  ) : null
                }
              >
                <PdfViewer
                  fileId={fileId}
                  active={isCurrent}
                  onReady={onLoaded}
                  onFallback={handlePdfFallback}
                />
              </Suspense>
            );
          }

          // Fallback for PPTX, DOCX, DOC, MP4, or PDFs that failed direct CORS fetch
          return (
            <div
              key={fileId}
              className={
                isCurrent
                  ? 'relative h-full w-full overflow-hidden rounded-[16px] border border-[var(--outline)] bg-[var(--surface)]'
                  : 'hidden'
              }
            >
              {!isLoaded && (
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center overflow-auto bg-[var(--bg)] p-2">
                  {!thumbFailed && !isVideo ? (
                    <div className="mx-auto w-full max-w-[980px] overflow-hidden rounded-[8px] border border-[var(--outline)] bg-white shadow-sm">
                      <img
                        src={getDriveThumbUrl(fileId, 1200)}
                        alt="First page preview"
                        loading="eager"
                        referrerPolicy="no-referrer"
                        onError={() => {
                          setThumbFailedSet((prev) => {
                            const next = new Set(prev);
                            next.add(fileId);
                            return next;
                          });
                        }}
                        className="block h-auto w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
                  )}

                  <div className="pointer-events-auto sticky bottom-3 mt-3 flex flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--outline)] bg-[var(--surface)]/95 px-3.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] shadow-md backdrop-blur-sm">
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
                    <span>{isVideo ? 'Loading video…' : 'Loading interactive view…'}</span>
                    {activeResource && (
                      <a
                        href={getDriveDownloadUrl(fileId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-1 rounded-full bg-[var(--primary-container)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]"
                      >
                        Download
                      </a>
                    )}
                  </div>
                </div>
              )}

              <iframe
                src={getDrivePreviewUrl(fileId)}
                title={activeResource?.title ?? 'Document preview'}
                loading="eager"
                referrerPolicy="no-referrer"
                allow="autoplay; fullscreen"
                onLoad={() => onLoaded(fileId)}
                className="h-full w-full border-0 bg-white"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
