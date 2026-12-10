'use strict';

/* ============================================================
   «Медиатека» — локальный плеер в стиле Apple Music.
   Треки хранятся в IndexedDB, играют через <audio> + Blob URL.
   ============================================================ */

/* ================= IndexedDB ================= */

const DB_NAME = 'my-music';
const DB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';

const LAST_TRACK_KEY = 'player.lastTrack';
const SHUFFLE_KEY = 'player.shuffle';
const REPEAT_KEY = 'player.repeat';

let dbPromise = null;
let youtubeConversionActive = false;
let youtubeConversionCancelled = false;
let youtubeConversionToken = 0;
let youtubeSourceAbortController = null;
const youtubeDownloadsInFlight = new Map();

/* ================= Яндекс Музыка (сессия) =================
   Токен хранится только в сессии переменной — не сохраняется в IndexedDB/localStorage
   (принцип 3 constitutions). Перед использованием задайте YANDEX_CLIENT_ID
   (зарегистрируйте OAuth-приложение на oauth.yandex.ru) и YANDEX_WORKER_URL
   (Cloudflare Worker с эндпоинтами /yandex/*). */
const YANDEX_CLIENT_ID = ''; // <-- client ID вашего Яндекс OAuth-приложения
const YANDEX_WORKER_URL = ''; // <-- URL Cloudflare Worker, например https://noipa-music.yandex-proxy.workers.dev
let yandexToken = '';
let yandexLogin = '';
let yandexDownloadsInFlight = new Map();
let yandexDownloadAbortControllers = new Map();

// OAuth-ответ Яндекса возвращается во всплывающем окне на этот же URL с token в hash.
// Доставляем токен в opener и закрываем popup, не давая init() выполниться во popup.
let __yandexOAuthCallback = false;
(function handleYandexOAuthCallback() {
  try {
    const hash = location.hash || '';
    if (!hash.includes('access_token=') || !window.opener) return;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const token = params.get('access_token');
    if (!token) return;
    __yandexOAuthCallback = true;
    let retries = 0;
    const tryDeliver = () => {
      if (window.opener && typeof window.opener.yandexAuthComplete === 'function') {
        window.opener.yandexAuthComplete(token);
        window.close();
      } else if (retries++ < 50) {
        setTimeout(tryDeliver, 100);
      } else {
        window.close();
      }
    };
    tryDeliver();
  } catch (e) {
    // popup просто закроется
  }
})();
function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_TRACKS)) {
          database.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains(STORE_BLOBS)) {
          database.createObjectStore(STORE_BLOBS);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

async function dbRequest(storeName, mode, action) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.onabort = () => reject(transaction.error || new Error('Транзакция отменена'));
  });
}

const db = {
  get: (store, key) => dbRequest(store, 'readonly', (s) => s.get(key)),
  getAll: (store) => dbRequest(store, 'readonly', (s) => s.getAll()),
  put: (store, value, key) => dbRequest(store, 'readwrite', (s) => (key === undefined ? s.put(value) : s.put(value, key))),
  remove: (store, key) => dbRequest(store, 'readwrite', (s) => s.delete(key)),
  clear: (store) => dbRequest(store, 'readwrite', (s) => s.clear()),
};

/* ================= Язык системы ================= */

const userLang = (navigator.language || navigator.userLanguage || 'ru').toLowerCase();
const IS_RU = userLang.startsWith('ru');

const T = {
  ru: {
    emptyTitle: 'Добавьте музыку',
    emptyText: 'Выберите файлы из приложения «Файлы» — они сохранятся в медиатеке и будут играть без интернета.',
    addMusic: 'Добавить музыку',
    hint: 'MP3, M4A, WAV, FLAC. Файлы можно перекинуть на iPhone через AirDrop, Finder или сохранить из Telegram в «Файлы».',
    sectionTitle: 'Песни',
    statsEmpty: 'Пока пусто',
    searchPlaceholder: 'Поиск',
    noResults: 'Ничего не найдено',
    noAudio: 'Среди файлов нет аудио',
    addedOne: 'Песня добавлена',
    addedMany: 'Добавлено: {n} {p}',
    skipped: 'Пропущено файлов: {n}',
    quota: 'В хранилище телефона не хватает места',
    mediaError: 'Не удалось открыть медиатеку',
    fileNotFound: 'Файл не найден в хранилище',
    playbackError: 'Не удалось воспроизвести файл',
    playbackStartError: 'Не удалось запустить воспроизведение',
    removeConfirm: 'Удалить «{t}» из медиатеке?',
    removed: 'Удалено из медиатеки',
    removeError: 'Не удалось удалить песню',
    shuffleOn: 'Перемешивание включено',
    shuffleOff: 'Перемешивание выключено',
    repeatOff: 'Повтор выключен',
    repeatOne: 'Повтор одной песни',
    repeatAll: 'Повтор всей медиатеки',
    play: 'Играть',
    pause: 'Пауза',
    next: 'Следующая песня',
    prev: 'Предыдущая песня',
    shuffle: 'Перемешать',
    repeat: 'Повтор',
    closePlayer: 'Свернуть плеер',
    artistLabel: 'Аудио',
    noTitle: 'Без названия',
    downloadMp3: 'Скачать MP3',
    downloadMp3Aria: 'Скачать MP3: {t}',
    openPlay: 'Открыть и играть {t}',
    youtubeMusicSource: 'YouTube Music',
    youtubeMusicDefaultArtist: 'YouTube Music',
    youtubeMusicVideoTitle: 'видео YouTube Music',
    youtubeMusicAudioTitle: 'аудио YouTube Music',
    searchingYoutubeMusic: 'Ищем в YouTube Music…',
    youtubeMusicUnavailable: 'YouTube Music сейчас недоступен',
    youtubeAudioFormatUnavailable: 'Не удалось получить аудиоформат YouTube Music',
    youtubeAudioTrackUnavailable: 'Не удалось получить аудиодорожку YouTube Music',
    youtubeAudioVideoUnavailable: 'Не удалось получить видео со звуком YouTube Music',
    youtubeVideoUnavailable: 'Не удалось определить видео YouTube Music Music',
    youtubeAudioPlayDenied: 'Браузер не разрешил воспроизведение YouTube Music',
    youtubeAudioErrorLog: 'Ошибка YouTube Music',
    youtubeAudioSearchTitle: 'Поиск YouTube Music',
    youtubeAudioSearchHint: 'Название песни, трек или исполнитель',
    youtubeAudioSearchEmpty: 'Подходящих песен не найдено',
    youtubeAudioNothingFound: 'Ничего не найдено',
    adding: 'Добавляем {i} из {n}',
    ariaPlayTrack: 'Играть: {t}',
    ariaRemoveTrack: 'Удалить: {t}',
  },
  en: {
    emptyTitle: 'Add music',
    emptyText: 'Choose files from the "Files" app — they will be saved to the library and play offline.',
    addMusic: 'Add music',
    hint: 'MP3, M4A, WAV, FLAC. Transfer files to iPhone via AirDrop, Finder, or save from Telegram to "Files".',
    sectionTitle: 'Songs',
    statsEmpty: 'Empty',
    searchPlaceholder: 'Search',
    noResults: 'Nothing found',
    noAudio: 'No audio files found',
    addedOne: 'Song added',
    addedMany: 'Added: {n} {p}',
    skipped: 'Skipped files: {n}',
    quota: 'Not enough storage on device',
    mediaError: 'Failed to open library',
    fileNotFound: 'File not found in storage',
    playbackError: 'Failed to play file',
    playbackStartError: 'Failed to start playback',
    removeConfirm: 'Delete "{t}" from library?',
    removed: 'Removed from library',
    removeError: 'Failed to delete song',
    shuffleOn: 'Shuffle on',
    shuffleOff: 'Shuffle off',
    repeatOff: 'Repeat off',
    repeatOne: 'Repeat one',
    repeatAll: 'Repeat all',
    play: 'Play',
    pause: 'Pause',
    next: 'Next',
    prev: 'Previous',
    shuffle: 'Shuffle',
    repeat: 'Repeat',
    closePlayer: 'Minimize player',
    artistLabel: 'Audio',
    noTitle: 'Untitled',
    downloadMp3: 'Download MP3',
    downloadMp3Aria: 'Download MP3: {t}',
    openPlay: 'Open and play {t}',
    youtubeMusicSource: 'YouTube Music',
    youtubeMusicDefaultArtist: 'YouTube Music',
    youtubeMusicVideoTitle: 'YouTube Music video',
    youtubeMusicAudioTitle: 'YouTube Music audio',
    searchingYoutubeMusic: 'Searching YouTube Music…',
    youtubeMusicUnavailable: 'YouTube Music is unavailable',
    youtubeAudioFormatUnavailable: 'Could not obtain YouTube Music audio format',
    youtubeAudioTrackUnavailable: 'Could not obtain YouTube Music audio track',
    youtubeAudioVideoUnavailable: 'Could not obtain YouTube Music video with audio',
    youtubeVideoUnavailable: 'Could not determine YouTube Music video',
    youtubeAudioPlayDenied: 'Browser denied YouTube Music playback',
    youtubeAudioErrorLog: 'YouTube Music error',
    youtubeAudioSearchTitle: 'YouTube Music search',
    youtubeAudioSearchHint: 'Song, track or artist',
    youtubeAudioSearchEmpty: 'No matching songs found',
    youtubeAudioNothingFound: 'Nothing found',
    adding: 'Adding {i} of {n}',
    ariaPlayTrack: 'Play: {t}',
    ariaRemoveTrack: 'Delete: {t}',
  }
};

function t(key, params) {
  const dict = T[IS_RU ? 'ru' : 'en'];
  let str = dict[key] || key;
  if (params) {
    Object.keys(params).forEach((k) => {
      str = str.replace(new RegExp(`{${k}}`, 'g'), params[k]);
    });
  }
  return str;
}

/* ================= Состояние ================= */

const state = {
  tracks: [],
  currentId: null,
  queue: [],
  filter: '',
  shuffle: false,
  repeat: 'off',
};

let objectURL = null;
let loadedTrackId = null;
let lastPositionUpdate = 0;
let toastTimer = null;
let userSeeking = false;

/* ================= DOM ================= */

const audio = document.getElementById('audio');
const list = document.getElementById('list');
const empty = document.getElementById('empty');
const noResults = document.getElementById('noResults');
const clearWrap = document.getElementById('clearWrap');
const searchWrap = document.getElementById('searchWrap');
const searchInput = document.getElementById('search');
const stats = document.getElementById('stats');
const sectionTitle = document.getElementById('sectionTitle');
const fileInput = document.getElementById('fileInput');

const miniPlayer = document.getElementById('player');
const miniArt = document.getElementById('miniArt');
const miniProgress = document.getElementById('miniProgress');
const playerTitle = document.getElementById('pTitle');
const playerArtist = document.getElementById('pArtist');
const playBtn = document.getElementById('playBtn');
const nextBtn = document.getElementById('nextBtn');
const playerActionBtn = document.getElementById('playerActionBtn');

const nowPlaying = document.getElementById('nowPlaying');
const npBg = document.getElementById('npBg');
const npArt = document.getElementById('npArt');
const npTitle = document.getElementById('npTitle');
const npArtist = document.getElementById('npArtist');
const npSeek = document.getElementById('npSeek');
const npCur = document.getElementById('npCur');
const npRemain = document.getElementById('npRemain');
const npPlay = document.getElementById('npPlay');
const npPrev = document.getElementById('npPrev');
const npNext = document.getElementById('npNext');
const npShuffle = document.getElementById('npShuffle');
const npRepeat = document.getElementById('npRepeat');
const npClose = document.getElementById('npClose');

const toastElement = document.getElementById('toast');
const progress = document.getElementById('progress');
const progressText = document.getElementById('progressText');
const clearBtn = document.getElementById('clearBtn');
const addBtn = document.getElementById('addBtn');
const addBtn2 = document.getElementById('addBtn2');
const youtubeBtn = document.getElementById('youtubeBtn');
const youtubeSheet = document.getElementById('youtubeSheet');
const youtubeClose = document.getElementById('youtubeClose');
const youtubeInput = document.getElementById('youtubeInput');
const youtubeGo = document.getElementById('youtubeGo');
const youtubeState = document.getElementById('youtubeState');
const youtubeList = document.getElementById('youtubeList');
const zaycevBtn = document.getElementById('zaycevBtn');
const zaycevSheet = document.getElementById('zaycevSheet');
const zaycevClose = document.getElementById('zaycevClose');
const zaycevInput = document.getElementById('zaycevInput');
const zaycevGo = document.getElementById('zaycevGo');
const zaycevState = document.getElementById('zaycevState');
const zaycevList = document.getElementById('zaycevList');

const yandexBtn = document.getElementById('yandexBtn');
const yandexSheet = document.getElementById('yandexSheet');
const yandexClose = document.getElementById('yandexClose');
const yandexInput = document.getElementById('yandexInput');
const yandexGo = document.getElementById('yandexGo');
const yandexState = document.getElementById('yandexState');
const yandexList = document.getElementById('yandexList');

const uniBtn = document.getElementById('uniBtn');
const uniSheet = document.getElementById('uniSheet');
const uniClose = document.getElementById('uniClose');
const uniInput = document.getElementById('uniInput');
const uniGo = document.getElementById('uniGo');
const uniState = document.getElementById('uniState');
const uniList = document.getElementById('uniList');

const MORE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
const PLAYER_DOWNLOAD_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';
const PLAYER_TRASH_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';

/* ================= Утилиты ================= */

