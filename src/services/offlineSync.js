/**
 * MRT Gold - Offline Sync Queue Service
 * Manages client-side offline queued operations (batch imports, payments, etc.)
 * Automatically detects when connectivity resumes and synchronizes with server.
 */
import { api } from './api.js';

const OFFLINE_IMPORT_QUEUE_KEY = 'MRT Gold_offline_import_queue';

export function getOfflineImportQueue() {
  try {
    const raw = localStorage.getItem(OFFLINE_IMPORT_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflineImportQueue(queue) {
  try {
    localStorage.setItem(OFFLINE_IMPORT_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage errors
  }
}

export function queueOfflineImport(importEntry) {
  const current = getOfflineImportQueue();
  current.push({
    ...importEntry,
    id: 'offline-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6),
    queuedAt: new Date().toISOString()
  });
  saveOfflineImportQueue(current);
}

/**
 * Flushes all pending offline queued items to the server
 * @param {Function} onProgress callback reporting sync status
 * @returns {Promise<{ syncedCount: number, errors: Array }>}
 */
export async function flushOfflineQueue(onProgress = () => {}) {
  const queue = getOfflineImportQueue();
  if (!queue || queue.length === 0) {
    return { syncedCount: 0, errors: [] };
  }

  let syncedCount = 0;
  const remainingQueue = [];
  const errors = [];

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    try {
      if (item.type === 'loan') {
        await api.batchImportPledges(item.records);
        syncedCount += item.records?.length || 1;
      } else if (item.type === 'repledge') {
        await api.batchImportRepledges(item.records);
        syncedCount += item.records?.length || 1;
      }
      onProgress({ current: i + 1, total: queue.length, item });
    } catch (err) {
      errors.push({ item, error: err.message });
      // Keep in queue for next retry
      remainingQueue.push(item);
    }
  }

  saveOfflineImportQueue(remainingQueue);
  return { syncedCount, errors };
}

/**
 * Initializes automatic online/offline listeners
 * @param {Function} onSyncCompleted callback called when queue sync finishes
 * @returns {Function} cleanup function to remove listeners
 */
export function initOfflineSyncListener(onSyncCompleted = () => {}) {
  const handleOnline = async () => {
    try {
      const result = await flushOfflineQueue();
      if (result.syncedCount > 0) {
        onSyncCompleted({
          success: true,
          count: result.syncedCount,
          message: `Synced ${result.syncedCount} queued records with the server.`
        });
      }
    } catch (err) {
      onSyncCompleted({
        success: false,
        count: 0,
        message: `Offline sync attempt failed: ${err.message}`
      });
    }
  };

  window.addEventListener('online', handleOnline);

  // If already online at startup, attempt flush once
  if (navigator.onLine) {
    handleOnline();
  }

  return () => {
    window.removeEventListener('online', handleOnline);
  };
}

export default {
  getOfflineImportQueue,
  saveOfflineImportQueue,
  queueOfflineImport,
  flushOfflineQueue,
  initOfflineSyncListener
};
