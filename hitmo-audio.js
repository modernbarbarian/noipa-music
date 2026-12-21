/*
 * hitmo-audio.js — чистый выбор прямых и прокси-кандидатов для Hitmo/HitmoX.
 * Без DOM и сети: используется в браузере (globalThis.NoipaHitmoAudio)
 * и в Node-тестах (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoipaHitmoAudio = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIRECT_PLAY_TIMEOUT_MS = 4500;
  const DIRECT_DOWNLOAD_CONNECT_TIMEOUT_MS = 6000;
  const HITMO_DOWNLOAD_HOST_RE = /^[pd]\d+\.hitmo\.net$/i;
  const HITMOX_DOWNLOAD_HOST_RE = /^cdn\d*\.deliciousoranges\.com$/i;

  function isAllowedDirectAudioUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    let parsed;
    try { parsed = new URL(rawUrl.trim()); } catch { return false; }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) return false;

    const hostname = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (HITMO_DOWNLOAD_HOST_RE.test(hostname)) return path.endsWith('.mp3');
    if (HITMOX_DOWNLOAD_HOST_RE.test(hostname)) {
      const normalized = path.replace(/^\/s\d+\/ (?=get\/)/, '/').replace(/^\/s\d+\/ (?=get\/)/, '/');
      const clean = normalized.replace(/^\/s\d+\/(?=get\/)/, '/');
      return (clean.startsWith('/get/music/') || clean.startsWith('/get/cuts/')) && clean.endsWith('.mp3');
    }
    if (hostname === 'ru.hitmox.net' || hostname === 'www.ru.hitmox.net') {
      const get = path.startsWith('/get/music/') || path.startsWith('/get/cuts/');
      return get && (path.endsWith('.mp3') || path.endsWith('.flac') || path.endsWith('.ogg'));
    }
    return false;
  }

  function isHitmoTrack(track) {
    return Boolean(track && (
      track.source === 'Hitmo' || track.sourceName === 'Hitmo'
    ) && !isHitmoXTrack(track));
  }

  function isHitmoXTrack(track) {
    return Boolean(track && (
      track.source === 'HitmoX' || track.sourceName === 'HitmoX'
    ));
  }

  function isHitmoLikeTrack(track) {
    return Boolean(track && (isHitmoTrack(track) || isHitmoXTrack(track) || track.hitmoTrackId));
  }

  function directAudioUrl(track, prefer = 'play') {
    if (!isHitmoLikeTrack(track)) return '';
    const candidates = prefer === 'download'
      ? [track.downloadUrl, track.playUrl]
      : [track.playUrl, track.downloadUrl];
    for (const candidate of candidates) {
      if (isAllowedDirectAudioUrl(candidate)) return String(candidate).trim();
    }
    return '';
  }

  function selectWorkerTarget(track, prefer = 'download') {
    if (!isHitmoLikeTrack(track)) return '';
    const candidates = prefer === 'play'
      ? [track.playUrl, track.downloadUrl]
      : [track.downloadUrl, track.playUrl];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    }
    return '';
  }

  function buildProxyUrl(workerBase, target) {
    const base = String(workerBase || '').replace(/\/+$/, '');
    return base && target ? `${base}/hitmo-download?url=${encodeURIComponent(target)}` : '';
  }

  function buildAudioCandidates(track, options = {}) {
    if (!isHitmoLikeTrack(track)) return [];
    const prefer = options.prefer === 'download' ? 'download' : 'play';
    const direct = directAudioUrl(track, prefer);
    const target = selectWorkerTarget(track, prefer);
    const proxy = buildProxyUrl(options.workerBase, target);
    const candidates = [];
    if (direct) candidates.push({ kind: 'direct', url: direct, source: isHitmoXTrack(track) ? 'HitmoX' : 'Hitmo' });
    if (proxy) candidates.push({ kind: 'proxy', url: proxy, source: isHitmoXTrack(track) ? 'HitmoX' : 'Hitmo' });
    return candidates;
  }

  function buildDownloadCandidates(track, options = {}) {
    return buildAudioCandidates(track, { workerBase: options.workerBase, prefer: 'download' });
  }

  return {
    DIRECT_PLAY_TIMEOUT_MS,
    DIRECT_DOWNLOAD_CONNECT_TIMEOUT_MS,
    HITMO_DOWNLOAD_HOST_RE,
    HITMOX_DOWNLOAD_HOST_RE,
    isAllowedDirectAudioUrl,
    isHitmoTrack,
    isHitmoXTrack,
    isHitmoLikeTrack,
    directAudioUrl,
    selectWorkerTarget,
    buildAudioCandidates,
    buildDownloadCandidates,
  };
});
