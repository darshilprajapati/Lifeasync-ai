import apiClient, { API_BASE_URL } from '../api/apiClient';

const STORAGE_KEY = 'lifesync_last_daily_activation';
const WARMUP_SESSION_KEY = 'lifesync_last_warmup_ts';
const WARMUP_TIMEOUT_MS = 45000;
const WARMUP_COOLDOWN_MS = 60000;

let hasTriggeredInitialWarmup = false;

/**
 * Triggers a single lightweight, non-blocking background request to wake up
 * the Render backend instance as soon as the website opens.
 * - Reuses API_BASE_URL from apiClient configuration.
 * - Uses native fetch with credentials: 'omit' and no custom headers to avoid CORS preflight or apiClient error toasts.
 * - Guarded by both a module-level flag and a 60s sessionStorage cooldown so React StrictMode,
 *   re-renders, route changes, and rapid refreshes never spam Render or trigger 429 rate limits.
 * - Never throws, retries, or blocks UI rendering.
 */
export function triggerBackendWarmup(): void {
  if (typeof window === 'undefined' || hasTriggeredInitialWarmup) {
    return;
  }
  hasTriggeredInitialWarmup = true;

  try {
    const lastWarmupRaw = window.sessionStorage.getItem(WARMUP_SESSION_KEY);
    const lastWarmupTs = lastWarmupRaw ? Number(lastWarmupRaw) : 0;
    if (Number.isFinite(lastWarmupTs) && Date.now() - lastWarmupTs < WARMUP_COOLDOWN_MS) {
      return;
    }
    window.sessionStorage.setItem(WARMUP_SESSION_KEY, String(Date.now()));
  } catch {
    // Ignore storage access errors in restricted privacy modes
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), WARMUP_TIMEOUT_MS);

  void fetch(`${API_BASE_URL}/api/ping`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'omit',
    signal: controller.signal,
  })
    .catch(() => {
      // Intentionally swallow errors: warm-up must never surface toasts, popups, or console noise
    })
    .finally(() => {
      window.clearTimeout(timeoutId);
    });
}

/**
 * Sends a non-blocking keep-alive ping to the backend API to wake up Render and Neon PostgreSQL.
 * Uses /api/system/ping to keep services active without dispatching duplicate status emails.
 */
export async function triggerDailyDatabaseActivation(): Promise<void> {
  const todayStr = new Date().toISOString().split('T')[0];
  const lastExecuted = localStorage.getItem(STORAGE_KEY);

  if (lastExecuted === todayStr) {
    return; // Already executed today on this client
  }

  try {
    console.log('[LifeSync Keep-Alive] Triggering database wake-up ping...');
    await apiClient.get('/api/system/ping', {
      timeout: 30000,
    });

    localStorage.setItem(STORAGE_KEY, todayStr);
    console.log('[LifeSync Keep-Alive] Wake-up ping succeeded.');
  } catch (error) {
    // Non-blocking; fails silently on UI while server boots up
    console.warn('[LifeSync Keep-Alive] Wake-up ping sent:', error);
  }
}

/**
 * Initializes automatic scheduling:
 * 1. Checks on initial mount.
 * 2. Checks periodically every 15 minutes to fire when 12:00 PM arrives.
 */
export function setupNoonKeepAliveScheduler(): () => void {
  const evaluate = () => {
    const now = new Date();
    // If it is 12:00 PM (12:00) or later, trigger the daily activation
    if (now.getHours() >= 12) {
      triggerDailyDatabaseActivation();
    }
  };

  evaluate();
  const intervalId = window.setInterval(evaluate, 15 * 60 * 1000);

  return () => {
    window.clearInterval(intervalId);
  };
}
