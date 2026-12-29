import { useCallback, useSyncExternalStore } from 'react';
import { api, errorMessage } from '../api';

/*
 * One shared scratchpad per profile.
 *
 * The Planning page and the Study & Focus page both read and write the same saved
 * note (/api/planning/notes). They share this module-level store, so an edit on one
 * page shows on the other at once. Other open tabs hear about the change through a
 * BroadcastChannel, and a refetch on focus picks up edits made on another device.
 * Saves are debounced; the latest text always wins on this device.
 */

type ScratchpadStatus = 'loading' | 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

interface ScratchpadSnapshot {
  text: string;
  status: ScratchpadStatus;
  error: string | null;
  savedAt: string | null;
  ready: boolean;
}

export const SCRATCHPAD_MAX_CHARS = 20000;
const SAVE_DELAY_MS = 650;
const CHANNEL_NAME = 'cadence-scratchpad';

const INITIAL: ScratchpadSnapshot = { text: '', status: 'loading', error: null, savedAt: null, ready: false };

let snapshot: ScratchpadSnapshot = INITIAL;
let ready = false;
let loading = false;
let loadToken = 0;
let lastSaved: string | null = null;
let pendingText: string | null = null;
let saveTimer: number | null = null;
let channel: BroadcastChannel | null = null;
let subscribers = 0;
const listeners = new Set<() => void>();

function publish(next: Partial<ScratchpadSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

function clearSaveTimer() {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
}

function hasUnsavedEdits(): boolean {
  return pendingText !== null && lastSaved !== null && pendingText !== lastSaved;
}

function broadcast(text: string, updatedAt: string) {
  try {
    channel?.postMessage({ type: 'update', text, updatedAt });
  } catch {
    // The channel may be closed during sign-out. The shared store still syncs pages.
  }
}

async function load() {
  if (ready || loading) return;
  loading = true;
  const token = loadToken;
  publish({ status: 'loading', error: null });
  try {
    const response = await api<{ content: string; updatedAt: string | null }>('/api/planning/notes');
    if (token !== loadToken) return;
    ready = true;
    lastSaved = response.content;
    pendingText = response.content;
    publish({
      text: response.content,
      status: response.content ? 'saved' : 'idle',
      savedAt: response.updatedAt,
      error: null,
      ready: true,
    });
  } catch (error) {
    if (token !== loadToken) return;
    publish({ status: 'error', error: errorMessage(error) });
  } finally {
    if (token === loadToken) loading = false;
  }
}

function scheduleSave() {
  clearSaveTimer();
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void flush();
  }, SAVE_DELAY_MS);
}

async function flush(): Promise<void> {
  clearSaveTimer();
  const text = pendingText;
  if (!ready || text === null || (lastSaved !== null && text === lastSaved)) return;
  publish({ status: 'saving', error: null });
  try {
    const response = await api<{ content: string; updatedAt: string }>('/api/planning/notes', {
      method: 'PUT',
      body: { content: text },
    });
    lastSaved = text;
    if (pendingText === text) {
      publish({ status: 'saved', savedAt: response.updatedAt, error: null });
    } else {
      // More text arrived while saving: keep the indicator busy and save the rest.
      publish({ status: 'dirty', savedAt: response.updatedAt });
      scheduleSave();
    }
    broadcast(text, response.updatedAt);
  } catch (error) {
    publish({ status: 'error', error: errorMessage(error) });
  }
}

function setText(value: string) {
  if (!ready) return;
  const next = value.slice(0, SCRATCHPAD_MAX_CHARS);
  pendingText = next;
  if (next === lastSaved) {
    clearSaveTimer();
    publish({ text: next, status: next ? 'saved' : 'idle', error: null });
    return;
  }
  publish({ text: next, status: 'dirty', error: null });
  scheduleSave();
}

function retry() {
  if (!ready) {
    void load();
    return;
  }
  void flush();
}

// Adopt saved text from another tab or device, but never overwrite unsaved local edits.
function applyRemote(text: string, updatedAt: string | null) {
  if (hasUnsavedEdits()) return;
  clearSaveTimer();
  if (text === pendingText) {
    if (updatedAt) publish({ savedAt: updatedAt, status: text ? 'saved' : 'idle' });
    return;
  }
  if (!ready) {
    ready = true;
    publish({ ready: true });
  }
  lastSaved = text;
  pendingText = text;
  publish({ text, status: text ? 'saved' : 'idle', savedAt: updatedAt, error: null });
}

function onChannelMessage(event: MessageEvent) {
  const data = event.data as { type?: string; text?: string; updatedAt?: string } | null;
  if (!data || data.type !== 'update' || typeof data.text !== 'string') return;
  applyRemote(data.text, data.updatedAt ?? null);
}

async function refreshFromServer() {
  if (!ready || loading || hasUnsavedEdits()) return;
  try {
    const response = await api<{ content: string; updatedAt: string | null }>('/api/planning/notes');
    if (response.content !== pendingText) applyRemote(response.content, response.updatedAt);
  } catch {
    // Keep the local copy. The next edit or focus event tries again.
  }
}

function handleVisibility() {
  if (document.visibilityState === 'visible') void refreshFromServer();
}

// Best effort save for when the page is going away (tab close, date change, sign-out):
// text that has not reached the server yet is sent with keepalive so it is not lost.
function sendKeepalive(text: string) {
  if (typeof text !== 'string' || text.length === 0) return;
  try {
    void fetch('/api/planning/notes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: text }),
      credentials: 'same-origin',
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Nothing else to do while the page is closing.
  }
}

function flushPendingOnExit() {
  const text = pendingText;
  if (!ready || text === null || lastSaved === null || text === lastSaved) return;
  sendKeepalive(text);
}

function handlePageHide() {
  flushPendingOnExit();
}

function startSession() {
  loadToken += 1;
  ready = false;
  loading = false;
  lastSaved = null;
  pendingText = null;
  snapshot = INITIAL;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.addEventListener('message', onChannelMessage);
    } catch {
      channel = null;
    }
  }
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('focus', handleVisibility);
  window.addEventListener('pagehide', handlePageHide);
}

function stopSession() {
  // The last card unmounted (for example on a date change or sign-out). Do not drop
  // text that is still waiting for its debounce: send it before the store resets.
  flushPendingOnExit();
  loadToken += 1;
  clearSaveTimer();
  if (channel) {
    try {
      channel.close();
    } catch {
      // Already closed.
    }
    channel = null;
  }
  document.removeEventListener('visibilitychange', handleVisibility);
  window.removeEventListener('focus', handleVisibility);
  window.removeEventListener('pagehide', handlePageHide);
  ready = false;
  loading = false;
  lastSaved = null;
  pendingText = null;
  snapshot = INITIAL;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  subscribers += 1;
  if (subscribers === 1) {
    startSession();
    void load();
  }
  return () => {
    listeners.delete(listener);
    subscribers -= 1;
    if (subscribers === 0) stopSession();
  };
}

function getSnapshot() {
  return snapshot;
}

export function useScratchpad() {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const set = useCallback((text: string) => setText(text), []);
  const save = useCallback(() => flush(), []);
  const again = useCallback(() => retry(), []);
  return { ...value, setText: set, flush: save, retry: again };
}
