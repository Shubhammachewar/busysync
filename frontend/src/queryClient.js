import { QueryClient } from '@tanstack/react-query';

const STORAGE_KEY = 'busysync_rq_cache_v1';
const MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
const MAX_PAYLOAD_CHARS = 1_500_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 90000, // 90 seconds fresh data for maximum UI responsiveness
      gcTime: MAX_AGE_MS,
      retry: 1,
      networkMode: 'offlineFirst',
    },
  },
});

// Hydrate cached queries on full page refresh so dashboards render instantly
try {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const now = Date.now();
      if (parsed && Array.isArray(parsed.entries)) {
        for (const entry of parsed.entries) {
          if (entry && entry.queryKey && entry.data !== undefined && now - (entry.updatedAt || 0) < MAX_AGE_MS) {
            queryClient.setQueryData(entry.queryKey, entry.data, { updatedAt: entry.updatedAt });
          }
        }
      }
    }
  }
} catch {
  // Ignore corrupted cache
}

function persistQueryCache() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const now = Date.now();
    const entries = [];
    for (const q of queryClient.getQueryCache().getAll()) {
      const { status, data, dataUpdatedAt } = q.state;
      if (status === 'success' && data !== undefined && now - dataUpdatedAt < MAX_AGE_MS) {
        entries.push({ queryKey: q.queryKey, data, updatedAt: dataUpdatedAt });
      }
    }
    const serialized = JSON.stringify({ entries });
    if (serialized.length <= MAX_PAYLOAD_CHARS) {
      window.sessionStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', persistQueryCache);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistQueryCache();
  });
}

export default queryClient;