function makeId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function formatSize(bytes) {
  if (!bytes) return '0 МБ';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1).replace('.', ',')} ГБ`;
  if (mb >= 10) return `${Math.round(mb)} МБ`;
  return `${mb.toFixed(1).replace('.', ',')} МБ`;
}

function plural(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function extensionOf(fileName) {
  const match = /\.([^.]+)$/.exec(fileName || '');
  return match ? match[1].toUpperCase() : '';
}

function parseFileName(fileName) {
  const clean = (fileName || 'Без названия')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const withoutIndex = clean.replace(/^\d{1,3}\s*[.\-)]\s*/, '');
  const parts = withoutIndex.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim() || withoutIndex,
    };
  }
  return { artist: '', title: withoutIndex || clean };
}

const AUDIO_EXTENSION = /\.(mp3|m4a|m4b|aac|wav|flac|ogg|oga|opus|aiff?|caf|mp4)$/i;

function isAudioFile(file) {
  return Boolean(file) && ((file.type && file.type.startsWith('audio/')) || AUDIO_EXTENSION.test(file.name || ''));
}

function shuffleArray(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function isQuotaError(error) {
  return Boolean(error) && (error.name === 'QuotaExceededError' || error.code === 22);
}

/* ================= Обложки ================= */

function hashString(value) {
  const text = String(value || 'music');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function artGradient(track) {
  const seed = hashString(`${track ? track.id : 'music'}${track ? track.title : ''}`);
  const hue1 = seed % 360;
  const hue2 = (hue1 + 40 + ((seed >>> 8) % 70)) % 360;
  const saturation = 58 + ((seed >>> 16) % 26);
  const light = 42 + ((seed >>> 4) % 14);
  return [
    `radial-gradient(120% 95% at 18% 8%, hsla(${hue1}, ${saturation}%, ${light + 20}%, 0.95), transparent 58%)`,
    `radial-gradient(110% 110% at 88% 18%, hsla(${hue2}, ${saturation}%, ${light + 4}%, 0.8), transparent 55%)`,
    `linear-gradient(155deg, hsl(${hue2}, ${saturation}%, ${light}%) 0%, hsl(${(hue2 + 32) % 360}, ${saturation}%, ${Math.max(14, light - 26)}%) 100%)`,
  ].join(', ');
}

function applyArt(element, track) {
  if (!element) return;
  if (track && track.image) {
    element.style.backgroundImage = `url(${track.image})`;
  } else {
    element.style.backgroundImage = artGradient(track);
  }
}

/* ================= Тост и прогресс ================= */

function showToast(message, duration = 2400) {
  toastElement.textContent = message;
  toastElement.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove('show'), duration);
}

function showProgress(message) {
  progressText.textContent = message;
  progress.hidden = false;
}

function hideProgress() {
  progress.hidden = true;
}

/* ================= Импорт файлов ================= */

function probeDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('audio');
    let finished = false;

    const finish = (duration) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(duration) && duration > 0 ? duration : 0);
    };

    const timer = setTimeout(() => finish(0), 10000);
    probe.preload = 'metadata';
    probe.addEventListener('loadedmetadata', () => finish(probe.duration));
    probe.addEventListener('error', () => finish(0));
    probe.src = url;
  });
}

async function importFiles(fileList) {
  const all = Array.from(fileList || []);
  const files = all.filter(isAudioFile);
  const skipped = all.length - files.length;

  if (!files.length) {
    showToast(t('noAudio'));
    return;
  }

  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => {});
  }

  let added = 0;
  let quotaReached = false;

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    showProgress(t('adding', { i: index + 1, n: files.length }));
    try {
      const duration = await probeDuration(file);
      const { title, artist } = parseFileName(file.name);
      const id = makeId();
      const record = {
        id,
        name: file.name,
        title,
        artist,
        size: file.size,
        type: file.type || '',
        duration,
        addedAt: Date.now() + index,
      };
      await db.put(STORE_TRACKS, record);
      await db.put(STORE_BLOBS, file, id);
      added += 1;
    } catch (error) {
      console.error('Не удалось добавить файл', file.name, error);
      if (isQuotaError(error)) {
        quotaReached = true;
        break;
      }
    }
  }

  hideProgress();
  await loadLibrary();

  if (quotaReached) {
    showToast(t('quota'), 3600);
  } else if (added > 0) {
    showToast(added === 1 ? t('addedOne') : t('addedMany', { n: added, p: plural(added, 'песня', 'песни', 'песен') }));
  } else {
    showToast(t('noAudio'), 3000);
  }

  if (skipped > 0) {
    setTimeout(() => showToast(t('skipped', { n: skipped })), 2000);
  }
}

/* ================= Медиатека ================= */

function getTrack(id) {
  return state.tracks.find((track) => track.id === id) || null;
}

function filteredTracks() {
  const query = state.filter.trim().toLowerCase();
  if (!query) return state.tracks;
  return state.tracks.filter((track) => {
    const haystack = `${track.title} ${track.artist} ${track.name}`.toLowerCase();
    return haystack.includes(query);
  });
}

function updateStats() {
  if (!state.tracks.length) {
    stats.textContent = t('statsEmpty');
    return;
  }
  const totalSize = state.tracks.reduce((sum, track) => sum + (track.size || 0), 0);
  const count = state.tracks.length;
  const label = IS_RU ? `${count} ${plural(count, 'песня', 'песни', 'песен')}` : `${count} ${count === 1 ? 'song' : 'songs'}`;
  stats.textContent = `${label} · ${formatSize(totalSize)}`;
}

function createTrackRow(track) {
  const item = document.createElement('li');
  item.className = 'track';
  item.dataset.id = track.id;
  if (track.id === state.currentId) item.classList.add('active');

  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'track-main';
  main.setAttribute('aria-label', t('ariaPlayTrack', { t: track.title || track.name }));

  const art = document.createElement('span');
  art.className = 'track-art';
  art.setAttribute('aria-hidden', 'true');
  applyArt(art, track);

  const text = document.createElement('span');
  text.className = 'track-text';

  const title = document.createElement('span');
  title.className = 'track-title';
  title.textContent = track.title || track.name || t('noTitle');

  const artist = document.createElement('span');
  artist.className = 'track-artist';
  artist.textContent = track.artist || extensionOf(track.name) || t('artistLabel');

  text.append(title, artist);

  const duration = document.createElement('span');
  duration.className = 'track-dur track-dur-cell';
  duration.textContent = track.duration ? formatTime(track.duration) : '--:--';

  main.append(art, text, duration);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'track-del';
  remove.setAttribute('aria-label', t('ariaRemoveTrack', { t: track.title || track.name }));
  remove.innerHTML = MORE_ICON;

  item.append(main, remove);
  return item;
}

function renderLibrary() {
  const tracks = filteredTracks();
  const total = state.tracks.length;

  empty.hidden = total > 0;
  searchWrap.hidden = total === 0;
  clearWrap.hidden = total === 0;
  sectionTitle.hidden = total === 0;
  noResults.hidden = !(total > 0 && tracks.length === 0);
  list.hidden = tracks.length === 0;

  list.textContent = '';
  const fragment = document.createDocumentFragment();
  tracks.forEach((track) => fragment.appendChild(createTrackRow(track)));
  list.appendChild(fragment);

  updateStats();
}

async function loadLibrary() {
  try {
    state.tracks = await db.getAll(STORE_TRACKS);
  } catch (error) {
    console.error('Не удалось прочитать медиатеку', error);
    state.tracks = [];
    showToast(t('mediaError'));
  }

  state.tracks.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));

  if (state.currentId && !getTrack(state.currentId)) {
    resetPlayback();
  }

  renderLibrary();
}

/* ================= Плеер ================= */

function setPlayingUI(playing) {
  [playBtn, npPlay].forEach((button) => {
    button.classList.toggle('playing', playing);
    button.setAttribute('aria-label', playing ? 'Пауза' : 'Играть');
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  }
}

function updateSeekUI(current, duration) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const ratio = safeDuration ? Math.min(Math.max(current / safeDuration, 0), 1) : 0;

  npSeek.value = String(Math.round(ratio * 1000));
  npSeek.style.setProperty('--p', `${ratio * 100}%`);
  miniProgress.style.width = `${ratio * 100}%`;
  npCur.textContent = formatTime(current);
  npRemain.textContent = `-${formatTime(Math.max(0, safeDuration - current))}`;
}

function setPlayerAction(downloaded, busy = false, visible = true) {
  playerActionBtn.hidden = !visible;
  playerActionBtn.disabled = busy || !visible;
  playerActionBtn.dataset.downloaded = downloaded ? 'true' : 'false';
  playerActionBtn.classList.toggle('busy', busy);
  playerActionBtn.innerHTML = downloaded ? PLAYER_TRASH_ICON : PLAYER_DOWNLOAD_ICON;
  const label = downloaded ? 'Удалить' : 'Скачать';
  playerActionBtn.setAttribute('aria-label', label);
  playerActionBtn.title = busy ? 'Подготавливаем файл…' : label;
}

let playerActionVersion = 0;
let playerActionBusy = false;
let youtubeReturnFocus = null;

async function trackHasDownloadedBlob(id) {
  try {
    const audio = await db.get(STORE_BLOBS, id);
    if (!audio || !audio.size || String(audio.type || '').toLowerCase().startsWith('video/')) return false;
    const track = getTrack(id);
    if (track && track.sourceType === 'youtube-music-to-mp3') {
      return String(track.type || '').toLowerCase() === 'audio/mpeg'
        && String(track.name || '').toLowerCase().endsWith('.mp3')
        && String(audio.type || '').toLowerCase() === 'audio/mpeg'
        && (!track.source || track.source === 'youtube-music-to-mp3')
        && await hasMp3BlobSignature(audio);
    }
    return true;
  } catch (error) {
    console.warn('Не удалось проверить сохранённый файл', error);
    return false;
  }
}

async function refreshPlayerAction() {
  const requestId = ++playerActionVersion;
  const id = state.currentId;
  const track = id ? getTrack(id) : null;
  if (!track) {
    setPlayerAction(false, false, false);
    return;
  }

  const downloaded = await trackHasDownloadedBlob(id);
  if (requestId !== playerActionVersion || state.currentId !== id) return;
  setPlayerAction(downloaded, playerActionBusy, true);
}

function renderPlayer(track) {
  const hasTrack = Boolean(track);
  miniPlayer.hidden = !hasTrack;
  document.body.classList.toggle('has-player', hasTrack);

  if (!hasTrack) {
    playerTitle.textContent = '—';
    playerArtist.textContent = '';
    setPlayerAction(false, false, false);
    void refreshPlayerAction();
    if (!nowPlaying.hidden) closeNowPlaying();
    return;
  }

  const title = track.title || track.name || 'Без названия';
  const artist = track.artist || extensionOf(track.name) || 'Аудио';

  playerTitle.textContent = title;
  playerArtist.textContent = artist;
  applyArt(miniArt, track);

  npTitle.textContent = title;
  npArtist.textContent = artist;
  applyArt(npArt, track);
  applyArt(npBg, track);

  const duration = loadedTrackId === track.id && Number.isFinite(audio.duration) && audio.duration > 0
    ? audio.duration
    : track.duration;

  updateSeekUI(0, duration);
  void refreshPlayerAction();
}

function openNowPlaying() {
  if (!state.currentId || nowPlaying.hidden === false) return;
  nowPlaying.hidden = false;
  document.body.classList.add('np-open');
  updateSeekUI(audio.currentTime || 0, audio.duration);
}

function closeNowPlaying() {
  nowPlaying.hidden = true;
  document.body.classList.remove('np-open');
}

function updateMediaSession(track) {
  if (!('mediaSession' in navigator) || !track) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || track.name || 'Без названия',
      artist: track.artist || 'Медиатека',
      album: 'Медиатека',
      artwork: [
        { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
  } catch (error) {
    /* некоторые браузеры не поддерживают MediaMetadata */
  }
}

function updatePositionState() {
  if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(Math.max(audio.currentTime, 0), audio.duration),
    });
  } catch (error) {
    /* игнорируем */
  }
}

function registerMediaSessionHandlers() {
  if (!('mediaSession' in navigator)) return;
  const session = navigator.mediaSession;
  const safe = (action, handler) => {
    try {
      session.setActionHandler(action, handler);
    } catch (error) {
      /* действие не поддерживается */
    }
  };

  safe('play', () => { audio.play().catch(() => {}); });
  safe('pause', () => audio.pause());
  safe('previoustrack', () => playPrevious());
  safe('nexttrack', () => playNext());
  safe('seekbackward', (details) => {
    audio.currentTime = Math.max(0, audio.currentTime - (details.seekOffset || 10));
  });
  safe('seekforward', (details) => {
    audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + (details.seekOffset || 10));
  });
  safe('seekto', (details) => {
    if (typeof details.seekTime === 'number') audio.currentTime = details.seekTime;
    if (details.fastSeek && typeof audio.fastSeek === 'function') audio.fastSeek(details.seekTime);
  });
}

function buildQueue(id) {
  const visible = filteredTracks().map((track) => track.id);
  let queue = visible.length ? visible : state.tracks.map((track) => track.id);
  if (state.shuffle) queue = shuffleArray(queue);
  if (!queue.includes(id)) queue.unshift(id);
  state.queue = queue;
}

function toggleShuffleQueue() {
  if (!state.currentId) return;
  const visible = filteredTracks().map((track) => track.id);
  const rest = visible.filter((id) => id !== state.currentId);
  if (state.shuffle) {
    state.queue = visible.includes(state.currentId)
      ? visible
      : [state.currentId, ...rest];
  } else {
    state.queue = [state.currentId, ...shuffleArray(rest)];
  }
}

async function prepareTrack(id, { resetTime = false } = {}) {
  if (loadedTrackId === id && audio.src) {
    if (resetTime) audio.currentTime = 0;
    return true;
  }

  const track = getTrack(id);

  function useRemoteSource(audioUrl) {
    if (!audioUrl) return false;
    if (objectURL) { URL.revokeObjectURL(objectURL); objectURL = null; }
    audio.src = audioUrl;
    audio.load();
    loadedTrackId = id;
    if (resetTime) {
      try { audio.currentTime = 0; } catch { /* metadata not loaded yet */ }
    }
    return true;
  }

  let blob = null;
  try {
    blob = await db.get(STORE_BLOBS, id);
  } catch (error) {
    console.error('Не удалось прочитать файл', error);
  }

  // Сохранённый аудиофайл всегда важнее просроченной или недоступной ссылки.
  if (blob && blob.size && !String(blob.type || '').toLowerCase().startsWith('video/')) {
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = URL.createObjectURL(blob);
    audio.src = objectURL;
    audio.load();
    loadedTrackId = id;
    if (resetTime) audio.currentTime = 0;
    return true;
  }

  // YouTube хранится в медиатеке без видео; получаем только аудиодорожку.
  if (track && track.sourceType === 'youtube') {
    const audioUrl = await fetchYoutubeStreamUrl(track.youtubeId || youtubeVideoIdFromUrl(track.sourceUrl));
    return useRemoteSource(audioUrl);
  }

  // Zaycev tracks: use sourceUrl directly (streaming) instead of IndexedDB blob
  if (track && track.zaycev && track.sourceUrl) {
    return useRemoteSource(track.sourceUrl);
  }

  if (track && track.zaycev && track.zaycevId) {
    try {
      const audioUrl = await fetchZaycevStreamUrl(track.zaycevId);
      track.sourceUrl = audioUrl;
      return useRemoteSource(audioUrl);
    } catch (e) {
      console.warn('Не удалось получить поток Zaycev', e);
    }
  }

  showToast(t('fileNotFound'), 3000);
  return false;
}

async function playById(id, { autoplay = true, rebuildQueue = false } = {}) {
  const track = getTrack(id);
  if (!track) return;

  const switching = state.currentId !== id;
  state.currentId = id;
  localStorage.setItem(LAST_TRACK_KEY, id);

  if (rebuildQueue || !state.queue.length) {
    buildQueue(id);
  } else if (!state.queue.includes(id)) {
    state.queue.unshift(id);
  }

  const ready = await prepareTrack(id, { resetTime: switching });
  renderPlayer(track);
  renderLibrary();
  updateMediaSession(track);

  if (!ready || !autoplay) return;

  try {
    await audio.play();
  } catch (error) {
    console.warn('Браузер не разрешил воспроизведение', error);
    setPlayingUI(false);
    showToast(t('playbackStartError'));
  }
}

function togglePlay() {
  if (!state.currentId) {
    const first = filteredTracks()[0] || state.tracks[0];
    if (first) playById(first.id, { rebuildQueue: true });
    return;
  }

  if (audio.paused) {
    if (!audio.src) {
      playById(state.currentId);
      return;
    }
    audio.play().catch(() => showToast(t('playbackStartError')));
  } else {
    audio.pause();
  }
}

function playNext() {
  const queue = state.queue;
  if (!queue.length) return;
  const index = queue.indexOf(state.currentId);
  if (index === -1) {
    playById(queue[0]);
    return;
  }
  if (index + 1 < queue.length) {
    playById(queue[index + 1]);
  } else if (state.repeat === 'all') {
    playById(queue[0]);
  }
}

function playPrevious() {
  if (!audio.paused && audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const queue = state.queue;
  if (!queue.length) return;
  const index = queue.indexOf(state.currentId);
  const target = index <= 0 ? queue[queue.length - 1] : queue[index - 1];
  playById(target);
}

function resetPlayback() {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (objectURL) {
    URL.revokeObjectURL(objectURL);
    objectURL = null;
  }
  loadedTrackId = null;
  state.currentId = null;
  localStorage.removeItem(LAST_TRACK_KEY);
  renderPlayer(null);
  setPlayingUI(false);
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
  }
  renderLibrary();
}

/* ================= Сохранение в медиатеку ================= */

const SAVED_AUDIO_EXTENSION = /\.(mp3|m4a|m4b|aac|wav|flac|ogg|oga|opus|aiff?|caf|webm)$/i;

function audioExtensionForTrack(track) {
  const type = String(track.type || '').toLowerCase();
  if (type.includes('webm')) return 'webm';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('audio/mp4') || type.includes('audio/m4a') || type.includes('audio/mp4a')) return 'm4a';
  if (type.includes('audio/mpeg') || type.includes('audio/mp3')) return 'mp3';
  if (type.includes('audio/wav') || type.includes('audio/wave')) return 'wav';
  if (type.includes('audio/flac')) return 'flac';
  if (track.sourceType === 'youtube') return 'mp3';
  return 'mp3';
}

function playerDownloadName(track) {
  let name = track.name || `${track.artist ? `${track.artist} - ` : ''}${track.title || 'Песня'}`;
  name = name.replace(/[\\/:*?"<>|]/g, '-');
  if (SAVED_AUDIO_EXTENSION.test(name)) return name;
  return `${name.replace(/\.[^.]+$/, '')}.${audioExtensionForTrack(track)}`;
}

async function downloadCurrentTrack() {
  const track = getTrack(state.currentId);
  if (!track) return;

  let blob = await db.get(STORE_BLOBS, track.id);
  if (!blob || !blob.size) blob = null;

  const savedMp3 = blob
    && String(track.type || '').toLowerCase() === 'audio/mpeg'
    && String(blob.type || '').toLowerCase() === 'audio/mpeg'
    && await hasMp3BlobSignature(blob);

  if (!savedMp3 && track.sourceType === 'youtube') {
    await downloadYoutubeTrack({
      id: track.youtubeId || youtubeVideoIdFromUrl(track.sourceUrl),
      title: track.title || track.name,
      artist: track.artist,
      duration: track.duration,
      image: track.image || track.originalThumbnail,
      sourceUrl: track.originalSourceUrl || track.sourceUrl,
      originalName: track.originalName,
    });
    return;
  }

  if (!savedMp3 && track.sourceType === 'youtube-music-to-mp3') {
    const videoId = track.youtubeId || youtubeVideoIdFromUrl(track.originalSourceUrl || track.sourceUrl);
    if (videoId) {
      await downloadYoutubeTrack({
        id: videoId,
        title: track.title || track.name,
        artist: track.artist,
        duration: track.duration,
        image: track.originalThumbnail || track.image,
        sourceUrl: track.originalSourceUrl || track.sourceUrl,
        originalName: track.originalName,
      }, track.id);
      return;
    }
    throw new Error(IS_RU
      ? 'Сохранённый MP3 повреждён или имеет неверный формат. Исходное видео недоступно; исходный файл не удалён.'
      : 'The saved MP3 is damaged or has the wrong format. The source video is unavailable; nothing was removed.');
  }

  if (!blob) {
    let audioUrl = '';
    if (track.zaycev && track.zaycevId) {
      audioUrl = await fetchZaycevDownloadUrl(track.zaycevId);
    } else if (track.sourceUrl) {
      audioUrl = track.sourceUrl;
    }
    if (!audioUrl) throw new Error('Не удалось получить ссылку на файл');

    const response = await fetch(audioUrl, { credentials: 'omit' });
    if (!response.ok) throw new Error(`download failed ${response.status}`);
    const responseType = (response.headers.get('content-type') || '').toLowerCase();
    if (responseType.startsWith('video/')) throw new Error('Источник вернул видео, а не аудио');
    blob = await response.blob();
    if (!blob || !blob.size) throw new Error('Пустой аудиофайл');
    if (String(blob.type || '').toLowerCase().startsWith('video/')) throw new Error('Источник вернул видео, а не аудио');

    try {
      await db.put(STORE_BLOBS, blob, track.id);
      track.size = blob.size;
      track.type = blob.type || track.type || 'audio/mpeg';
      await db.put(STORE_TRACKS, track);
      renderLibrary();
    } catch (error) {
      console.warn('Файл скачан, но не сохранён в медиатеку', error);
      showToast('Файл сохранён, но не добавлен в медиатеку');
    }
  }

  await saveDownloadedFile(blob, playerDownloadName(track), track.sourceType === 'youtube' ? 'youtube' : 'zaycev');
}

async function handlePlayerAction() {
  if (playerActionBusy) return;
  const id = state.currentId;
  if (!id) return;

  playerActionBusy = true;
  const downloaded = await trackHasDownloadedBlob(id);
  setPlayerAction(downloaded, true, true);

  try {
    if (downloaded) {
      await removeTrack(id);
    } else {
      await downloadCurrentTrack();
    }
  } catch (error) {
    if (error && error.name === 'AbortError') return;
    console.error('Не удалось обработать файл', error);
    showToast(downloaded ? 'Не удалось удалить песню' : 'Не удалось скачать трек');
  } finally {
    playerActionBusy = false;
    await refreshPlayerAction();
  }
}

/* ================= YouTube: аудио-поиск ================= */

const REMOTE_SOURCE_MAX_SIZE = 300 * 1024 * 1024;
const YOUTUBE_API_BASES = [
  // Cloudflare Worker (прокси-обёртка над Piped API)
  'https://noipa-audio-proxy.tuktarev99danil.workers.dev',
  // Fallback: Piped API mirrors
  'https://pipedapi.ducks.party',
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi-libre.kavin.rocks',
  'https://piped-api.leptons.xyz',
  'https://pipedapi.drgns.space',
  'https://pipedapi.orangenet.cc',
  'https://pipedapi.smnicolas.com',
];

function youtubeTrackId(videoId) {
  return `youtube-${videoId}`;
}

function youtubeWatchUrl(videoId) {
  return `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

