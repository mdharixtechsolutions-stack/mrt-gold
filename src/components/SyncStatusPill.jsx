import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, RefreshCw, CheckCircle2 } from 'lucide-react';
import { subscribeSyncStatus } from '../services/syncEngine.js';

/**
 * Non-intrusive, subtle status pill showing real-time connectivity and zero-click auto-sync state.
 * Never displays blocking modals or forced manual prompts.
 */
export default function SyncStatusPill({ branchName = 'Main Branch', className = '' }) {
  const [syncState, setSyncState] = useState({
    isOnline: true,
    isSyncing: false,
    outboxCount: 0,
    lastSyncedAt: Date.now()
  });

  useEffect(() => {
    const unsubscribe = subscribeSyncStatus((state) => {
      setSyncState(state);
    });
    return unsubscribe;
  }, []);

  const { isOnline, isSyncing, outboxCount } = syncState;

  if (isSyncing) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold transition-all select-none ${className}`}
        title={`Zero-Click Auto-Syncing ${outboxCount} offline record(s) to server...`}
      >
        <RefreshCw className="w-3 h-3 text-amber-600 animate-spin shrink-0" />
        <span className="hidden sm:inline">Auto-Syncing{outboxCount > 0 ? ` (${outboxCount} left)...` : '...'}</span>
        <span className="sm:hidden">Syncing...</span>
      </div>
    );
  }

  if (!isOnline) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold transition-all select-none ${className}`}
        title={`Offline mode active. All records are safely saved locally and will auto-sync when connection resumes.`}
      >
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
        </span>
        <span className="hidden sm:inline">
          Offline • Auto-Saving Locally{outboxCount > 0 ? ` (${outboxCount} queued)` : ''}
        </span>
        <span className="sm:hidden">Offline{outboxCount > 0 ? ` (${outboxCount})` : ''}</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold transition-all select-none ${className}`}
      title={`Online and synchronized with database for ${branchName}.`}
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
      </span>
      <span className="hidden sm:inline">Online • Synced</span>
      <span className="sm:hidden">Online</span>
    </div>
  );
}
