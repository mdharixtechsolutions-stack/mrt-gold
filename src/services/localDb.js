/**
 * MRT Gold - Resilient Local IndexedDB & Storage Engine
 * High-performance browser-native persistence for offline-first operations.
 * Transparently falls back to localStorage / in-memory store if IndexedDB is unavailable.
 */

const DB_NAME = 'MRT Gold_offline_db';
const DB_VERSION = 2;
const STORES = {
  CACHE: 'cache',
  OUTBOX: 'outbox',
  IDEMPOTENCY: 'idempotency'
};

let dbInstance = null;
let dbInitPromise = null;

// In-memory fallback if IndexedDB is restricted
const memoryFallback = {
  cache: new Map(),
  outbox: new Map(),
  idempotency: new Set()
};

function hasIndexedDB() {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

/**
 * Initializes or returns the open IndexedDB instance
 */
export async function getDb() {
  if (dbInstance) return dbInstance;
  if (!hasIndexedDB()) return null;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORES.CACHE)) {
          db.createObjectStore(STORES.CACHE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORES.OUTBOX)) {
          const outboxStore = db.createObjectStore(STORES.OUTBOX, { keyPath: 'clientTxnId' });
          outboxStore.createIndex('by_branch', 'branchId', { unique: false });
          outboxStore.createIndex('by_created', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.IDEMPOTENCY)) {
          db.createObjectStore(STORES.IDEMPOTENCY, { keyPath: 'clientTxnId' });
        }
      };

      req.onsuccess = (e) => {
        dbInstance = e.target.result;
        resolve(dbInstance);
      };

      req.onerror = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return dbInitPromise;
}

/**
 * Save collection cache (e.g. pledges, customers) with branch scoping
 */
export async function setCachedData(collectionKey, data, branchId = 'all') {
  const cacheKey = `${collectionKey}_${branchId}`;
  const record = { key: cacheKey, collectionKey, branchId, data, updatedAt: Date.now() };

  const db = await getDb();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORES.CACHE], 'readwrite');
        const store = tx.objectStore(STORES.CACHE);
        store.put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  // Fallback to memory & localStorage
  try {
    memoryFallback.cache.set(cacheKey, record);
    localStorage.setItem(`p360_cache_${cacheKey}`, JSON.stringify(record));
  } catch {}
  return true;
}

/**
 * Retrieve cached collection data
 */
export async function getCachedData(collectionKey, branchId = 'all') {
  const cacheKey = `${collectionKey}_${branchId}`;
  const db = await getDb();

  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORES.CACHE], 'readonly');
        const store = tx.objectStore(STORES.CACHE);
        const req = store.get(cacheKey);
        req.onsuccess = () => {
          resolve(req.result ? req.result.data : null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  // Fallback
  if (memoryFallback.cache.has(cacheKey)) {
    return memoryFallback.cache.get(cacheKey)?.data || null;
  }
  try {
    const raw = localStorage.getItem(`p360_cache_${cacheKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed.data || null;
    }
  } catch {}
  return null;
}

/**
 * Enqueue a mutation to the Outbox queue
 */
export async function enqueueOutbox(item) {
  const outboxEntry = {
    clientTxnId: item.clientTxnId || `txn-${item.branchId || 1}-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    branchId: item.branchId || 1,
    actionType: item.actionType,
    payload: item.payload,
    createdAt: item.createdAt || Date.now(),
    attempts: 0,
    status: 'pending'
  };

  const db = await getDb();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORES.OUTBOX], 'readwrite');
        const store = tx.objectStore(STORES.OUTBOX);
        store.put(outboxEntry);
        tx.oncomplete = () => resolve(outboxEntry);
        tx.onerror = () => resolve(outboxEntry);
      } catch {
        resolve(outboxEntry);
      }
    });
  }

  // Fallback
  memoryFallback.outbox.set(outboxEntry.clientTxnId, outboxEntry);
  try {
    const list = getFallbackOutboxList();
    list.push(outboxEntry);
    localStorage.setItem('p360_outbox_queue', JSON.stringify(list));
  } catch {}
  return outboxEntry;
}

/**
 * Retrieve all pending outbox entries in chronological order
 */
export async function getPendingOutbox() {
  const db = await getDb();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORES.OUTBOX], 'readonly');
        const store = tx.objectStore(STORES.OUTBOX);
        const req = store.getAll();
        req.onsuccess = () => {
          const list = req.result || [];
          list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
          resolve(list);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  return getFallbackOutboxList();
}

/**
 * Remove an item from the Outbox after successful sync and record idempotency
 */
export async function markOutboxSynced(clientTxnId) {
  const db = await getDb();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORES.OUTBOX, STORES.IDEMPOTENCY], 'readwrite');
        tx.objectStore(STORES.OUTBOX).delete(clientTxnId);
        tx.objectStore(STORES.IDEMPOTENCY).put({ clientTxnId, syncedAt: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  memoryFallback.outbox.delete(clientTxnId);
  memoryFallback.idempotency.add(clientTxnId);
  try {
    const list = getFallbackOutboxList().filter((x) => x.clientTxnId !== clientTxnId);
    localStorage.setItem('p360_outbox_queue', JSON.stringify(list));
  } catch {}
  return true;
}

/**
 * Get total pending outbox count
 */
export async function getOutboxCount() {
  const items = await getPendingOutbox();
  return items.length;
}

function getFallbackOutboxList() {
  try {
    const raw = localStorage.getItem('p360_outbox_queue');
    const list = raw ? JSON.parse(raw) : [];
    list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return list;
  } catch {
    return Array.from(memoryFallback.outbox.values());
  }
}

export default {
  getDb,
  setCachedData,
  getCachedData,
  enqueueOutbox,
  getPendingOutbox,
  markOutboxSynced,
  getOutboxCount
};