function youtubeVideoIdFromUrl(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(text)) return text;
  try {
    const url = new URL(text, 'https://www.youtube.com');
    const id = url.searchParams.get('v');
    if (id) return id;
    const short = url.hostname === 'youtu.be' ? url.pathname.split('/').filter(Boolean)[0] : '';
    if (short) return short;
    const match = url.pathname.match(/\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : '';
  } catch {
    return '';
  }
}

function youtubeAudioUnavailable(message, code = 'YOUTUBE_AUDIO_UNAVAILABLE') {
  const error = new Error(message);
  error.name = 'YoutubeAudioUnavailable';
  error.code = code;
  return error;
}

async function fetchYoutubeJson(apiPath) {
  let lastError = null;
  for (const base of YOUTUBE_API_BASES) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(`${base}${apiPath}`, { credentials: 'omit', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timeout);
    }
  }
  throw youtubeAudioUnavailable(
    IS_RU
      ? `${t('youtubeMusicUnavailable')}${lastError ? `: ${lastError.message}` : ''}. ${IS_RU ? 'Проверьте интернет или попробуйте позже.' : 'Check your internet connection and try again.'}`
      : `${t('youtubeMusicUnavailable')}${lastError ? `: ${lastError.message}` : ''}. ${IS_RU ? 'Проверьте интернет или попробуйте позже.' : 'Check your internet connection and try again.'}`,
    'PROVIDER_UNAVAILABLE',
  );
}

function setYoutubeState(message, kind = 'loading') {
  youtubeState.hidden = false;
  youtubeState.className = `zaycev-state ${kind}`;
  youtubeState.textContent = message;
}

