import { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { getDriveThumbUrl } from '../models/catalog';
import { fetchPdfBuffer, markNonPdf } from '../services/pdfCache';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  fileId: string;
  active: boolean;
  onReady: (fileId: string) => void;
  onFallback: (fileId: string) => void;
}

interface PageMeta {
  pageNumber: number;
  width: number;
  height: number;
}

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2, 2.5];

function PdfPageCanvas({
  doc,
  pageNumber,
  renderWidth,
  aspectRatio,
  eager,
  onFirstRender,
}: {
  doc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  renderWidth: number;
  aspectRatio: number;
  eager: boolean;
  onFirstRender?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(eager);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    if (eager) {
      setVisible(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '700px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eager]);

  useEffect(() => {
    if (!visible || renderWidth <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = renderWidth / baseViewport.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx || cancelled) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;
        if (!cancelled) {
          setRendered(true);
          onFirstRender?.();
        }
      } catch {
        // Render cancellations happen during fast zoom changes — safe to ignore.
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, pageNumber, renderWidth, visible, onFirstRender]);

  const heightPx = Math.max(120, Math.round(renderWidth * aspectRatio));

  return (
    <div
      ref={containerRef}
      data-page-number={pageNumber}
      style={{ width: `${renderWidth}px`, minHeight: rendered ? undefined : `${heightPx}px` }}
      className="relative mx-auto overflow-hidden rounded-[8px] border border-[var(--outline)] bg-white shadow-sm"
    >
      <canvas ref={canvasRef} className="block h-auto w-full" />
      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-white">
          <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-[#0a5c36]" />
            <span>Page {pageNumber}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PdfViewer({ fileId, active, onReady, onFallback }: PdfViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<PageMeta[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(720);
  const [pageOnePainted, setPageOnePainted] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [progress, setProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 0,
  });

  const readyCalledRef = useRef(false);
  const fallbackCalledRef = useRef(false);

  const handleFirstRender = useCallback(() => {
    setPageOnePainted(true);
    if (!readyCalledRef.current) {
      readyCalledRef.current = true;
      onReady(fileId);
    }
  }, [fileId, onReady]);

  // Measure container width dynamically so PDF always fits cleanly on mobile and desktop.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth - 16;
      if (w > 100) setContainerWidth(Math.min(w, 980));
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [active]);

  // Load PDF bytes directly via CORS fetch and parse in Web Worker.
  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    readyCalledRef.current = false;
    fallbackCalledRef.current = false;
    setDoc(null);
    setPages([]);
    setCurrentPage(1);
    setPageOnePainted(false);
    setProgress({ loaded: 0, total: 0 });

    const triggerFallback = () => {
      if (cancelled || fallbackCalledRef.current) return;
      fallbackCalledRef.current = true;
      onFallback(fileId);
    };

    (async () => {
      const buffer = await fetchPdfBuffer(fileId, {
        onProgress: (loaded, total) => {
          if (!cancelled) setProgress({ loaded, total });
        },
      });

      if (cancelled) return;
      if (!buffer) {
        triggerFallback();
        return;
      }

      try {
        // Clone because pdf.js transfers the buffer to its Web Worker.
        loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buffer.slice(0)),
          useSystemFonts: true,
        });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }

        const firstPage = await loadedDoc.getPage(1);
        const firstVp = firstPage.getViewport({ scale: 1 });
        const meta: PageMeta[] = Array.from({ length: loadedDoc.numPages }, (_, idx) => ({
          pageNumber: idx + 1,
          width: firstVp.width,
          height: firstVp.height,
        }));

        if (cancelled) {
          void loadingTask.destroy();
          return;
        }

        setPages(meta);
        setDoc(loadedDoc);
        // Mark outer viewer overlay dismissed as soon as page 1 canvas paints (or very quickly)
        if (!readyCalledRef.current) {
          readyCalledRef.current = true;
          onReady(fileId);
        }
      } catch {
        markNonPdf(fileId);
        triggerFallback();
      }
    })();

    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [fileId, onFallback, onReady]);

  // Track visible page number while scrolling.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || pages.length === 0) return;

    let raf = 0;
    const handleScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const midpoint = scroller.scrollTop + scroller.clientHeight * 0.35;
        const pageNodes = scroller.querySelectorAll<HTMLElement>('[data-page-number]');
        let best = 1;
        for (const node of pageNodes) {
          if (node.offsetTop <= midpoint) {
            best = Number(node.dataset.pageNumber) || best;
          } else {
            break;
          }
        }
        setCurrentPage(best);
      });
    };

    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      scroller.removeEventListener('scroll', handleScroll);
    };
  }, [pages.length]);

  const zoomOut = () => {
    setZoom((prev) => {
      for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
        if (ZOOM_STEPS[i] < prev - 0.01) return ZOOM_STEPS[i];
      }
      return ZOOM_STEPS[0];
    });
  };

  const zoomIn = () => {
    setZoom((prev) => {
      for (const step of ZOOM_STEPS) {
        if (step > prev + 0.01) return step;
      }
      return ZOOM_STEPS[ZOOM_STEPS.length - 1];
    });
  };

  const renderWidth = Math.max(240, Math.round(containerWidth * zoom));
  const pct =
    progress.total > 0
      ? Math.min(99, Math.round((progress.loaded / progress.total) * 100))
      : 0;
  const loadedMb = progress.loaded > 0 ? (progress.loaded / (1024 * 1024)).toFixed(1) : null;

  return (
    <div
      className={
        active
          ? 'relative flex h-full w-full flex-col overflow-hidden rounded-[16px] border border-[var(--outline)] bg-[var(--surface)]'
          : 'hidden'
      }
    >
      {/* Slim toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--outline)] bg-[var(--surface)] px-3 text-[12px] font-semibold text-[var(--ink)]">
        <div className="tabular-nums text-[var(--ink-muted)]">
          {pages.length > 0 ? `Page ${currentPage} / ${pages.length}` : 'Preview'}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= ZOOM_STEPS[0]}
            aria-label="Zoom out"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)] disabled:opacity-35"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Fit width"
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-bold tabular-nums text-[var(--primary)] transition hover:bg-[var(--primary-container)]"
          >
            <Maximize2 className="h-3 w-3" />
            <span>{Math.round(zoom * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            aria-label="Zoom in"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--primary-container)] disabled:opacity-35"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable document body */}
      <div
        ref={scrollRef}
        className="relative flex-1 overflow-auto bg-[var(--bg)] p-2"
      >
        {/* Instant page-1 thumbnail while PDF bytes stream & decode */}
        {!pageOnePainted && (
          <div className="mx-auto flex max-w-[980px] flex-col items-center">
            {!thumbFailed ? (
              <div className="relative w-full overflow-hidden rounded-[8px] border border-[var(--outline)] bg-white shadow-sm">
                <img
                  src={getDriveThumbUrl(fileId, 1200)}
                  alt="Page 1 preview"
                  loading="eager"
                  referrerPolicy="no-referrer"
                  onError={() => setThumbFailed(true)}
                  className="block h-auto w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-[320px] w-full flex-col items-center justify-center rounded-[8px] border border-[var(--outline)] bg-[var(--surface)]">
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
              </div>
            )}

            <div className="pointer-events-none sticky bottom-3 z-20 mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--outline)] bg-[var(--surface)]/95 px-3.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] shadow-md backdrop-blur-sm">
              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--outline)] border-t-[var(--primary)]" />
              <span>
                {doc
                  ? 'Rendering page 1…'
                  : pct > 0
                    ? `Loading PDF… ${pct}%`
                    : loadedMb
                      ? `Loading PDF… ${loadedMb} MB`
                      : 'Loading PDF…'}
              </span>
            </div>
          </div>
        )}

        {/* Native crisp PDF pages */}
        {doc && pages.length > 0 && (
          <div
            className={
              pageOnePainted
                ? 'flex flex-col gap-3 pb-4'
                : 'pointer-events-none absolute inset-x-2 top-2 opacity-0'
            }
          >
            {pages.map((meta) => (
              <PdfPageCanvas
                key={`${fileId}-p${meta.pageNumber}`}
                doc={doc}
                pageNumber={meta.pageNumber}
                renderWidth={renderWidth}
                aspectRatio={meta.height / meta.width}
                eager={meta.pageNumber <= 2}
                onFirstRender={meta.pageNumber === 1 ? handleFirstRender : undefined}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
