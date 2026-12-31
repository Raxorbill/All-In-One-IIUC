import { getDriveDirectUrl, getDriveThumbUrl } from '../models/catalog';

const MAX_CACHE_FILES = 6;
const MAX_CACHE_BYTES = 28 * 1024 * 1024; // 28 MB in-memory LRU cap
const MAX_PREFETCH_BYTES = 6 * 1024 * 1024; // Do not blindly prefetch huge files on hover

interface CacheEntry {
  buffer: ArrayBuffer;
  bytes: number;
}

type ProgressListener = (loaded: number, total: number) => void;

interface InFlightRequest {
  promise: Promise<ArrayBuffer | null>;
  listeners: Set<ProgressListener>;
  loaded: number;
  total: number;
  isPrefetch: boolean;
}

const pdfBufferCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, InFlightRequest>();
const knownNonPdfIds = new Set<string>();
const warmedThumbs = new Set<string>();
let totalCachedBytes = 0;
let pdfModulePreloaded = false;

export function isKnownNonPdfMime(mime: string): boolean {
  if (!mime) return false;
  if (mime === 'application/pdf') return false;
  if (mime.startsWith('image/')) return true;
  if (mime.startsWith('video/')) return true;
  if (mime.startsWith('audio/')) return true;
  if (mime.startsWith('text/')) return true;
  if (mime.includes('presentation')) return true;
  if (mime.includes('wordprocessingml') || mime === 'application/msword') return true;
  if (mime.includes('spreadsheet') || mime === 'application/vnd.ms-excel') return true;
  if (mime === 'folder') return true;
  return false;
}