function youtubeAudioStreams(streams) {
  if (!Array.isArray(streams)) return [];
  return streams.filter((stream) => {
    if (!stream || !stream.url || stream.url.startsWith('blob:')) return false;
    const mime = String(stream.mimeType || '').toLowerCase();
    if (!mime.startsWith('audio/')) return false;
    if (mime.includes('video') || mime.includes('hls') || mime.includes('x-mpegurl') || mime.includes('mpegurl')) return false;
    if (String(stream.itag ?? '') === '18') return false;
    const format = String(stream.format || '').toLowerCase();
    if (format.includes('hls') || format.includes('m3u8') || /\.m3u8(?:$|[?#])/.test(stream.url)) return false;
    return true;
  });
}

function chooseYoutubeAudioStream(streams) {
  const audioStreams = youtubeAudioStreams(streams);
  if (!audioStreams.length) return null;
  return audioStreams.slice().sort((a, b) => {
    const score = (stream) => Number(stream.bitrate || 0)
      + (String(stream.mimeType || '').toLowerCase().includes('audio/mp4') ? 500000 : 0)
      - (String(stream.mimeType || '').toLowerCase().includes('audio/webm') ? 100000 : 0);
    return score(b) - score(a);
  })[0];
}

async function getYoutubeStreamingData(videoId) {
  let lastError = null;
  for (const base of YOUTUBE_API_BASES) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, { credentials: 'omit', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const stream = chooseYoutubeAudioStream(data.audioStreams);
      if (stream) return { data, stream };
      lastError = youtubeAudioUnavailable(IS_RU ? 'У видео нет отдельной аудиодорожки' : 'The video has no separate audio track', 'NO_AUDIO_STREAM');
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timeout);
    }
  }
  if (lastError?.name === 'YoutubeAudioUnavailable' && lastError?.code === 'NO_AUDIO_STREAM') throw lastError;
  throw youtubeAudioUnavailable(
    `${IS_RU ? t('youtubeAudioFormatUnavailable') : t('youtubeAudioFormatUnavailable')}${lastError ? `: ${lastError.message}` : ''}. ${IS_RU ? 'Видео недоступно или у него нет отдельной аудиодорожки.' : 'The video is unavailable or has no separate audio track.'}`,
    lastError?.name === 'YoutubeAudioUnavailable' ? lastError.code : 'PROVIDER_UNAVAILABLE',
  );
}

async function fetchYoutubeStreamUrl(videoId) {
  const { stream } = await getYoutubeStreamingData(videoId);
  return stream.url;
}

function chooseYoutubeCombinedVideoStream(streams) {
  const candidates = Array.isArray(streams) ? streams : [];
  return candidates.filter((stream) => {
    if (!stream?.url || stream.url.startsWith('blob:')) return false;
    const mime = String(stream.mimeType || stream.type || '').toLowerCase();
    if (!mime.startsWith('video/')) return false;
    if (mime.includes('mpegurl') || mime.includes('mpeg-url') || /\.m3u8(?:$|[?#])/i.test(stream.url)) return false;
    if (stream.videoOnly === true || stream.videoOnly === 'true') return false;
    if (stream.hasAudio === false || stream.hasAudio === 'false') return false;
    return stream.videoOnly === false
      || stream.videoOnly === 'false'
      || stream.hasAudio === true
      || stream.hasAudio === 'true'
      || stream.combined === true
      || Number(stream.itag) === 18;
  }).sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0] || null;
}

async function fetchRemoteSourceBlob(url, sourceName, failureMessage, signal = null) {
  let response;
  try {
    response = await fetch(url, { credentials: 'omit', signal });
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError' || error?.code === 'cancelled') throw conversionCancelledError();
    throw youtubeAudioUnavailable(`${failureMessage}: ${error.message || 'сеть или CORS'}`, 'FETCH_FAILED');
  }
  if (!response.ok) {
    throw youtubeAudioUnavailable(`${failureMessage} (${response.status})`, response.status === 403 || response.status === 410 ? 'SOURCE_RESTRICTED' : 'SOURCE_UNAVAILABLE');
  }
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > REMOTE_SOURCE_MAX_SIZE) throw remoteSourceTooLargeError();
  let blob;
  try { blob = await response.blob(); } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError' || error?.code === 'cancelled') throw conversionCancelledError();
    throw youtubeAudioUnavailable(`${failureMessage}: ${error.message || 'не удалось прочитать данные'}`, 'FETCH_FAILED');
  }
  if (!blob || !blob.size) throw youtubeAudioUnavailable('Источник вернул пустой файл', 'EMPTY');
  if (blob.size > REMOTE_SOURCE_MAX_SIZE) throw remoteSourceTooLargeError();
  return { blob, sourceName, sourceUrl: url, responseType: response.headers.get('content-type') || blob.type || '' };
}

function conversionCancelledError() {
  const error = new Error('Извлечение отменено');
  error.name = 'AbortError';
  error.code = 'cancelled';
  return error;
}

function checkYoutubeConversionCancelled(token) {
  if (youtubeConversionCancelled || token !== youtubeConversionToken) throw conversionCancelledError();
}

function remoteSourceTooLargeError() {
  return youtubeAudioUnavailable('too-large',
    IS_RU ? 'Источник больше 300 МБ. Выберите видео поменьше.' : 'The source is larger than 300 MB. Choose a smaller video.');
}

function cancelYoutubeConversion() {
  if (!youtubeConversionActive) return;
  youtubeConversionCancelled = true;
  if (youtubeSourceAbortController) youtubeSourceAbortController.abort();
  try { window.NoipaVideoToMp3Plugin?.cancel?.(true); } catch { /* already idle */ }
  try { setYoutubeState(IS_RU ? 'Извлечение отменено.' : 'Conversion cancelled.', 'error'); } catch { /* UI not ready */ }
}

async function fetchYoutubeConversionSource(videoId, signal = null) {
  let lastError = null;
  for (const base of YOUTUBE_API_BASES) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const onAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    let data = null;
    try {
      const response = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, { credentials: 'omit', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = await response.json();
    } catch (error) {
      if (signal?.aborted) throw conversionCancelledError();
      lastError = error;
      continue;
    } finally {
      clearTimeout(timeout);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
    if (signal?.aborted) throw conversionCancelledError();

    const originalTitle = String(data.title || t('youtubeMusicVideoTitle'));
    const audioStream = chooseYoutubeAudioStream(data.audioStreams);
    if (audioStream) {
      const sourceName = `${data.uploader || ''} - ${originalTitle}.audio`.replace(/^\s*-\s*/, '');
      return {
        ...(await fetchRemoteSourceBlob(audioStream.url, sourceName, IS_RU ? t('youtubeAudioTrackUnavailable') : t('youtubeAudioTrackUnavailable'), signal)),
        sourceType: 'audio',
        sourceName,
      };
    }

    const combinedStream = chooseYoutubeCombinedVideoStream(data.videoStreams);
    if (combinedStream) {
      const sourceName = `${data.uploader || ''} - ${originalTitle}.video`.replace(/^\s*-\s*/, '');
      return {
        ...(await fetchRemoteSourceBlob(combinedStream.url, sourceName, IS_RU ? t('youtubeAudioVideoUnavailable') : t('youtubeAudioVideoUnavailable'), signal)),
        sourceType: 'video',
        sourceName,
      };
    }

    lastError = youtubeAudioUnavailable(IS_RU ? 'У видео нет доступной аудиодорожки или комбинированного видео со звуком' : 'The video has no available audio track or combined video with audio', 'NO_AUDIO_STREAM');
  }

  if (lastError?.name === 'YoutubeAudioUnavailable') throw lastError;
  throw youtubeAudioUnavailable(
    `${IS_RU ? t('youtubeAudioFormatUnavailable') : t('youtubeAudioFormatUnavailable')}${lastError ? `: ${lastError.message}` : ''}. ${IS_RU ? 'Видео недоступно, ограничено или у него нет аудио.' : 'The video is unavailable, restricted or has no audio.'}`,
    lastError ? 'PROVIDER_UNAVAILABLE' : 'NO_SOURCE',
  );
}

function createYoutubeRecord(row) {
  const videoId = String(row.id || youtubeVideoIdFromUrl(row.sourceUrl) || '').trim();
  if (!videoId) throw youtubeAudioUnavailable(IS_RU ? t('youtubeVideoUnavailable') : t('youtubeVideoUnavailable'), 'INVALID_RESULT');
  const id = youtubeTrackId(videoId);
  const title = String(row.title || t('youtubeMusicAudioTitle'));
  const artist = String(row.artist || row.uploader || t('youtubeMusicDefaultArtist'));
  return {
    id,
    name: `${artist ? `${artist} - ` : ''}${title}`,
    title,
    artist,
    size: 0,
    type: 'audio/mp4',
    duration: Number(row.duration) || 0,
    addedAt: Date.now(),
    sourceType: 'youtube',
    youtubeId: videoId,
    sourceUrl: youtubeWatchUrl(videoId),
    image: row.image || '',
    zaycev: false,
  };
}

async function persistYoutubeRecord(record) {
  try { await db.put(STORE_TRACKS, record); } catch (error) { console.warn(IS_RU ? 'Запись YouTube Music не сохранена в медиатеку' : 'YouTube Music record not saved to library', error); }
}

function renderYoutubeTracks(rows) {
  youtubeList.textContent = '';
  rows.forEach((row) => {
    const li = document.createElement('li');
    li.className = 'zaycev-item';

    const meta = document.createElement('div');
    meta.className = 'zaycev-meta';
    const titleEl = document.createElement('button');
    titleEl.type = 'button';
    titleEl.className = 'zaycev-title';
    titleEl.textContent = row.title;
    titleEl.setAttribute('aria-label', IS_RU ? `Скачать: ${row.title || ''}` : `Download: ${row.title || ''}`);
    titleEl.addEventListener('click', async () => {
      const videoId = row.youtubeId || youtubeVideoIdFromUrl(row.sourceUrl || '');
      if (videoId) {
        setYoutubeState(IS_RU ? 'Скачиваем…' : 'Downloading…', 'loading');
        try {
          await downloadYoutubeTrack(row);
          setYoutubeState(IS_RU ? 'MP3 добавлен в медиатеку' : 'MP3 added to library', 'success');
        } catch (error) {
          console.warn('YouTube download failed', error);
          showToast(IS_RU ? 'Не удалось скачать трек' : 'Could not download the track', 4000);
          setYoutubeState(IS_RU ? 'Ошибка' : 'Error', 'error');
        }
      } else {
        showToast(IS_RU ? 'Не удалось определить трек' : 'Could not determine the track', 4000);
      }
    });
    const artistEl = document.createElement('div');
    artistEl.className = 'zaycev-artist';
    artistEl.textContent = row.artist || t('youtubeMusicDefaultArtist');
    const infoEl = document.createElement('div');
    infoEl.className = 'zaycev-info';
    infoEl.textContent = [row.duration ? formatTime(row.duration) : '', t('youtubeMusicSource'), 'MP3'].filter(Boolean).join(' · ');
    meta.append(titleEl, artistEl, infoEl);

    let safeSourceUrl = '';
    try {
      const parsedSourceUrl = new URL(row.sourceUrl || '', document.baseURI);
      if (['http:', 'https:'].includes(parsedSourceUrl.protocol)) safeSourceUrl = parsedSourceUrl.href;
    } catch { /* no source link */ }
    if (safeSourceUrl) {
      const sourceLink = document.createElement('a');
      sourceLink.className = 'zaycev-source-link';
      sourceLink.href = safeSourceUrl;
      sourceLink.target = '_blank';
      sourceLink.rel = 'noopener noreferrer';
      sourceLink.textContent = IS_RU ? 'Открыть в YouTube Music' : 'Open in YouTube Music';
      meta.append(sourceLink);
    }

    let safeImageUrl = '';
    try {
      const parsedImageUrl = new URL(row.image || '', document.baseURI);
      if (['http:', 'https:'].includes(parsedImageUrl.protocol)) safeImageUrl = parsedImageUrl.href;
    } catch { /* no artwork */ }

    if (safeImageUrl) {
      const thumbnail = document.createElement('img');
      thumbnail.className = 'zaycev-thumb';
      thumbnail.src = safeImageUrl;
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      thumbnail.referrerPolicy = 'no-referrer';
      li.append(thumbnail);
    }
    li.append(meta);
    youtubeList.appendChild(li);
  });
}

function showYoutubeFailure(error) {
  if (error?.name === 'AbortError') return;
  console.warn(t('youtubeAudioErrorLog'), error);
  const message = error?.message || (IS_RU ? 'Не удалось обработать трек' : 'Could not process the track');
  showToast(message, 4000);
  try {
    if (!youtubeSheet.hidden) setYoutubeState(message, 'error');
  } catch { /* UI may not be ready yet */ }
}

async function youtubeSearch() {
  const query = youtubeInput.value.trim();
  if (!query) {
    setYoutubeState(IS_RU ? 'Введите название песни или исполнителя' : 'Enter a song title or artist', 'error');
    return;
  }

  setYoutubeState(t('searchingYoutubeMusic'));
  youtubeList.textContent = '';

  try {
    const data = await fetchYoutubeJson(`/search?q=${encodeURIComponent(query)}&filter=music_songs`);
    const items = Array.isArray(data.items) ? data.items : Array.isArray(data) ? data : [];
    const sourceRows = items.filter((item) => !item.type || item.type === 'stream').map((item) => {
      const videoId = youtubeVideoIdFromUrl(item.url || item.id || item.sourceUrl || '');
      const sourceUrl = item.sourceUrl || item.originalSourceUrl
        || (typeof item.url === 'string' && /^https?:\/\//i.test(item.url) ? item.url : youtubeWatchUrl(videoId));
      const title = String(item.title || '');
      const artist = String(item.uploaderName || item.uploader || item.channelName || item.artist || t('youtubeMusicDefaultArtist'));
      const image = item.thumbnail || item.thumbnailUrl || item.image || '';
      return {
        id: videoId,
        youtubeId: videoId,
        title,
        artist,
        duration: Number(item.duration) || 0,
        image,
        sourceUrl,
        originalSource: sourceUrl,
        originalSourceUrl: sourceUrl,
        originalName: title,
        originalSourceId: videoId,
        sourceId: videoId,
        originalThumbnail: image,
        originalArtwork: image,
        originalType: item.type || 'stream',
        sourceKind: 'music',
        restrictions: item.restrictions || item.blockedBy || item.errorMessage || '',
        sourceType: 'youtube',
      };
    }).filter((row) => row.id);

    // Source may broaden results; explicitly check relevance.
    const matchingRows = sourceRows.filter((row) => zaycevMatchesQuery(row, query));
    if (!matchingRows.length) {
      setYoutubeState(sourceRows.length ? t('youtubeAudioSearchEmpty') : t('youtubeAudioNothingFound'), 'empty');
      return;
    }

    renderYoutubeTracks(matchingRows.slice(0, 20));
    setYoutubeState(`${IS_RU ? 'Найдено' : 'Found'}: ${Math.min(matchingRows.length, 20)}`, 'success');
  } catch (error) {
    showYoutubeFailure(error);
  }
}

async function ensureYoutubeRecord(row) {
  const fresh = createYoutubeRecord(row);
  const id = fresh.id;
  const existing = getTrack(id);
  if (existing) {
    renderPlayer(existing);
    return existing;
  }

  fresh.image = fresh.image || '';
  state.tracks.unshift(fresh);
  state.queue = [id, ...state.queue.filter((queued) => queued !== id)];
  await persistYoutubeRecord(fresh);
  renderLibrary();
  return fresh;
}

async function playYoutubeTrack(row) {
  const record = await ensureYoutubeRecord(row);
  const id = record.id;
  const switching = state.currentId !== id;
  state.currentId = id;
  localStorage.setItem(LAST_TRACK_KEY, id);
  if (!state.queue.includes(id)) state.queue.unshift(id);

  let ready = false;
  try { ready = await prepareTrack(id, { resetTime: switching }); } catch (error) { showYoutubeFailure(error); throw error; }
  renderPlayer(record);
  renderLibrary();
  updateMediaSession(record);
  if (!ready) {
    const error = youtubeAudioUnavailable(IS_RU ? t('youtubeAudioTrackUnavailable') : t('youtubeAudioTrackUnavailable'));
    showToast(error.message, 4000);
    setYoutubeState(error.message, 'error');
    throw error;
  }

  try {
    await audio.play();
    setPlayingUI(true);
  } catch (error) {
    console.warn(t('youtubeAudioPlayDenied'), error);
    setPlayingUI(false);
    showToast(t('playbackStartError'));
    throw error;
  }
}

async function persistYoutubeAudio(record, blob) {
  try {
    await db.put(STORE_BLOBS, blob, record.id);
    record.size = blob.size;
    record.type = blob.type || record.type || 'audio/mp4';
    await db.put(STORE_TRACKS, record);
    renderLibrary();
  } catch (error) {
    console.warn(IS_RU ? 'Аудио получено, но не сохранено в медиатеку' : 'Audio retrieved but not saved to library', error);
  }
}

function trackSourceId(track) {
  if (!track) return '';
  return String(track.sourceId || track.originalSourceId || track.youtubeId || youtubeVideoIdFromUrl(track.originalSourceUrl || track.sourceUrl) || '').trim();
}

async function findValidSavedYoutubeMusicOutput(videoId) {
  if (!videoId) return null;
  let tracks = [];
  try { tracks = await db.getAll(STORE_TRACKS); } catch (error) { console.warn(error); }
  const candidates = Array.isArray(tracks) ? tracks : state.tracks;
  for (const track of candidates) {
    if (!track || track.sourceType !== 'youtube-music-to-mp3') continue;
    const sourceId = trackSourceId(track);
    if (sourceId !== videoId) continue;
    if (String(track.type || '').toLowerCase() !== 'audio/mpeg') continue;
    if (String(track.name || '').toLowerCase().endsWith('.mp3') !== true) continue;
    if (track.outputStatus && track.outputStatus !== 'ready') continue;
    let outputBlob = null;
    try { outputBlob = await db.get(STORE_BLOBS, track.id); } catch (error) { console.warn(error); }
    if (!outputBlob || !outputBlob.size || String(outputBlob.type || '').toLowerCase() !== 'audio/mpeg') continue;
    if (!(await hasMp3BlobSignature(outputBlob))) continue;
    return track;
  }
  return null;
}

async function downloadYoutubeTrack(row, replaceOutputId = '') {
  const incoming = row || {};
  const videoId = String(incoming.id || incoming.youtubeId || youtubeVideoIdFromUrl(incoming.originalSourceUrl || incoming.sourceUrl) || '').trim();
  if (!videoId) return downloadYoutubeTrackOnce(row, replaceOutputId);
  const key = `${videoId}:${replaceOutputId || ''}`;
  if (youtubeDownloadsInFlight.has(key)) return youtubeDownloadsInFlight.get(key);
  const pending = downloadYoutubeTrackOnce(row, replaceOutputId);
  youtubeDownloadsInFlight.set(key, pending);
  try {
    return await pending;
  } finally {
    if (youtubeDownloadsInFlight.get(key) === pending) youtubeDownloadsInFlight.delete(key);
  }
}

async function downloadYoutubeTrackOnce(row, replaceOutputId = '') {
  const conversionToken = ++youtubeConversionToken;
  youtubeConversionActive = true;
  youtubeConversionCancelled = false;
  youtubeSourceAbortController = new AbortController();
  try {
    if (!replaceOutputId) {
      const incoming = row || {};
      const videoId = String(incoming.id || incoming.youtubeId || youtubeVideoIdFromUrl(incoming.originalSourceUrl || incoming.sourceUrl) || '').trim();
      const savedOutput = await findValidSavedYoutubeMusicOutput(videoId);
      if (savedOutput) return await downloadCurrentTrack(savedOutput);
    }
    return await downloadYoutubeTrackInternal(row, conversionToken, replaceOutputId);
  } finally {
    if (conversionToken === youtubeConversionToken) {
      youtubeConversionActive = false;
      youtubeConversionCancelled = false;
      if (youtubeSourceAbortController) youtubeSourceAbortController.abort();
      youtubeSourceAbortController = null;
    }
  }
}

async function downloadYoutubeTrackInternal(row, conversionToken, replaceOutputId = '') {
  checkYoutubeConversionCancelled(conversionToken);
  const incoming = row || {};
  const videoId = String(incoming.id || incoming.youtubeId || youtubeVideoIdFromUrl(incoming.sourceUrl) || '').trim();
  if (!videoId) throw youtubeAudioUnavailable('Не удалось определить видео YouTube Music', 'INVALID_RESULT');

  const id = youtubeTrackId(videoId);
  const existingRecord = getTrack(id) || await db.get(STORE_TRACKS, id).catch(() => null);
  let existingBlob = null;
  try { existingBlob = await db.get(STORE_BLOBS, id); } catch (error) { console.warn(error); }
  checkYoutubeConversionCancelled(conversionToken);

  const title = String(incoming.title || existingRecord?.title || t('youtubeMusicAudioTitle'));
  const artist = String(incoming.artist || incoming.uploader || existingRecord?.artist || t('youtubeMusicDefaultArtist'));
  const originalSourceUrl = String(incoming.originalSourceUrl || incoming.originalSource || incoming.sourceUrl || existingRecord?.originalSourceUrl || existingRecord?.originalSource || existingRecord?.sourceUrl || youtubeWatchUrl(videoId));
  const originalName = String(incoming.originalName || incoming.title || existingRecord?.originalName || title);
  const originalThumbnail = String(incoming.originalThumbnail || incoming.originalArtwork || incoming.image || incoming.thumbnail || existingRecord?.originalThumbnail || existingRecord?.originalArtwork || existingRecord?.image || '');
  const duration = Number(incoming.duration || existingRecord?.duration || 0) || 0;
  const outputName = safeMp3Name(artist, title);
  const bitrate = [128, 192, 320].includes(Number(localStorage.getItem('vmp.bitrate')))
    ? Number(localStorage.getItem('vmp.bitrate'))
    : 192;

  const baseRecord = existingRecord || {
    ...createYoutubeRecord({ ...incoming, id: videoId, title, artist, sourceUrl: originalSourceUrl }),
    id,
  };
  const existingOutputRecord = replaceOutputId ? getTrack(replaceOutputId) || await db.get(STORE_TRACKS, replaceOutputId).catch(() => null) : null;
  const existingOutputBlob = replaceOutputId ? await db.get(STORE_BLOBS, replaceOutputId).catch(() => null) : null;
  checkYoutubeConversionCancelled(conversionToken);

  let outputBlob = null;
  {
    const converter = window.NoipaVideoToMp3Plugin?.convertBlobToMp3;
    if (typeof converter !== 'function') throw new Error('Модуль конвертации видео в MP3 не загружен');

    let sourceBlob = null;
    let sourceName = originalName || `${title}.video`;
    if (existingBlob?.size) {
      sourceBlob = existingBlob;
      sourceName = existingRecord?.name || existingRecord?.originalName || sourceName;
    }

    if (!sourceBlob) {
      checkYoutubeConversionCancelled(conversionToken);
      const remoteSource = await fetchYoutubeConversionSource(videoId, youtubeSourceAbortController?.signal);
      sourceBlob = remoteSource.blob;
      sourceName = remoteSource.sourceName || sourceName;
    }

    checkYoutubeConversionCancelled(conversionToken);
    outputBlob = await converter.call(window.NoipaVideoToMp3Plugin, sourceBlob, bitrate, sourceName);
    checkYoutubeConversionCancelled(conversionToken);
    if (!(outputBlob instanceof Blob) || outputBlob.size === 0) throw new Error('Не удалось получить непустой MP3-файл');
    if (String(outputBlob.type || '').toLowerCase().startsWith('video/')) throw new Error(IS_RU ? 'Получено видео, а не аудио MP3' : 'Received video instead of MP3 audio');
    if (String(outputBlob.type || '').toLowerCase() !== 'audio/mpeg') {
      throw new Error(IS_RU ? 'Получено аудио, но не MP3' : 'Received audio, but not MP3');
    }
    if (!(await hasMp3BlobSignature(outputBlob))) throw new Error(IS_RU ? 'Движок вернул файл без корректного MP3' : 'The engine returned a file without valid MP3 data');
  }
  checkYoutubeConversionCancelled(conversionToken);

  const outputId = replaceOutputId || `mp3-${makeId()}`;
  const outputRecord = {
    ...baseRecord,
    id: outputId,
    name: outputName,
    title,
    artist,
    type: 'audio/mpeg',
    size: outputBlob.size,
    duration,
    sourceType: 'youtube-music-to-mp3',
    sourceId: videoId,
    originalSourceId: videoId,
    originalType: incoming.originalType || incoming.sourceKind || 'music',
    sourceKind: incoming.sourceKind || incoming.originalType || 'music',
    sourceUrl: originalSourceUrl,
    originalSourceUrl,
    originalName,
    originalThumbnail,
    originalSource: incoming.originalSource || originalSourceUrl,
    originalArtwork: incoming.originalArtwork || originalThumbnail,
    image: originalThumbnail || baseRecord.image,
    youtubeId: videoId,
    source: 'youtube-music-to-mp3',
    origin: 'YouTube Music',
    downloadFormat: 'mp3',
    outputExtension: '.mp3',
    outputType: 'audio/mpeg',
    outputStatus: 'ready',
    outputValidated: true,
    mp3: true,
    bitrate,
    quality: bitrate,
    zaycev: false,
    addedAt: existingOutputRecord?.addedAt || Date.now(),
  };

  checkYoutubeConversionCancelled(conversionToken);
  const currentBeforeRender = state.currentId;
  const originalOutputRecord = replaceOutputId ? existingOutputRecord : null;
  const originalOutputBlob = replaceOutputId ? existingOutputBlob : null;

  async function restoreCancelledOutput() {
    try {
      if (originalOutputRecord) await db.put(STORE_TRACKS, originalOutputRecord);
      else await db.remove(STORE_TRACKS, outputId);
      if (originalOutputBlob) await db.put(STORE_BLOBS, originalOutputBlob, outputId);
      else await db.remove(STORE_BLOBS, outputId);
      await loadLibrary();
      if (currentBeforeRender === outputId) renderPlayer(getTrack(currentBeforeRender));
      else if (currentBeforeRender) renderPlayer(getTrack(currentBeforeRender));
      renderLibrary();
    } catch (rollbackError) {
      console.error(IS_RU ? 'Не удалось восстановить предыдущие данные' : 'Could not restore previous data', rollbackError);
    }
  }

  function cancellationError(error) {
    return error?.code === 'cancelled' || error?.message === 'Извлечение отменено';
  }

  try {
    checkYoutubeConversionCancelled(conversionToken);
    await saveConvertedAudioRecord(outputRecord, outputBlob, replaceOutputId);
  } catch (error) {
    if (cancellationError(error)) {
      await restoreCancelledOutput();
      throw error;
    }
    console.error(IS_RU ? 'Не удалось сохранить YouTube Music MP3' : 'Could not save YouTube Music MP3', error);
    throw new Error(IS_RU ? 'MP3 готов, но добавить в медиатеку не удалось.' : 'The MP3 is ready, but it could not be added to the library.');
  }

  try {
    checkYoutubeConversionCancelled(conversionToken);
    await loadLibrary();
    checkYoutubeConversionCancelled(conversionToken);
    if (currentBeforeRender === id || currentBeforeRender === outputId) renderPlayer(getTrack(currentBeforeRender));
    renderLibrary();
    checkYoutubeConversionCancelled(conversionToken);
    checkYoutubeConversionCancelled(conversionToken);
    await saveDownloadedFile(outputBlob, outputName, 'youtube');
    if (!IS_IOS) {
      setYoutubeState(IS_RU ? 'MP3 добавлен в медиатеку и скачивается.' : 'MP3 added to the library and downloading.', 'success');
    }
    // Результат проверен до добавления в медиатеку; исходное видео не сохраняется.
  } catch (error) {
    if (cancellationError(error)) {
      await restoreCancelledOutput();
      throw error;
    }
    throw error;
  }
}

/* ================= Удаление ================= */


async function removeTrack(id) {
  const track = getTrack(id);
  if (!track) return;
  const confirmed = window.confirm(t('removeConfirm', { t: track.title || track.name }));
  if (!confirmed) return;

  const wasCurrent = state.currentId === id;

  try {
    await db.remove(STORE_TRACKS, id);
    await db.remove(STORE_BLOBS, id);
  } catch (error) {
    console.error('Не удалось удалить песню', error);
    showToast(t('removeError'));
    return;
  }

  if (wasCurrent) resetPlayback();

  state.queue = state.queue.filter((queued) => queued !== id);
  await loadLibrary();
  showToast(t('removed'));
}

async function openYoutube() {
  youtubeReturnFocus = document.activeElement;
  youtubeSheet.hidden = false;
  document.body.classList.add('zaycev-open');
  youtubeInput.focus();
}

function closeYoutube() {
  youtubeSheet.hidden = true;
  if (!zaycevSheet || zaycevSheet.hidden) document.body.classList.remove('zaycev-open');
  if (youtubeReturnFocus && typeof youtubeReturnFocus.focus === 'function') youtubeReturnFocus.focus();
  youtubeReturnFocus = null;
}

async function openZaycev() {
  zaycevSheet.hidden = false;
  document.body.classList.add('zaycev-open');
  zaycevInput.focus();
}

function closeZaycev() {
  zaycevSheet.hidden = true;
  if (!youtubeSheet || youtubeSheet.hidden) document.body.classList.remove('zaycev-open');
}

function setZaycevState(message, kind = 'loading') {
  zaycevState.hidden = false;
  zaycevState.className = `zaycev-state ${kind}`;
  zaycevState.textContent = message;
}

function parseZaycevDuration(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parts = String(value || '').split(':').map(Number);
  if (!parts.length || parts.some((part) => !Number.isFinite(part))) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

function normalizeZaycevSearchText(value) {
  return String(value || '').trim().toLowerCase().replace(/ё/g, 'е');
}

function zaycevMatchesQuery(row, query) {
  const needle = normalizeZaycevSearchText(query);
  if (!needle) return true;
  return normalizeZaycevSearchText(row.title).includes(needle)
    || normalizeZaycevSearchText(row.artist).includes(needle);
}

async function zaycevSearch() {
  const query = zaycevInput.value.trim();
  if (!query) {
    setZaycevState('Введите название песни или исполнителя', 'error');
    return;
  }

  setZaycevState('Ищем на Zaycev…');
  zaycevList.textContent = '';

  try {
    const searchUrl = `https://zaycev.net/api/external/pages/search/tracks?q=${encodeURIComponent(query)}&page=1&limit=20`;
    const response = await fetch(searchUrl, { credentials: 'omit' });
    if (!response.ok) throw new Error('search failed');
    const data = await response.json();

    const rows = [];
    const trackIds = data.trackIds || [];
    const tracksInfo = data.tracksInfo || {};
    for (const trackId of trackIds) {
      const info = tracksInfo[String(trackId)];
      if (!info) continue;
      rows.push({
        id: String(trackId),
        title: info.track || '',
        artist: info.artistName || '',
        duration: info.duration ? parseZaycevDuration(info.duration) : 0,
        bitrate: info.bitrate || 320,
        size: info.size || 0,
        image: info.imageWebp || info.imageJpg || '',
        downloadEnabled: info.downloadEnabled === true,
      });
    }

    const matchingRows = rows.filter((row) => zaycevMatchesQuery(row, query));

    if (!matchingRows.length) {
      setZaycevState('Ничего не найдено', 'empty');
      return;
    }

    zaycevList.textContent = '';
    matchingRows.forEach((row) => {
      const li = document.createElement('li');
      li.className = 'zaycev-item';

      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'zaycev-play';
      play.textContent = 'Слушать';
      play.addEventListener('click', () => playZaycevTrack(row));

      const download = document.createElement('button');
      download.type = 'button';
      download.className = 'zaycev-download';
      download.textContent = row.downloadEnabled ? 'Скачать' : 'Скачать *';
      if (!row.downloadEnabled) download.title = 'Полное скачивание требует подписки — будет сохранён фрагмент';
      download.addEventListener('click', () => downloadZaycevTrack(row));

      const meta = document.createElement('div');
      meta.className = 'zaycev-meta';
      const titleEl = document.createElement('button');
      titleEl.type = 'button';
      titleEl.className = 'zaycev-title';
      titleEl.textContent = row.title;
      titleEl.setAttribute('aria-label', `Открыть и играть ${row.title || 'песню'}`);
      titleEl.addEventListener('click', () => {
        closeZaycev();
        void playZaycevTrack(row);
      });
      const artistEl = document.createElement('div');
      artistEl.className = 'zaycev-artist';
      artistEl.textContent = row.artist || 'Zaycev';
      const infoEl = document.createElement('div');
      infoEl.className = 'zaycev-info';
      infoEl.textContent = [row.bitrate ? `${row.bitrate} кбит/с` : '', row.size ? `${row.size} МБ` : '', row.duration ? formatTime(row.duration) : ''].filter(Boolean).join(' · ');
      meta.append(titleEl, artistEl, infoEl);

      const actions = document.createElement('div');
      actions.className = 'zaycev-item-actions';
      actions.append(play, download);
      li.append(actions, meta);
      zaycevList.appendChild(li);
    });

    setZaycevState(`Найдено: ${matchingRows.length}`, 'success');
  } catch {
    setZaycevState('Не удалось загрузить результаты. Проверьте интернет.', 'error');
  }
}

async function fetchZaycevStreamUrl(trackId) {
  const metaUrl = `https://zaycev.net/api/external/track/filezmeta`;
  const metaRes = await fetch(metaUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackIds: [trackId], subscription: false }),
  });
  if (!metaRes.ok) throw new Error('meta failed');
  const meta = await metaRes.json();
  const hash = meta.tracks?.[0]?.streaming;
  if (!hash) throw new Error('no stream');

  const playUrl = `https://zaycev.net/api/external/track/play/${hash}`;
  const playRes = await fetch(playUrl);
  if (!playRes.ok) throw new Error('play failed');
  const playData = await playRes.json();
  const audioUrl = playData.url;
  if (!audioUrl) throw new Error('no url');
  return audioUrl;
}

/* Full-file download URL. Uses the `download` hash from filezmeta, which the
   server exchanges for a direct link to the final CDN MP3. The CDN sends
   Access-Control-Allow-Origin: *, so the blob can be fetched cross-origin.
   Falls back to the streaming URL if no separate download hash exists. */
async function fetchZaycevDownloadUrl(trackId) {
  const metaUrl = `https://zaycev.net/api/external/track/filezmeta`;
  const metaRes = await fetch(metaUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackIds: [trackId], subscription: true }),
  });
  if (!metaRes.ok) throw new Error('meta failed');
  const meta = await metaRes.json();
  const track = meta.tracks?.[0];
  const hash = track?.download || track?.streaming;
  if (!hash) throw new Error('no download');

  if (!track?.download) return fetchZaycevStreamUrl(trackId);

  const dlUrl = `https://zaycev.net/api/external/track/download/${hash}`;
  const dlRes = await fetch(dlUrl);
  if (!dlRes.ok) throw new Error('download meta failed');
  const audioUrl = (await dlRes.text()).trim();
  if (!audioUrl) throw new Error('no url');
  return audioUrl;
}

