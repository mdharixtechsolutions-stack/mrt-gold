/**
 * MRT Gold - Zero-Click Hybrid Offline & Online Auto-Sync Engine
 * Provides seamless background heartbeat, automatic connectivity detection,
 * and zero-click FIFO queue flushing with branch-aware conflict-free consolidation.
 */
import localDb from './localDb.js';
import { getStoredToken } from './api.js';

let isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
let isSyncing = false;
let outboxCount = 0;
let lastSyncedAt = Date.now();
const listeners = new Set();
let heartbeatTimer = null;
let onSyncSuccessCallback = null;

function notifyListeners() {
  const status = {
    isOnline,
    isSyncing,
    outboxCount,
    lastSyncedAt
  };
  listeners.forEach((fn) => {
    try {
      fn(status);
    } catch {}
  });
}

/**
 * Lightweight heartbeat to verify real network reachability to backend
 */
export async function checkBackendReachability() {
  if (typeof fetch === 'undefined') return false;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return res.ok;
  } catch {
    clearTimeout(timeoutId);
    return false;
  }
}

/**
 * Flushes all pending outbox items to backend database in FIFO order
 */
export async function flushOutbox() {
  if (isSyncing) return;

  const items = await localDb.getPendingOutbox();
  outboxCount = items.length;

  if (items.length === 0) {
    notifyListeners();
    return;
  }

  // Verify backend is actually reachable before starting flush
  const reachable = await checkBackendReachability();
  if (!reachable) {
    isOnline = false;
    notifyListeners();
    return;
  }

  isOnline = true;
  isSyncing = true;
  notifyListeners();

  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    // Process in batches of 20
    const batchSize = 20;
    for (let i = 0; i < items.length; i += batchSize) {
      const chunk = items.slice(i, i + batchSize);

      const res = await fetch('/api/sync/outbox', {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: chunk })
      });

      if (!res.ok) {
        throw new Error(`Sync failed with status ${res.status}`);
      }

      const data = await res.json();
      if (data && Array.isArray(data.results)) {
        for (const r of data.results) {
          if (r.status === 'synced' || r.status === 'duplicate') {
            await localDb.markOutboxSynced(r.clientTxnId);
          }
        }
      }
    }

    lastSyncedAt = Date.now();
    const remaining = await localDb.getPendingOutbox();
    outboxCount = remaining.length;

    if (typeof onSyncSuccessCallback === 'function') {
      onSyncSuccessCallback({ count: items.length });
    }
  } catch (err) {
    // Keep in queue for next auto-retry heartbeat
    console.warn('[MRT Gold Auto-Sync Note]: Temporary sync retry scheduled:', err.message);
  } finally {
    isSyncing = false;
    const remaining = await localDb.getPendingOutbox();
    outboxCount = remaining.length;
    notifyListeners();
  }
}

/**
 * Enqueue an operational mutation locally and auto-flush if connected
 */
export async function enqueueAction(actionType, payload, branchId = 1) {
  const clientTxnId = `txn-b${branchId}-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

  const outboxEntry = await localDb.enqueueOutbox({
    clientTxnId,
    branchId: Number(branchId),
    actionType,
    payload
  });

  outboxCount = await localDb.getOutboxCount();
  notifyListeners();

  // Trigger zero-click auto-sync immediately if we believe we're online
  if (isOnline && !isSyncing) {
    flushOutbox();
  }

  return outboxEntry;
}

/**
 * Initializes the zero-click background sync engine
 */
export function initSyncEngine({ onSyncSuccess } = {}) {
  if (onSyncSuccess) {
    onSyncSuccessCallback = onSyncSuccess;
  }

  localDb.getOutboxCount().then((count) => {
    outboxCount = count;
    notifyListeners();
  });

  const handleOnline = async () => {
    const reachable = await checkBackendReachability();
    isOnline = reachable;
    notifyListeners();
    if (reachable) {
      flushOutbox();
    }
  };

  const handleOffline = () => {
    isOnline = false;
    notifyListeners();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }

  // Periodic heartbeat
  const runHeartbeat = async () => {
    const reachable = await checkBackendReachability();
    const stateChanged = reachable !== isOnline;
    isOnline = reachable;

    outboxCount = await localDb.getOutboxCount();

    if (stateChanged || (reachable && outboxCount > 0 && !isSyncing)) {
      notifyListeners();
      if (reachable && outboxCount > 0) {
        flushOutbox();
      }
    }

    // Faster polling when offline or pending items exist
    const interval = !isOnline || outboxCount > 0 ? 6000 : 25000;
    heartbeatTimer = setTimeout(runHeartbeat, interval);
  };

  runHeartbeat();

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    }
    if (heartbeatTimer) clearTimeout(heartbeatTimer);
  };
}

/**
 * Subscribe to sync engine status changes
 */
export function subscribeSyncStatus(fn) {
  listeners.add(fn);
  fn({
    isOnline,
    isSyncing,
    outboxCount,
    lastSyncedAt
  });

  return () => {
    listeners.delete(fn);
  };
}

export function getSyncStatus() {
  return {
    isOnline,
    isSyncing,
    outboxCount,
    lastSyncedAt
  };
}

export default {
  initSyncEngine,
  subscribeSyncStatus,
  getSyncStatus,
  enqueueAction,
  flushOutbox,
  checkBackendReachability
};