function hasPdfMagic(bytes: Uint8Array): boolean {
  // Per PDF spec, %PDF- header must appear within the first 1024 bytes.
  const limit = Math.min(bytes.length - 5, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

function touchCache(fileId: string, entry: CacheEntry) {
  pdfBufferCache.delete(fileId);
  pdfBufferCache.set(fileId, entry);
}

function storeInCache(fileId: string, buffer: ArrayBuffer) {
  const bytes = buffer.byteLength;
  if (bytes > MAX_CACHE_BYTES) return;

  const existing = pdfBufferCache.get(fileId);
  if (existing) {
    totalCachedBytes -= existing.bytes;
    pdfBufferCache.delete(fileId);
  }

  while (
    (pdfBufferCache.size >= MAX_CACHE_FILES || totalCachedBytes + bytes > MAX_CACHE_BYTES) &&
    pdfBufferCache.size > 0
  ) {
    const oldestKey = pdfBufferCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = pdfBufferCache.get(oldestKey);
    if (oldest) totalCachedBytes -= oldest.bytes;
    pdfBufferCache.delete(oldestKey);
  }

  pdfBufferCache.set(fileId, { buffer, bytes });
  totalCachedBytes += bytes;
}

export function getCachedPdfBuffer(fileId: string): ArrayBuffer | null {
  const entry = pdfBufferCache.get(fileId);
  if (!entry) return null;
  touchCache(fileId, entry);
  return entry.buffer;
}

export function isKnownNonPdf(fileId: string): boolean {
  return knownNonPdfIds.has(fileId);
}

export function markNonPdf(fileId: string): void {
  knownNonPdfIds.add(fileId);
}

export function warmThumbnail(fileId: string): void {
  if (!fileId || warmedThumbs.has(fileId)) return;
  if (warmedThumbs.size > 80) {
    const first = warmedThumbs.values().next().value;
    if (first) warmedThumbs.delete(first);
  }
  warmedThumbs.add(fileId);
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  img.src = getDriveThumbUrl(fileId, 1200);
}

function shouldSaveData(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData);
}

export function preloadPdfModule(): void {
  if (pdfModulePreloaded) return;
  pdfModulePreloaded = true;
  void import('../components/PdfViewer').catch(() => {
    pdfModulePreloaded = false;
  });
}

function concatChunks(chunks: Uint8Array[], totalLength: number): ArrayBuffer {
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

/**
 * Fetches a PDF directly from Google Drive (CORS `ACAO: *`) with streaming progress,
 * verifies its `%PDF-` magic header, deduplicates concurrent calls, and caches it in LRU memory.
 */
export function fetchPdfBuffer(
  fileId: string,
  options?: {
    onProgress?: ProgressListener;
    isPrefetch?: boolean;
  },
): Promise<ArrayBuffer | null> {
  const cached = getCachedPdfBuffer(fileId);
  if (cached) {
    options?.onProgress?.(cached.byteLength, cached.byteLength);
    return Promise.resolve(cached);
  }

  if (knownNonPdfIds.has(fileId)) {
    return Promise.resolve(null);
  }

  const existing = inFlight.get(fileId);
  if (existing) {
    if (!options?.isPrefetch) {
      // Promote prefetch to active view so large files continue downloading
      existing.isPrefetch = false;
    }
    if (options?.onProgress) {
      existing.listeners.add(options.onProgress);
      if (existing.loaded > 0 || existing.total > 0) {
        options.onProgress(existing.loaded, existing.total);
      }
    }
    return existing.promise;
  }

  const entry: InFlightRequest = {
    promise: Promise.resolve(null),
    listeners: new Set(),
    loaded: 0,
    total: 0,
    isPrefetch: Boolean(options?.isPrefetch),
  };
  if (options?.onProgress) {
    entry.listeners.add(options.onProgress);
  }

  const notify = (loaded: number, total: number) => {
    entry.loaded = loaded;
    entry.total = total;
    for (const listener of entry.listeners) {
      listener(loaded, total);
    }
  };

  entry.promise = (async () => {
    try {
      const response = await fetch(getDriveDirectUrl(fileId), {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });

      if (!response.ok) return null;

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html')) {
        knownNonPdfIds.add(fileId);
        return null;
      }

      const contentLength = Number(response.headers.get('content-length') ?? '0');
      const total = Number.isFinite(contentLength) && contentLength > 0 ? contentLength : 0;

      // Cancel overly large background prefetches so hover never burns bandwidth.
      if (entry.isPrefetch && total > MAX_PREFETCH_BYTES) {
        void response.body?.cancel().catch(() => {});
        return null;
      }

      if (!response.body) {
        const buffer = await response.arrayBuffer();
        if (!hasPdfMagic(new Uint8Array(buffer))) {
          knownNonPdfIds.add(fileId);
          return null;
        }
        storeInCache(fileId, buffer);
        notify(buffer.byteLength, buffer.byteLength);
        return buffer;
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      let checkedHeader = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        if (!checkedHeader) {
          if (value.byteLength >= 5 || loaded + value.byteLength >= 5) {
            const probe =
              chunks.length === 0
                ? value
                : new Uint8Array(concatChunks([...chunks, value], loaded + value.byteLength));
            if (!hasPdfMagic(probe)) {
              knownNonPdfIds.add(fileId);
              void reader.cancel().catch(() => {});
              return null;
            }
            checkedHeader = true;
          }
        }

        if (entry.isPrefetch && loaded + value.byteLength > MAX_PREFETCH_BYTES) {
          void reader.cancel().catch(() => {});
          return null;
        }

        chunks.push(value);
        loaded += value.byteLength;
        notify(loaded, total);
      }

      if (loaded === 0) return null;
      const buffer = concatChunks(chunks, loaded);
      if (!checkedHeader && !hasPdfMagic(new Uint8Array(buffer))) {
        knownNonPdfIds.add(fileId);
        return null;
      }

      storeInCache(fileId, buffer);
      notify(loaded, total || loaded);
      return buffer;
    } catch {
      return null;
    } finally {
      inFlight.delete(fileId);
    }
  })();

  inFlight.set(fileId, entry);
  return entry.promise;
}

export function prefetchDriveFile(fileId: string, mime = ''): void {
  if (!fileId) return;
  warmThumbnail(fileId);
  if (shouldSaveData()) return;
  if (isKnownNonPdfMime(mime) || knownNonPdfIds.has(fileId)) return;
  preloadPdfModule();
  if (pdfBufferCache.has(fileId) || inFlight.has(fileId)) return;
  void fetchPdfBuffer(fileId, { isPrefetch: true });
}