async function playZaycevTrack(track) {
  setZaycevState('Загружаем…', 'loading');
  try {
    const audioUrl = await fetchZaycevStreamUrl(track.id);

    // Use the URL directly — the CDN sends CORS headers, no blob needed
    const id = `zaycev-${Date.now()}`;
    const record = {
      id,
      name: `${track.artist ? `${track.artist} - ` : ''}${track.title}.mp3`,
      title: track.title,
      artist: track.artist || 'Zaycev',
      size: 0,
      type: 'audio/mpeg',
      duration: track.duration,
      addedAt: Date.now(),
      zaycev: true,
      zaycevId: track.id,
      image: track.image || '',
      sourceUrl: audioUrl,
    };
    state.tracks.unshift(record);
    // Persist the record (not the blob) so the track survives page reload
    try { await db.put(STORE_TRACKS, record); } catch { /* quota or offline — ok */ }
    state.queue = [id, ...state.queue];
    renderLibrary();

    // Set audio src and play directly from the URL
    audio.src = audioUrl;
    loadedTrackId = id;
    state.currentId = id;
    renderPlayer(record);
    await audio.play();
    setZaycevState('Слушаем', 'success');
  } catch (error) {
    console.warn('Не удалось прослушать трек', error);
    const message = t('playbackStartError');
    setZaycevState(message, 'error');
    showToast(message);
  }
}

/* Detect iPhone/iPad. On iOS, triggering a programmatic download after
   async work is silently ignored; instead we hand the file to the share
   sheet ("Save to Files"), which requires a fresh user tap. */
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function anchorSaveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function canShareFile(file) {
  return Boolean(navigator.canShare && navigator.canShare({ files: [file] }));
}

function renderPendingSave(message, saveFn, source = 'zaycev') {
  const stateEl = source === 'youtube' ? youtubeState : source === 'yandex' ? yandexState : zaycevState;
  const setState = source === 'youtube' ? setYoutubeState : source === 'yandex' ? setYandexState : setZaycevState;
  if (!stateEl) return;
  stateEl.hidden = false;
  stateEl.className = 'zaycev-state success';
  stateEl.textContent = '';

  const msg = document.createElement('span');
  msg.textContent = `${message} `;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'link-btn';
  btn.textContent = IS_RU ? 'Сохранить файл' : 'Save file';
  btn.addEventListener('click', async () => {
    try {
      await saveFn();
    } catch (error) {
      if (error && error.name === 'AbortError') return; // user cancelled share
      setState(IS_RU ? 'Не удалось сохранить файл' : 'Could not save file', 'error');
    }
  });

  stateEl.append(msg, btn);
}

