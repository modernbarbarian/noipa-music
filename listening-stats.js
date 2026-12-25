/* Локальная статистика прослушиваний медиатеки.
   Чистый UMD-модуль без DOM и сети: используется приложением и Node-тестами. */
(function initListeningStats(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NoipaListeningStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createListeningStats() {
  'use strict';

  const STORAGE_KEY = 'noipa.listeningStats.v1';
  const DEFAULT_SWIPE_THRESHOLD = 80;
  const MAX_LISTEN_SECONDS = 30;
  const FLUSH_INTERVAL_MS = 5000;
  const MAX_KEY_LENGTH = 512;
  const MAX_PLAY_COUNT = 1000000;
  const MAX_LISTEN_MS = Number.MAX_SAFE_INTEGER;
  const MAX_TIMESTAMP = Number.MAX_SAFE_INTEGER;
  const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  const EMPTY_ENTRY = Object.freeze({
    playCount: 0,
    listenMs: 0,
    lastPlayedAt: 0,
    lastReviewedAt: 0,
  });

  function normalizeKey(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return '';
    const key = String(value).trim();
    if (!key || key.length > MAX_KEY_LENGTH || UNSAFE_KEYS.has(key)) return '';
    return key;
  }

  function normalizeInteger(value, max) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return 0;
    return Math.min(Math.floor(number), max);
  }

  function normalizeRoundedInteger(value, max) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return 0;
    return Math.min(Math.round(number), max);
  }

  function normalizeTimestamp(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return 0;
    return Math.min(Math.floor(number), MAX_TIMESTAMP);
  }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const entry = {
      playCount: normalizeInteger(raw.playCount, MAX_PLAY_COUNT),
      listenMs: normalizeRoundedInteger(raw.listenMs, MAX_LISTEN_MS),
      lastPlayedAt: normalizeTimestamp(raw.lastPlayedAt),
      lastReviewedAt: normalizeTimestamp(raw.lastReviewedAt),
    };
    if (!entry.playCount && !entry.listenMs && !entry.lastPlayedAt && !entry.lastReviewedAt) return null;
    return entry;
  }

  function cloneEntry(entry) {
    return {
      playCount: entry.playCount,
      listenMs: entry.listenMs,
      lastPlayedAt: entry.lastPlayedAt,
      lastReviewedAt: entry.lastReviewedAt,
    };
  }

  function normalizeStats(raw) {
    const result = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
    let keys;
    try {
      keys = Object.keys(raw);
    } catch (_) {
      return result;
    }
    for (const rawKey of keys) {
      const key = normalizeKey(rawKey);
      if (!key) continue;
      let rawEntry;
      try {
        rawEntry = raw[rawKey];
      } catch (_) {
        continue;
      }
      const entry = normalizeEntry(rawEntry);
      if (entry) result[key] = entry;
    }
    return result;
  }

  function safeGetStorage(storage) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    return storage;
  }

  function readStats(storage) {
    const store = safeGetStorage(storage);
    if (!store) return {};
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return {};
      return normalizeStats(JSON.parse(raw));
    } catch (_) {
      return {};
    }
  }

  function writeStats(storage, stats) {
    const store = safeGetStorage(storage);
    if (!store || typeof store.setItem !== 'function') return false;
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(normalizeStats(stats)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function pruneStats(stats, trackIds) {
    const normalized = normalizeStats(stats);
    if (!trackIds || typeof trackIds[Symbol.iterator] !== 'function') return {};
    const allowed = new Set();
    for (const id of trackIds) {
      const key = normalizeKey(id);
      if (key) allowed.add(key);
    }
    const result = {};
    for (const key of Object.keys(normalized)) {
      if (allowed.has(key)) result[key] = cloneEntry(normalized[key]);
    }
    return result;
  }

  function applyListening(stats, trackId, changes = {}) {
    const result = normalizeStats(stats);
    const key = normalizeKey(trackId);
    if (!key) return result;

    const listenedMs = Number(changes && changes.listenedMs);
    const playCount = Number(changes && changes.countPlay);
    const addedMs = Number.isFinite(listenedMs) && listenedMs > 0
      ? Math.min(Math.round(listenedMs), MAX_LISTEN_MS)
      : 0;
    const addedPlays = Number.isFinite(playCount) && playCount > 0
      ? Math.min(Math.floor(playCount), MAX_PLAY_COUNT)
      : 0;
    if (!addedMs && !addedPlays) return result;

    const current = result[key] ? cloneEntry(result[key]) : cloneEntry(EMPTY_ENTRY);
    current.playCount = Math.min(MAX_PLAY_COUNT, current.playCount + addedPlays);
    current.listenMs = Math.min(MAX_LISTEN_MS, current.listenMs + addedMs);
    const at = changes && Object.prototype.hasOwnProperty.call(changes, 'at')
      ? normalizeTimestamp(changes.at)
      : Date.now();
    current.lastPlayedAt = at;
    result[key] = current;
    return result;
  }

  function markReviewed(stats, trackId, at = Date.now()) {
    const result = normalizeStats(stats);
    const key = normalizeKey(trackId);
    if (!key) return result;
    const current = result[key] ? cloneEntry(result[key]) : cloneEntry(EMPTY_ENTRY);
    current.lastReviewedAt = normalizeTimestamp(at);
    result[key] = current;
    return result;
  }

  function removeTrackStats(stats, trackId) {
    const result = normalizeStats(stats);
    const key = normalizeKey(trackId);
    if (key) delete result[key];
    return result;
  }

  function getListenThresholdMs(durationSeconds) {
    const duration = Number(durationSeconds);
    if (!Number.isFinite(duration) || duration <= 0) return MAX_LISTEN_SECONDS * 1000;
    return Math.min(MAX_LISTEN_SECONDS * 1000, Math.max(1000, Math.round(duration * 500)));
  }

  function getFavoriteTrack(tracks, stats) {
    if (!Array.isArray(tracks) || !tracks.length) return null;
    const normalized = normalizeStats(stats);
    let favorite = null;
    let favoriteStats = null;
    for (const track of tracks) {
      if (!track || typeof track !== 'object') continue;
      const key = normalizeKey(track.id);
      if (!key) continue;
      const entry = normalized[key];
      if (!entry || entry.playCount <= 0) continue;
      if (
        !favoriteStats
        || entry.playCount > favoriteStats.playCount
        || (entry.playCount === favoriteStats.playCount && entry.listenMs > favoriteStats.listenMs)
        || (entry.playCount === favoriteStats.playCount
          && entry.listenMs === favoriteStats.listenMs
          && entry.lastPlayedAt > favoriteStats.lastPlayedAt)
      ) {
        favorite = track;
        favoriteStats = entry;
      }
    }
    return favorite;
  }

  function rankSecondChance(tracks, stats) {
    if (!Array.isArray(tracks) || !tracks.length) return [];
    const normalized = normalizeStats(stats);
    return tracks
      .map((track, index) => {
        const key = track && normalizeKey(track.id);
        const entry = key && normalized[key] ? normalized[key] : EMPTY_ENTRY;
        return {
          track,
          index,
          playCount: entry.playCount,
          listenMs: entry.listenMs,
          lastReviewedAt: entry.lastReviewedAt,
          lastPlayedAt: entry.lastPlayedAt,
        };
      })
      .sort((a, b) => (
        a.playCount - b.playCount
        || a.listenMs - b.listenMs
        || a.lastReviewedAt - b.lastReviewedAt
        || a.lastPlayedAt - b.lastPlayedAt
        || a.index - b.index
      ))
      .map((item) => item.track);
  }

  function resolveSwipe(deltaX, threshold = DEFAULT_SWIPE_THRESHOLD) {
    const delta = Number(deltaX);
    if (!Number.isFinite(delta)) return null;
    const rawThreshold = Number(threshold);
    const limit = Number.isFinite(rawThreshold) && rawThreshold > 0
      ? rawThreshold
      : DEFAULT_SWIPE_THRESHOLD;
    if (delta >= limit) return 'keep';
    if (delta <= -limit) return 'delete';
    return null;
  }

  return Object.freeze({
    STORAGE_KEY,
    DEFAULT_SWIPE_THRESHOLD,
    MAX_LISTEN_SECONDS,
    FLUSH_INTERVAL_MS,
    normalizeStats,
    readStats,
    writeStats,
    pruneStats,
    applyListening,
    markReviewed,
    removeTrackStats,
    getListenThresholdMs,
    getFavoriteTrack,
    rankSecondChance,
    resolveSwipe,
  });
});
