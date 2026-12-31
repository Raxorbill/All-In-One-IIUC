import { Catalog, type DriveIndex } from '../models/catalog';

const MAX_CATALOG_BYTES = 2_000_000;

export class Repository {
  static readonly endpoint: string = (import.meta.env.VITE_CATALOG_URL ?? '').trim();

  get cacheKey(): string {
    return `catalog:${Repository.endpoint}`;
  }

  async load(): Promise<Catalog> {
    if (Repository.endpoint.length > 0) {
      const cached = localStorage.getItem(this.cacheKey);
      if (cached) {
        try {
          return Catalog.parse(cached);
        } catch {
          localStorage.removeItem(this.cacheKey);
        }
      }
    }

    const res = await fetch('/assets/data/iiuc_data.json');
    if (!res.ok) {
      throw new Error('Could not load bundled catalog');
    }
    const raw = await res.text();
    return Catalog.parse(raw);
  }

  async loadDriveIndex(): Promise<DriveIndex> {
    try {
      const res = await fetch('/assets/data/drive_index.json');
      if (!res.ok) return {};
      const parsed = await res.json();
      return parsed && typeof parsed === 'object' ? (parsed as DriveIndex) : {};
    } catch {
      return {};
    }
  }

  async refresh(): Promise<Catalog> {
    const parsedUrl = new URL(Repository.endpoint);
    if (parsedUrl.protocol !== 'https:') {
      throw new Error('Catalog endpoint must use HTTPS');
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(parsedUrl.toString(), {
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error('Catalog unavailable');
      }
      const raw = await response.text();
      if (new Blob([raw]).size > MAX_CATALOG_BYTES) {
        throw new Error('Catalog exceeds size limit');
      }
      const catalog = Catalog.parse(raw);
      localStorage.setItem(this.cacheKey, raw);
      return catalog;
    } finally {
      window.clearTimeout(timer);
    }
  }
}