function saveDownloadedFile(blob, filename, source = 'zaycev') {
  if (String(blob?.type || '').toLowerCase().startsWith('video/')) throw new Error('Нужен файл только с аудио, без видео');
  if (IS_IOS) {
    const file = new File([blob], filename, { type: blob.type || 'audio/mpeg' });
    const sheet = source === 'youtube' ? youtubeSheet : source === 'yandex' ? yandexSheet : zaycevSheet;
    if (sheet && sheet.hidden) {
      sheet.hidden = false;
      document.body.classList.add('zaycev-open');
    }
    renderPendingSave(IS_RU ? 'Готово.' : 'Ready.', async () => {
      if (navigator.share && canShareFile(file)) {
        await navigator.share({ files: [file], title: filename });
      } else {
        anchorSaveBlob(blob, filename);
      }
      if (source === 'youtube') setYoutubeState(IS_RU ? 'Файл сохранён' : 'File saved', 'success');
      else if (source === 'yandex') setYandexState(IS_RU ? 'Файл сохранён' : 'File saved', 'success');
      else setZaycevState(IS_RU ? 'Файл сохранён' : 'File saved', 'success');
    }, source);
    return;
  }
  anchorSaveBlob(blob, filename);
}

async function downloadZaycevTrack(track) {
  setZaycevState('Скачиваем…', 'loading');
  try {
    const audioUrl = await fetchZaycevDownloadUrl(track.id);
    const res = await fetch(audioUrl, { credentials: 'omit' });
    if (!res.ok) throw new Error('audio fetch');
    const blob = await res.blob();

    // Trigger a download. On iPhone, hand off to the share sheet ("Save to
    // Files"); programmatic downloads after async work are silently ignored.
    const downloadName = `${track.artist ? `${track.artist} - ` : ''}${track.title}.mp3`;
    saveDownloadedFile(blob, downloadName);

    // Also save to the in-app library for offline listening
    const id = `zaycev-dl-${Date.now()}`;
    const record = {
      id,
      name: `${track.artist ? `${track.artist} - ` : ''}${track.title}.mp3`,
      title: track.title,
      artist: track.artist || 'Zaycev',
      size: blob.size,
      type: blob.type || 'audio/mpeg',
      duration: track.duration,
      addedAt: Date.now(),
      zaycev: true,
      zaycevId: track.id,
      image: track.image || '',
    };
    state.tracks.unshift(record);
    state.queue = [id, ...state.queue];
    try {
      await db.put(STORE_TRACKS, record);
      await db.put(STORE_BLOBS, blob, id);
      renderLibrary();
      if (!IS_IOS) setZaycevState('Скачано и добавлено в медиатеку', 'success');
    } catch {
      renderLibrary();
      if (!IS_IOS) setZaycevState('Файл сохранён в загрузки', 'success');
    }
  } catch {
    setZaycevState('Не удалось скачать трек', 'error');
  }
}

/* ================= Яндекс Музыка =================
   Перенос медиатеки из Яндекс Музыки со скачиванием в локальную медиатеку.
   Подключение: встроенный OAuth 2.0 (пople). Токен только в сессии.
   Скачивание: через Cloudflare Worker (/yandex/*),最高 битрейт до 320 кбит/с. */

function setYandexState(message, kind = 'loading') {
  if (!yandexState) return;
  yandexState.hidden = false;
  yandexState.className = `zaycev-state ${kind}`;
  yandexState.textContent = message;
}

function openYandex() {
  if (!yandexSheet) return;
  yandexSheet.hidden = false;
  document.body.classList.add('zaycev-open');
  yandexInput.focus();
  if (!yandexToken) {
    setYandexState('Войдите в Яндекс, чтобы перенести медиатеку');
    yandexList.innerHTML = '';
  }
}

function closeYandex() {
  if (!yandexSheet) return;
  yandexSheet.hidden = true;
  if (!youtubeSheet || youtubeSheet.hidden) {
    if (!zaycevSheet || zaycevSheet.hidden) document.body.classList.remove('zaycev-open');
  }
}

async function yandexConnect() {
  if (!YANDEX_CLIENT_ID) {
    setYandexState('Не задан YANDEX_CLIENT_ID в app.js. Зарегистрируйте OAuth-приложение на oauth.yandex.ru', 'error');
    return;
  }
  const redirectUri = window.location.origin;
  const scope = 'login:music';
  const authorizeUrl =
    `https://oauth.yandex.ru/authorize?response_type=token` +
    `&client_id=${encodeURIComponent(YANDEX_CLIENT_ID)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent(scope)}`;
  const popup = window.open(authorizeUrl, 'yandex-oauth', 'width=520,height=620');
  if (!popup) {
    setYandexState('Браузер заблокировал всплывающее окно входа', 'error');
    return;
  }
  setYandexState('Вход в Яндекс…');
}

function yandexAuthComplete(token) {
  yandexToken = token;
  setYandexState('Получаем профиль…');
  yandexFetch('/yandex/me').then((data) => {
    yandexLogin = data.account?.login || '';
    setYandexState(`Вход как ${yandexLogin || yandexLogin}`, 'success');
    yandexGo.textContent = IS_RU ? 'Обновить плейлисты' : 'Refresh playlists';
    yandexLoadPlaylists();
  }).catch((err) => {
    setYandexState(err.message || 'Не удалось получить профиль Яндекс', 'error');
  });
}

// ---------- Запросы к Яндекс Музыке через Cloudflare Worker ----------

async function yandexFetch(path, signal) {
  const base = YANDEX_WORKER_URL || window.location.origin;
  const res = await fetch(`${base}${path}`, {
    headers: { 'X-Yandex-Token': yandexToken },
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });
  if (res.status === 401) throw new Error('Токен недействителен. Войдите заново.');
  if (!res.ok) throw new Error(`Ошибка ${res.status}`);
  return res.json();
}

async function fetchYandexAudio(downloadUrl, signal) {
  if (YANDEX_WORKER_URL) {
    const res = await fetch(`${YANDEX_WORKER_URL}/proxy-audio?url=${encodeURIComponent(downloadUrl)}`, {
      credentials: 'omit',
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) throw new Error('прокси аудио');
    return res.blob();
  }
  const res = await fetch(downloadUrl, { credentials: 'omit', ...(signal ? { signal } : {}) });
  if (!res.ok) throw new Error('загрузка аудио');
  return res.blob();
}

// ---------- Плейлисты ----------

async function yandexLoadPlaylists() {
  setYandexState('Загружаем плейлисты…');
  try {
    const data = await yandexFetch('/yandex/playlists');
    renderYandexPlaylists(data.playlists || []);
  } catch (err) {
    setYandexState(err.message || 'Не удалось загрузить плейлисты', 'error');
  }
}

function renderYandexPlaylists(playlists) {
  yandexList.innerHTML = '';
  if (!playlists.length) {
    setYandexState('Плейлисты не найдены', 'empty');
    return;
  }
  setYandexState(`Плейлистов: ${playlists.length}`, 'success');
  const fragment = document.createDocumentFragment();
  playlists.forEach((pl) => {
    const li = document.createElement('li');
    li.className = 'zaycev-item';

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'zaycev-play';
    open.textContent = 'Открыть';
    open.addEventListener('click', () => yandexLoadTracks(pl.kind, pl.id));

    const meta = document.createElement('div');
    meta.className = 'zaycev-meta';
    const title = document.createElement('button');
    title.type = 'button';
    title.className = 'zaycev-title';
    title.textContent = pl.title || 'Плейлист';
    title.addEventListener('click', () => yandexLoadTracks(pl.kind, pl.id));
    const info = document.createElement('div');
    info.className = 'zaycev-info';
    info.textContent = `${pl.trackCount || 0} трек${plural(pl.trackCount || 0, '', 'а', 'ов')}`;

    meta.append(title, info);
    li.append(open, meta);
    fragment.appendChild(li);
  });
  yandexList.appendChild(fragment);
}

// ---------- Треки плейлиста ----------

async function yandexLoadTracks(kind, id) {
  setYandexState('Загружаем треки…');
  try {
    const data = await yandexFetch(`/yandex/playlists/${kind}/${id}/tracks`);
    renderYandexTracks(data.tracks || []);
  } catch (err) {
    setYandexState(err.message || 'Не удалось загрузить треки', 'error');
  }
}

function renderYandexTracks(tracks) {
  yandexList.innerHTML = '';
  if (!tracks.length) {
    setYandexState('Треки не найдены', 'empty');
    return;
  }
  setYandexState(`Треков: ${tracks.length}`, 'success');
  const fragment = document.createDocumentFragment();
  tracks.forEach((track) => {
    const li = document.createElement('li');
    li.className = 'zaycev-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = track.id;
    checkbox.className = 'yandex-track-checkbox';

    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'zaycev-download yandex-download-one';
    download.textContent = 'Скачать';
    download.title = track.title;
    download.addEventListener('click', () => yandexDownloadTrack(track));

    const meta = document.createElement('div');
    meta.className = 'zaycev-meta';
    const title = document.createElement('div');
    title.className = 'zaycev-title';
    title.textContent = track.title || 'Трек';
    const artists = document.createElement('div');
    artists.className = 'zaycev-artist';
    artists.textContent = (track.artists && track.artists.length ? track.artists.join(', ') : track.artist || 'Яндекс Музыка');
    const info = document.createElement('div');
    info.className = 'zaycev-info';
    info.textContent = track.durationMs ? formatTime(track.durationMs / 1000) : '';

    meta.append(title, artists, info);
    li.append(checkbox, download, meta);
    fragment.appendChild(li);
  });
  yandexList.appendChild(fragment);

  // Кнопка массового скачивания выбранного
  const batchBar = document.createElement('div');
  batchBar.style.cssText = 'margin-top:10px;display:flex;gap:8px;align-items:center;';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'primary-btn yandex-download-selected';
  btn.textContent = IS_RU ? 'Скачать выбранное' : 'Download selected';
  btn.addEventListener('click', yandexDownloadSelected);
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'link-btn yandex-download-cancel';
  cancel.textContent = IS_RU ? 'Отмена' : 'Cancel';
  cancel.hidden = true;
  cancel.addEventListener('click', yandexCancelDownloads);
  batchBar.append(btn, cancel);
  yandexList.appendChild(batchBar);
}

// ---------- Скачивание одного трека ----------

async function yandexDownloadTrack(track) {
  const btn = Array.from(yandexList.querySelectorAll('.yandex-download-one')).find(
    (b) => b.title === track.title && b.closest('li').querySelector('.yandex-track-checkbox')?.value === track.id,
  );
  const origText = btn ? btn.textContent : '';
  if (btn) btn.textContent = IS_RU ? 'Скачиваем…' : 'Downloading…';
  try {
    setYandexState(`Скачиваем: ${track.title}`, 'loading');
    const info = await yandexFetch(`/yandex/tracks/${track.id}/download-info`);
    const downloadUrl = info.downloadUrl || info.url || info.link;
    if (!downloadUrl) throw new Error('нет ссылки на скачивание');
    const blob = await fetchYandexAudio(downloadUrl);
    const artistName = (track.artists && track.artists.length ? track.artists.join(', ') : track.artist || 'Яндекс Музыка');
    const downloadName = `${artistName} - ${track.title}.mp3`;
    saveDownloadedFile(blob, downloadName, 'yandex');

    const id = `yandex-dl-${Date.now()}`;
    const record = {
      id,
      name: downloadName,
      title: track.title,
      artist: artistName,
      size: blob.size,
      type: blob.type || 'audio/mpeg',
      duration: track.durationMs ? track.durationMs / 1000 : 0,
      addedAt: Date.now(),
      yandex: true,
      yandexId: track.id,
      image: track.coverUrl || '',
    };
    state.tracks.unshift(record);
    state.queue = [id, ...state.queue];
    await db.put(STORE_TRACKS, record);
    await db.put(STORE_BLOBS, blob, id);
    renderLibrary();
    setYandexState('Добавлено в медиатеку', 'success');
  } catch (err) {
    setYandexState(err.message || 'Не удалось скачать трек', 'error');
  } finally {
    if (btn) btn.textContent = origText;
  }
}

// ---------- Скачивание выбранного (пачка) ----------

let yandexSelectedIds = new Set();
yandexList.addEventListener('change', (event) => {
  if (event.target.classList.contains('yandex-track-checkbox')) {
    if (event.target.checked) yandexSelectedIds.add(event.target.value);
    else yandexSelectedIds.delete(event.target.value);
  }
});

async function yandexDownloadSelected() {
  const selected = Array.from(yandexList.querySelectorAll('.yandex-track-checkbox:checked')).map((cb) => cb.value);
  if (!selected.length) {
    setYandexState('Выберите хотя бы один трек', 'error');
    return;
  }
  // Собираем треки из текущего отрендеренного списка
  const tracks = [];
  for (const li of yandexList.querySelectorAll('li')) {
    const cb = li.querySelector('.yandex-track-checkbox');
    if (!cb || !selected.includes(cb.value)) continue;
    const titleEl = li.querySelector('.zaycev-title');
    const artistEl = li.querySelector('.zaycev-artist');
    tracks.push({
      id: cb.value,
      title: titleEl ? titleEl.textContent : '',
      artists: artistEl ? [artistEl.textContent] : [],
      durationMs: 0,
    });
  }
  await yandexDownloadBatch(tracks);
}

let yandexDownloadActive = false;
async function yandexDownloadBatch(tracks) {
  if (yandexDownloadActive) return;
  yandexDownloadActive = true;
  const abort = new AbortController();
  yandexDownloadAbortControllers.set('batch', abort);
  const cancelBtn = yandexList.querySelector('.yandex-download-cancel');
  if (cancelBtn) cancelBtn.hidden = false;

  const total = tracks.length;
  let done = 0, failed = 0, skipped = 0;
  const CONCURRENCY = 2;
  const queue = [...tracks];
  const workers = [];

  const runWorker = async () => {
    while (queue.length && !abort.signal.aborted) {
      const track = queue.shift();
      if (abort.signal.aborted) break;
      try {
        const info = await yandexFetch(`/yandex/tracks/${track.id}/download-info`, abort.signal);
        const downloadUrl = info.downloadUrl || info.url || info.link;
        if (!downloadUrl) { skipped++; continue; }
        const blob = await fetchYandexAudio(downloadUrl, abort.signal);
        const artistName = (track.artists && track.artists.length ? track.artists.join(', ') : 'Яндекс Музыка');
        const downloadName = `${artistName} - ${track.title}.mp3`;
        saveDownloadedFile(blob, downloadName, 'yandex');

        const id = `yandex-dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const record = {
          id, name: downloadName, title: track.title, artist: artistName,
          size: blob.size, type: blob.type || 'audio/mpeg',
          duration: track.durationMs ? track.durationMs / 1000 : 0,
          addedAt: Date.now(), yandex: true, yandexId: track.id,
          image: track.coverUrl || '',
        };
        state.tracks.unshift(record);
        state.queue = [id, ...state.queue];
        await db.put(STORE_TRACKS, record);
        await db.put(STORE_BLOBS, blob, id);
        done++;
      } catch (err) {
        if (err.name === 'AbortError') break;
        failed++;
      }
      setYandexState(`${IS_RU ? 'Готово' : 'Done'}: ${done}/${total} ${failed ? `(ошибок: ${failed})` : ''}`, 'loading');
    }
    renderLibrary();
  };

  for (let i = 0; i < Math.min(CONCURRENCY, tracks.length); i++) workers.push(runWorker());
  await Promise.all(workers);

  yandexDownloadActive = false;
  yandexDownloadAbortControllers.delete('batch');
  if (cancelBtn) cancelBtn.hidden = true;
  const msg = `${IS_RU ? 'Завершено' : 'Completed'}: ${done}/${total} ${skipped ? `(пропущено: ${skipped})` : ''} ${failed ? `(ошибок: ${failed})` : ''}`;
  setYandexState(msg, done ? 'success' : 'error');
}

function yandexCancelDownloads() {
  const abort = yandexDownloadAbortControllers.get('batch');
  if (abort) abort.abort();
  yandexDownloadActive = false;
  setYandexState(IS_RU ? 'Отменено пользователем' : 'Cancelled by user', 'loading');
}

/* ================= Универсальный поиск и скачивание =================
   Поиск по открытым источникам (без Яндекс Музыки и YouTube):
   Internet Archive, Zaycev, SoundCloud, Bandcamp.
   Результаты дедуплицируются по исполнителю+названию; скачивается
   наилучшее качество из доступных источников. */

const UNI_STATE = {
  activeDownloads: new Map(),
  abortControllers: new Map(),
};

const UNI_SOURCES = [
  { name: 'Internet Archive', search: searchInternetArchive, qualityKbps: 192 },
  { name: 'Zaycev', search: searchZaycevUnified, qualityKbps: 320 },
  { name: 'SoundCloud', search: searchSoundCloud, qualityKbps: 128 },
  { name: 'Bandcamp', search: searchBandcamp, qualityKbps: 128 },
];

function setUniState(message, kind = 'loading') {
  if (!uniState) return;
  uniState.hidden = false;
  uniState.className = `zaycev-state ${kind}`;
  uniState.textContent = message;
}

function openUni() {
  if (!uniSheet) return;
  uniSheet.hidden = false;
  document.body.classList.add('zaycev-open');
  uniInput.focus();
  uniList.innerHTML = '';
  setUniState('');
}

function closeUni() {
  if (!uniSheet) return;
  uniSheet.hidden = true;
  if (!youtubeSheet || youtubeSheet.hidden) {
    if (!zaycevSheet || zaycevSheet.hidden) {
      if (!yandexSheet || yandexSheet.hidden) document.body.classList.remove('zaycev-open');
    }
  }
}

function normalizeUniKey(artist, title) {
  const s = (a) => String(a || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const a = s(artist);
  const t = s(title)
    .replace(/\b(feat|ft|featuring|remix|official|audio|video|lyric|hd|hq|full|album|version|edit|radio|single)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${a}:::${t}`;
}

async function fetchWithTimeout(url, opts = {}, ms = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  const signal = opts.signal || controller.signal;
  if (opts.signal) {
    const onAbort = () => controller.abort();
    signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await fetch(url, { ...opts, signal, credentials: 'omit' });
    clearTimeout(timeout);
    return res;
  } finally {
    clearTimeout(timeout);
  }
}

/* ---------- Internet Archive ---------- */

async function searchInternetArchive(query) {
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier,title,creator,date&rows=20&output=json`;
  try {
    const res = await fetchWithTimeout(url, {}, 15000);
    if (!res.ok) return [];
    const data = await res.json();
    const docs = data.response?.docs || [];
    return docs.map((doc) => ({
      id: `ia-${doc.identifier}`,
      source: 'Internet Archive',
      sourceId: doc.identifier,
      title: doc.title || 'Без названия',
      artist: doc.creator || 'Internet Archive',
      duration: 0,
      qualityKbps: 192,
      downloadUrl: `https://archive.org/download/${doc.identifier}/${doc.identifier}_v2.mp3`,
      thumbnail: '',
    }));
  } catch (error) {
    console.warn('Internet Archive search failed:', error);
    return [];
  }
}

/* ---------- Zaycev (unified wrapper) ---------- */

async function searchZaycevUnified(query) {
  try {
    const searchUrl = `https://zaycev.net/api/external/pages/search/tracks?q=${encodeURIComponent(query)}&page=1&limit=20`;
    const response = await fetch(searchUrl, { credentials: 'omit' });
    if (!response.ok) return [];
    const data = await response.json();
    const trackIds = data.trackIds || [];
    const tracksInfo = data.tracksInfo || {};
    const rows = [];
    for (const trackId of trackIds) {
      const info = tracksInfo[String(trackId)];
      if (!info) continue;
      rows.push({
        id: `zaycev-${trackId}`,
        source: 'Zaycev',
        sourceId: String(trackId),
        title: info.track || '',
        artist: info.artistName || '',
        duration: info.duration ? parseZaycevDuration(info.duration) : 0,
        qualityKbps: info.bitrate || 320,
        size: info.size || 0,
        image: info.imageWebp || info.imageJpg || '',
        downloadEnabled: info.downloadEnabled === true,
        zaycevTrackId: String(trackId),
      });
    }
    return rows;
  } catch (error) {
    console.warn('Zaycev unified search failed:', error);
    return [];
  }
}

/* ---------- SoundCloud (public page, best effort) ---------- */

async function searchSoundCloud(query) {
  try {
    // SoundCloud public search page — scrape embedded JSON
    const url = `https://soundcloud.com/search?q=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(url, {}, 15000);
    if (!res.ok) return [];
    const html = await res.text();
    const results = [];
    // Look for track data in the page
    const trackMatches = html.matchAll(/"permalink_url":"([^"]+)".*?"title":"([^"]+)".*?"username":"([^"]+)"/gs);
    let count = 0;
    for (const m of trackMatches) {
      if (count >= 10) break;
      const permalink = m[1];
      const title = m[2].replace(/\\"/g, '"');
      const username = m[3].replace(/\\"/g, '"');
      const trackId = permalink.split('/').pop();
      results.push({
        id: `sc-${trackId}`,
        source: 'SoundCloud',
        sourceId: trackId,
        title,
        artist: username,
        duration: 0,
        qualityKbps: 128,
        downloadUrl: permalink,
        thumbnail: '',
      });
      count++;
    }
    return results;
  } catch (error) {
    console.warn('SoundCloud search failed:', error);
    return [];
  }
}

/* ---------- Bandcamp (public search, best effort) ---------- */

async function searchBandcamp(query) {
  try {
    const url = `https://bandcamp.com/search?q=${encodeURIComponent(query)}&item_type=t`;
    const res = await fetchWithTimeout(url, {}, 15000);
    if (!res.ok) return [];
    const html = await res.text();
    const results = [];
    const itemMatches = html.matchAll(/<div class="result-item[^>]*>.*?<a[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>.*?<div class="artist">(.*?)<\/div>/gs);
    let count = 0;
    for (const m of itemMatches) {
      if (count >= 10) break;
      const href = m[1];
      const title = m[2].replace(/<[^>]*>/g, '').trim();
      const artist = m[3].replace(/<[^>]*>/g, '').trim();
      results.push({
        id: `bc-${href.split('/').pop() || Date.now()}`,
        source: 'Bandcamp',
        sourceId: href,
        title,
        artist,
        duration: 0,
        qualityKbps: 128,
        downloadUrl: `https://bandcamp.com${href.startsWith('/') ? '' : ''}${href}`,
        thumbnail: '',
      });
      count++;
    }
    return results;
  } catch (error) {
    console.warn('Bandcamp search failed:', error);
    return [];
  }
}

/* ---------- Универсальный поиск с дедупликацией ---------- */

async function unifiedSearch(query) {
  if (!query.trim()) return [];

  setUniState('Ищем по всем источникам…');
  uniList.innerHTML = '';

  const allResults = [];
  await Promise.all(UNI_SOURCES.map(async (source) => {
    try {
      const results = await source.search(query);
      for (const r of results) {
        r.qualityKbps = r.qualityKbps || source.qualityKbps;
        r.sourceName = source.name;
        allResults.push(r);
      }
    } catch (error) {
      console.warn(`Source ${source.name} failed:`, error);
    }
  }));

  // Дедупликация: по ключу исполнитель:::название, оставляем наилучшее качество
  const byKey = new Map();
  for (const r of allResults) {
    const key = normalizeUniKey(r.artist, r.title);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, r);
    } else if (r.qualityKbps > existing.qualityKbps) {
      byKey.set(key, r);
    } else if (r.qualityKbps === existing.qualityKbps && r.source === 'Zaycev') {
      // При равном качестве предпочитаем Zaycev (надёжнее)
      byKey.set(key, r);
    }
  }

  const deduped = Array.from(byKey.values())
    .sort((a, b) => b.qualityKbps - a.qualityKbps)
    .slice(0, 30);

  renderUniTracks(deduped);
  setUniState(`${IS_RU ? 'Найдено' : 'Found'}: ${deduped.length}`, deduped.length ? 'success' : 'empty');
  return deduped;
}

/* ---------- Отрисовка результатов ---------- */

function renderUniTracks(tracks) {
  if (!uniList) return;
  uniList.innerHTML = '';
  if (!tracks.length) {
    setUniState('Ничего не найдено', 'empty');
    return;
  }

  const fragment = document.createDocumentFragment();
  tracks.forEach((track) => {
    const li = document.createElement('li');
    li.className = 'zaycev-item';

    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'zaycev-play';
    play.textContent = 'Слушать';
    play.addEventListener('click', () => playUniTrack(track));

    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'zaycev-download';
    download.textContent = IS_RU ? 'Скачать' : 'Download';
    download.title = `${track.artist} - ${track.title}`;
    download.addEventListener('click', () => downloadUniTrack(track));

    const meta = document.createElement('div');
    meta.className = 'zaycev-meta';
    const titleEl = document.createElement('button');
    titleEl.type = 'button';
    titleEl.className = 'zaycev-title';
    titleEl.textContent = track.title || 'Трек';
    titleEl.addEventListener('click', () => {
      closeUni();
      void playUniTrack(track);
    });
    const artistEl = document.createElement('div');
    artistEl.className = 'zaycev-artist';
    artistEl.textContent = `${track.artist} · ${track.sourceName}`;
    const infoEl = document.createElement('div');
    infoEl.className = 'zaycev-info';
    infoEl.textContent = [
      track.qualityKbps ? `${track.qualityKbps} кбит/с` : '',
      track.duration ? formatTime(track.duration) : '',
    ].filter(Boolean).join(' · ');
    meta.append(titleEl, artistEl, infoEl);

    const actions = document.createElement('div');
    actions.className = 'zaycev-item-actions';
    actions.append(play, download);
    li.append(actions, meta);
    fragment.appendChild(li);
  });
  uniList.appendChild(fragment);
}

/* ---------- Воспроизведение трека из универсального поиска ---------- */

async function playUniTrack(track) {
  setUniState('Загружаем…', 'loading');
  try {
    const audioUrl = await fetchUniAudioUrl(track);
    if (!audioUrl) throw new Error('Нет ссылки на аудио');

    const id = `uni-${Date.now()}`;
    const record = {
      id,
      name: `${track.artist ? `${track.artist} - ` : ''}${track.title}.mp3`,
      title: track.title,
      artist: track.artist || track.sourceName || 'Unknown',
      size: 0,
      type: 'audio/mpeg',
      duration: track.duration || 0,
      addedAt: Date.now(),
      uni: true,
      uniSource: track.source,
      uniSourceId: track.sourceId,
      image: track.image || '',
      sourceUrl: audioUrl,
    };
    state.tracks.unshift(record);
    try { await db.put(STORE_TRACKS, record); } catch { /* ok */ }
    state.queue = [id, ...state.queue];
    renderLibrary();

    audio.src = audioUrl;
    loadedTrackId = id;
    state.currentId = id;
    renderPlayer(record);
    await audio.play();
    setUniState('Слушаем', 'success');
    closeUni();
  } catch (error) {
    console.warn('Не удалось прослушать трек', error);
    setUniState(IS_RU ? 'Не удалось загрузить трек' : 'Could not load track', 'error');
  }
}

/* ---------- Скачивание наилучшего качества ---------- */

async function downloadUniTrack(track) {
  const key = track.id;
  if (UNI_STATE.activeDownloads.has(key)) return;
  setUniState(`Скачиваем: ${track.title}`, 'loading');

  const abort = new AbortController();
  UNI_STATE.abortControllers.set(key, abort);

  try {
    const audioUrl = await fetchUniAudioUrl(track, abort.signal);
    if (!audioUrl) throw new Error('Нет ссылки на аудио');

    const res = await fetch(audioUrl, { credentials: 'omit', signal: abort.signal });
    if (!res.ok) throw new Error(`audio fetch ${res.status}`);
    const blob = await res.blob();

    const downloadName = `${track.artist ? `${track.artist} - ` : ''}${track.title}.mp3`;
    saveDownloadedFile(blob, downloadName, 'uni');

    const id = `uni-dl-${Date.now()}`;
    const record = {
      id,
      name: downloadName,
      title: track.title,
      artist: track.artist || track.sourceName || 'Unknown',
      size: blob.size,
      type: blob.type || 'audio/mpeg',
      duration: track.duration || 0,
      addedAt: Date.now(),
      uni: true,
      uniSource: track.source,
      uniSourceId: track.sourceId,
      image: track.image || '',
    };
    state.tracks.unshift(record);
    state.queue = [id, ...state.queue];
    await db.put(STORE_TRACKS, record);
    await db.put(STORE_BLOBS, blob, id);
    renderLibrary();
    setUniState(IS_RU ? 'Скачано и добавлено в медиатеку' : 'Downloaded and added to library', 'success');
  } catch (error) {
    if (error.name === 'AbortError') return;
    console.warn('Не удалось скачать трек', error);
    setUniState(IS_RU ? 'Не удалось скачать трек' : 'Could not download track', 'error');
  } finally {
    UNI_STATE.activeDownloads.delete(key);
    UNI_STATE.abortControllers.delete(key);
  }
}

async function fetchUniAudioUrl(track, signal = null) {
  // Zaycev: используем существующий получение ссылки на скачивание
  if (track.zaycevTrackId) {
    try {
      return await fetchZaycevDownloadUrl(track.zaycevTrackId);
    } catch (error) {
      console.warn('Zaycev download URL failed:', error);
    }
  }
  // Прямая ссылка на скачивание (Internet Archive и др.)
  if (track.downloadUrl) {
    try {
      // Проверяем, что ссылка доступна (HEAD или GET с диапазоном)
      const res = await fetch(track.downloadUrl, { method: 'HEAD', credentials: 'omit', signal });
      if (res.ok) return track.downloadUrl;
    } catch {
      // HEAD может не поддерживаться — пробуем GET
    }
    return track.downloadUrl;
  }
  // SoundCloud / Bandcamp: ссылка на страницу, не на файл — пробуем через Worker
  if (track.downloadUrl && (track.source === 'SoundCloud' || track.source === 'Bandcamp')) {
    if (YANDEX_WORKER_URL) {
      try {
        return `${YANDEX_WORKER_URL}/proxy-audio?url=${encodeURIComponent(track.downloadUrl)}`;
      } catch { /* fall through */ }
    }
  }
  return null;
}

function cancelUniDownloads() {
  for (const [key, abort] of UNI_STATE.abortControllers) {
    abort.abort();
  }
  UNI_STATE.activeDownloads.clear();
  UNI_STATE.abortControllers.clear();
  setUniState(IS_RU ? 'Отменено пользователем' : 'Cancelled by user', 'loading');
}

/* ================= Режимы ================= */

async function clearLibrary() {
  if (!state.tracks.length) return;
  const confirmed = window.confirm(IS_RU ? 'Удалить всю музыку из медиатеки? Файлы в «Файлах» останутся.' : 'Delete all music from the library? Files in the "Files" app will remain.');
  if (!confirmed) return;

  resetPlayback();
  try {
    await db.clear(STORE_TRACKS);
    await db.clear(STORE_BLOBS);
  } catch (error) {
    console.error('Не удалось очистить медиатеку', error);
    showToast(t('removeError'));
  }
  state.queue = [];
  await loadLibrary();
  showToast(t('removed'));
}

/* ================= Режимы ================= */

function updateModeButtons() {
  npShuffle.classList.toggle('on', state.shuffle);
  npShuffle.setAttribute('aria-pressed', String(state.shuffle));

  npRepeat.classList.toggle('on', state.repeat !== 'off');
  npRepeat.classList.toggle('one', state.repeat === 'one');
  npRepeat.setAttribute('aria-pressed', String(state.repeat !== 'off'));
  npRepeat.setAttribute('aria-label', state.repeat === 'off'
    ? 'Повтор выключен'
    : state.repeat === 'one'
      ? 'Повтор одной песни'
      : 'Повтор всех песен');
}

function toggleShuffle() {
  state.shuffle = !state.shuffle;
  localStorage.setItem(SHUFFLE_KEY, state.shuffle ? '1' : '0');
  updateModeButtons();
  if (state.currentId) toggleShuffleQueue();
  showToast(state.shuffle ? t('shuffleOn') : t('shuffleOff'));
}

function cycleRepeat() {
  state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
  localStorage.setItem(REPEAT_KEY, state.repeat);
  updateModeButtons();
  showToast(
    state.repeat === 'off'
      ? t('repeatOff')
      : state.repeat === 'one'
        ? t('repeatOne')
        : t('repeatAll'),
  );
}

/* ================= События аудио ================= */

function onLoadedMetadata() {
  const duration = audio.duration;
  if (!Number.isFinite(duration) || duration <= 0) return;

  const track = getTrack(state.currentId);
  if (track && Math.abs((track.duration || 0) - duration) > 1) {
    track.duration = duration;
    db.put(STORE_TRACKS, track).catch(() => {});
    const row = list.querySelector(`.track[data-id="${track.id}"] .track-dur`);
    if (row) row.textContent = formatTime(duration);
  }

  updateSeekUI(audio.currentTime || 0, duration);
  updatePositionState();
}

function onTimeUpdate() {
  if (userSeeking) return;

  updateSeekUI(audio.currentTime, audio.duration);

  if (Date.now() - lastPositionUpdate > 900) {
    lastPositionUpdate = Date.now();
    updatePositionState();
  }
}

function onEnded() {
  if (state.repeat === 'one') {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }

  const queue = state.queue;
  const index = queue.indexOf(state.currentId);
  const nextId = index >= 0 && index + 1 < queue.length
    ? queue[index + 1]
    : state.repeat === 'all' && queue.length
      ? queue[0]
      : null;

  if (nextId) {
    playById(nextId);
  } else {
    audio.currentTime = 0;
    updateSeekUI(0, audio.duration);
    setPlayingUI(false);
  }
}

/* ================= Интерфейс ================= */

function pickFiles() {
  fileInput.click();
}

function bindEvents() {
  addBtn.addEventListener('click', pickFiles);
  addBtn2.addEventListener('click', pickFiles);

  fileInput.addEventListener('change', () => {
    // Копируем список до сброса value: FileList живой и очищается вместе с input
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (files.length) importFiles(files);
  });

  clearBtn.addEventListener('click', clearLibrary);

  youtubeBtn.addEventListener('click', openYoutube);
  youtubeClose.addEventListener('click', closeYoutube);
  youtubeSheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeYoutube();
  });
  youtubeGo.addEventListener('click', youtubeSearch);
  youtubeInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') youtubeSearch();
  });

  zaycevBtn.addEventListener('click', openZaycev);
  zaycevClose.addEventListener('click', closeZaycev);
  zaycevGo.addEventListener('click', zaycevSearch);
  zaycevInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') zaycevSearch();
  });

  yandexBtn.addEventListener('click', openYandex);
  yandexClose.addEventListener('click', closeYandex);
  yandexSheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeYandex();
  });
  yandexGo.addEventListener('click', () => {
    if (yandexToken) yandexLoadPlaylists();
    else yandexConnect();
  });
  yandexInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (yandexToken) yandexLoadPlaylists();
      else yandexConnect();
    }
  });

  uniBtn.addEventListener('click', openUni);
  uniClose.addEventListener('click', closeUni);
  uniSheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeUni();
  });
  uniGo.addEventListener('click', () => unifiedSearch(uniInput.value));
  uniInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') unifiedSearch(uniInput.value);
  });

  list.addEventListener('click', (event) => {
    const removeButton = event.target.closest('.track-del');
    if (removeButton) {
      const item = removeButton.closest('.track');
      if (item) removeTrack(item.dataset.id);
      return;
    }

    const item = event.target.closest('.track');
    if (!item) return;
    const id = item.dataset.id;
    if (id === state.currentId) {
      togglePlay();
    } else {
      playById(id, { rebuildQueue: true });
    }
  });

  playBtn.addEventListener('click', togglePlay);
  npPlay.addEventListener('click', togglePlay);
  nextBtn.addEventListener('click', playNext);
  playerActionBtn.addEventListener('click', handlePlayerAction);
  npNext.addEventListener('click', playNext);
  npPrev.addEventListener('click', playPrevious);
  npShuffle.addEventListener('click', toggleShuffle);
  npRepeat.addEventListener('click', cycleRepeat);
  npClose.addEventListener('click', closeNowPlaying);

  miniPlayer.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    openNowPlaying();
  });

  searchInput.addEventListener('input', () => {
    state.filter = searchInput.value;
    renderLibrary();
  });

  const startSeeking = () => { userSeeking = true; };
  const stopSeeking = () => { userSeeking = false; };

  npSeek.addEventListener('pointerdown', startSeeking);
  npSeek.addEventListener('input', () => {
    const duration = audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const position = (Number(npSeek.value) / 1000) * duration;
    audio.currentTime = position;
    updateSeekUI(position, duration);
  });
  npSeek.addEventListener('change', stopSeeking);
  npSeek.addEventListener('pointerup', stopSeeking);

  audio.addEventListener('play', () => setPlayingUI(true));
  audio.addEventListener('pause', () => setPlayingUI(false));
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('loadedmetadata', onLoadedMetadata);
  audio.addEventListener('timeupdate', onTimeUpdate);
  audio.addEventListener('error', () => {
    if (audio.src) showToast(t('playbackError'), 3000);
  });

  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length) {
      importFiles(event.dataTransfer.files);
    }
  });

  document.addEventListener('keydown', (event) => {
    const tag = (event.target && event.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target.isContentEditable) return;

    if (event.code === 'Space') {
      event.preventDefault();
      togglePlay();
    } else if (event.key === 'Escape' && !nowPlaying.hidden) {
      closeNowPlaying();
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .catch((error) => console.error('Не удалось зарегистрировать service worker', error));
    });
  }

  /* ---------- Свайп влево для удаления трека ---------- */

  let touchStartX = 0;
  let touchCurrentX = 0;
  let swipeTrackItem = null;

  list.addEventListener('touchstart', (event) => {
    const item = event.target.closest('.track');
    if (!item) return;
    swipeTrackItem = item;
    touchStartX = event.changedTouches[0].screenX;
    swipeTrackItem.style.transition = 'none';
    swipeTrackItem.style.transform = 'translateX(0)';
  }, { passive: true });

  list.addEventListener('touchmove', (event) => {
    if (!swipeTrackItem) return;
    touchCurrentX = event.changedTouches[0].screenX;
    const delta = touchCurrentX - touchStartX;
    if (delta < 0) {
      swipeTrackItem.style.transform = `translateX(${delta}px)`;
      swipeTrackItem.style.background = 'rgba(250, 45, 72, 0.08)';
    }
  }, { passive: true });

  list.addEventListener('touchend', () => {
    if (!swipeTrackItem) return;
    const delta = touchCurrentX - touchStartX;
    swipeTrackItem.style.transition = 'transform 0.2s ease, background 0.2s ease';
    swipeTrackItem.style.transform = 'translateX(0)';
    swipeTrackItem.style.background = '';
    if (delta < -70) {
      const id = swipeTrackItem.dataset.id;
      if (id) removeTrack(id);
    }
    swipeTrackItem = null;
  });
}

/* ================= Плагины ================= */

function hasMp3Signature(bytes) {
  if (!bytes || bytes.length < 2) return false;
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}

async function hasMp3BlobSignature(blob) {
  if (!(blob instanceof Blob) || blob.size === 0) return false;
  try {
    return hasMp3Signature(new Uint8Array(await blob.slice(0, 3).arrayBuffer()));
  } catch {
    return false;
  }
}

function safeMp3Name(artist, title) {
  const cleanComponent = (value) => String(value || '')
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, ' ')
    .replace(/\.(mp3|m4a|m4b|mp4|m4v|mov|mkv|webm|ogg|oga|opus|aac|wav|flac|avi|mpeg|mpg|wmv|3gp|3g2|aiff|aif|caf)$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
  const artistPart = cleanComponent(artist);
  const titlePart = cleanComponent(title);
  const base = `${artistPart || ''} - ${titlePart || ''}`
    .replace(/^\s*-\s*|\s*-\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180)
    .replace(/[. ]+$/g, '')
    .trim() || 'Audio';
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(base);
  return `${reserved ? `_${base}`.slice(0, 180) : base}.mp3`;
}

async function saveConvertedAudioRecord(record, blob, replaceOutputId = '') {
  const replacingInvalidOutput = replaceOutputId === record.id;
  if (replaceOutputId && !replacingInvalidOutput) throw new Error('Нельзя заменить другую запись');

  const existingTrack = await db.get(STORE_TRACKS, record.id).catch(() => null);
  const existingBlob = replacingInvalidOutput ? await db.get(STORE_BLOBS, record.id).catch(() => null) : null;
  if (existingTrack && !replacingInvalidOutput) throw new Error('Запись с таким id уже существует');
  if (replacingInvalidOutput && !existingTrack) throw new Error('Нечего заменять: записи с таким id нет');
  if (replacingInvalidOutput && existingTrack) {
    const trackSource = trackSourceId(existingTrack);
    const recordSource = trackSourceId(record);
    if (trackSource && recordSource && trackSource !== recordSource) throw new Error('Нельзя заменить запись другого источника');
    const existingValid = String(existingTrack.type || '').toLowerCase() === 'audio/mpeg'
      && String(existingTrack.name || '').toLowerCase().endsWith('.mp3')
      && existingBlob
      && existingBlob.size
      && String(existingBlob.type || '').toLowerCase() === 'audio/mpeg'
      && await hasMp3BlobSignature(existingBlob);
    if (existingValid && existingTrack.sourceType === 'youtube-music-to-mp3' && existingTrack.outputStatus !== 'invalid') {
      throw new Error('Запись с таким id уже содержит корректный MP3');
    }
  }

  const database = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
    transaction.oncomplete = () => resolve(record);
    transaction.onerror = () => reject(transaction.error || new Error('Транзакция не завершена'));
    transaction.onabort = () => reject(transaction.error || new Error('Транзакция отменена'));
    try {
      const tracks = transaction.objectStore(STORE_TRACKS);
      const blobs = transaction.objectStore(STORE_BLOBS);
      if (replacingInvalidOutput) {
        tracks.put(record);
        blobs.put(blob, record.id);
      } else {
        tracks.add(record);
        blobs.add(blob, record.id);
      }
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

async function addConvertedAudio(file, metadata = {}) {
  if (!(file instanceof Blob) || file.size === 0) {
    throw new TypeError(IS_RU ? 'Выберите непустой MP3-файл' : 'Choose a non-empty MP3 file');
  }
  if (String(file.type || '').toLowerCase().startsWith('video/')) {
    throw new Error(IS_RU ? 'Нужен файл только с аудио, без видео' : 'Audio-only file required');
  }

  const head = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  if (!hasMp3Signature(head)) {
    throw new Error(IS_RU ? 'Файл не похож на MP3' : 'The file is not a valid MP3');
  }

  const originalName = String(metadata.originalName || file.name || '').trim();
  const parsed = parseFileName(originalName || file.name);
  const title = String(metadata.title || parsed.title || (IS_RU ? 'Аудио' : 'Audio')).trim();
  const artist = String(metadata.artist || parsed.artist || (IS_RU ? 'Видео' : 'Video')).trim();
  const safeName = `${artist} - ${title}`
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || (IS_RU ? 'Аудио' : 'Audio');
  const bitrate = [128, 192, 320].includes(Number(metadata.bitrate)) ? Number(metadata.bitrate) : 192;
  const duration = Number.isFinite(Number(metadata.duration)) && Number(metadata.duration) > 0
    ? Number(metadata.duration)
    : null;
  const id = `mp3-${makeId()}`;
  const record = {
    id,
    name: `${safeName}.mp3`,
    title: title || (IS_RU ? 'Аудио' : 'Audio'),
    artist: artist || (IS_RU ? 'Видео' : 'Video'),
    size: file.size,
    type: 'audio/mpeg',
    duration,
    addedAt: Date.now(),
    source: 'video-to-mp3',
    sourceType: 'video-to-mp3',
    originalName,
    bitrate,
  };

  await saveConvertedAudioRecord(record, file);
  await loadLibrary();
  return record;
}

window.NoipaMusicPluginApi = Object.freeze({
  version: 1,
  addConvertedAudio,
  cancelRemoteConversion: cancelYoutubeConversion,
  showToast,
  formatTime,
  formatSize,
  getLanguage: () => (IS_RU ? 'ru' : 'en'),
});

/* ================= Запуск ================= */

function restoreModes() {
  state.shuffle = localStorage.getItem(SHUFFLE_KEY) === '1';
  const repeat = localStorage.getItem(REPEAT_KEY);
  state.repeat = repeat === 'all' || repeat === 'one' ? repeat : 'off';
  updateModeButtons();
}

async function init() {
  if (__yandexOAuthCallback) return; // popup-ответ OAuth: уже доставил токен в opener
  bindEvents();
  registerMediaSessionHandlers();
  restoreModes();

  await loadLibrary();

  const lastId = localStorage.getItem(LAST_TRACK_KEY);
  const lastTrack = lastId ? getTrack(lastId) : null;

  if (lastTrack) {
    state.currentId = lastTrack.id;
    buildQueue(lastTrack.id);
    renderPlayer(lastTrack);
    updateMediaSession(lastTrack);
    setPlayingUI(false);

    try {
      const blob = await db.get(STORE_BLOBS, lastTrack.id);
      if (blob) {
        objectURL = URL.createObjectURL(blob);
        audio.src = objectURL;
        loadedTrackId = lastTrack.id;
      }
    } catch (error) {
      console.error('Не удалось подготовить последнюю песню', error);
    }
  } else {
    renderPlayer(null);
  }

  renderLibrary();

  // Заставка при запуске: скрываем, когда интерфейс уже готов
  setTimeout(() => {
    document.getElementById('splash').classList.add('hidden');
  }, 1600);
}

init();
