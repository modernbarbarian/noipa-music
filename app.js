'use strict';

/* ============================================================
   «Медиатека» — локальный плеер в стиле Apple Music.
   Треки хранятся в IndexedDB, играют через <audio> + Blob URL.
   ============================================================ */

/* ================= IndexedDB ================= */

const DB_NAME = 'my-music';
const DB_VERSION = 2;
const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';
const STORE_SETTINGS = 'settings';

const LAST_TRACK_KEY = 'player.lastTrack';
const SHUFFLE_KEY = 'player.shuffle';
const REPEAT_KEY = 'player.repeat';
const THEME_KEY = 'noipa.theme';
const ICON_KEY = 'noipa.icon';
const FOLDER_NAME_KEY = 'noipa.folderName';
const LYRICS_SOURCES_KEY = 'noipa.lyricsSources';
const LYRICS_AUTO_LOAD_KEY = 'noipa.lyricsAutoLoad';
const COVER_SOURCES_KEY = 'noipa.coverSources';
const COVER_AUTO_LOAD_KEY = 'noipa.coverAutoLoad';
const COVER_SOURCES_DEFAULT = ['itunes', 'netease', 'deezer', 'musicbrainz'];
const COVER_SOURCE_LABELS = {
  itunes: 'iTunes',
  netease: 'NetEase',
  deezer: 'Deezer',
  musicbrainz: 'MusicBrainz',
};

let dbPromise = null;
let youtubeConversionActive = false;
let youtubeConversionCancelled = false;
let youtubeConversionToken = 0;
let youtubeSourceAbortController = null;
const youtubeDownloadsInFlight = new Map();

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
        if (!database.objectStoreNames.contains(STORE_SETTINGS)) {
          database.createObjectStore(STORE_SETTINGS);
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
  getAllKeys: (store) => dbRequest(store, 'readonly', (s) => s.getAllKeys()),
  put: async (store, value, key) => {
    const existed = store === STORE_TRACKS && key === undefined ? await dbRequest(store, 'readonly', (s) => s.get(value.id)).catch(() => null) : null;
    const result = await dbRequest(store, 'readwrite', (s) => (key === undefined ? s.put(value) : s.put(value, key)));
    if (store === STORE_TRACKS && key === undefined && !existed && !value.lyrics) void autoLoadLyricsForNewTrack(value);
    return result;
  },
  remove: (store, key) => dbRequest(store, 'readwrite', (s) => s.delete(key)),
  delete: (store, key) => dbRequest(store, 'readwrite', (s) => s.delete(key)),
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
    ariaPauseTrack: 'Пауза: {t}',
    ariaRemoveTrack: 'Удалить: {t}',
    uniSearching: 'Ищем по всем источникам…',
    uniLoading: 'Загружаем ещё…',
    uniFound: 'Найдено: {n}',
    uniUnavailable: 'не ответили: {n}',
    uniNoExact: 'Точных совпадений нет',
    uniNothing: 'Ничего не найдено',
    uniError: 'Не удалось загрузить результаты',
    uniRetry: 'Повторить',
    uniEnd: 'Больше результатов нет',
    uniExact: 'Точные совпадения',
    uniRelated: 'По теме',
    uniSimilar: 'Похожие',
    uniArtists: 'Исполнители',
    uniArtistTracks: 'Треков: {n}',
    uniFilterArtist: 'Показать треки',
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
    ariaPauseTrack: 'Pause: {t}',
    ariaRemoveTrack: 'Delete: {t}',
    uniSearching: 'Searching all sources…',
    uniLoading: 'Loading more…',
    uniFound: 'Found: {n}',
    uniUnavailable: 'unavailable: {n}',
    uniNoExact: 'No exact matches',
    uniNothing: 'Nothing found',
    uniError: 'Could not load results',
    uniRetry: 'Retry',
    uniEnd: 'No more results',
    uniExact: 'Exact matches',
    uniRelated: 'Related',
    uniSimilar: 'Similar',
    uniArtists: 'Artists',
    uniArtistTracks: 'Tracks: {n}',
    uniFilterArtist: 'Show tracks',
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

const listeningStatsApi = globalThis.NoipaListeningStats || null;
let listeningStats = listeningStatsApi ? listeningStatsApi.readStats(safeListeningStorage()) : {};
let localPlaybackTrackId = null;
let listenSession = null;
let secondChanceSession = null;
let secondChanceOpener = null;

function safeListeningStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; }
}

function persistListeningStats() {
  if (!listeningStatsApi) return false;
  return listeningStatsApi.writeStats(safeListeningStorage(), listeningStats);
}

function removeListeningStatsForTrack(trackId) {
  if (!listeningStatsApi) return;
  listeningStats = listeningStatsApi.removeTrackStats(listeningStats, trackId);
  persistListeningStats();
}

let objectURL = null;
let loadedTrackId = null;
let lastPositionUpdate = 0;
let toastTimer = null;
let userSeeking = false;
let renameTrackId = '';
let renameLongPressTimer = null;
let renameSuppressClick = false;

/* ================= DOM ================= */

const audio = document.getElementById('audio');
const list = document.getElementById('list');
const empty = document.getElementById('empty');
const noResults = document.getElementById('noResults');
const searchWrap = document.getElementById('searchWrap');
const searchInput = document.getElementById('search');
const stats = document.getElementById('stats');
const sectionTitle = document.getElementById('sectionTitle');
const fileInput = document.getElementById('fileInput');

const miniPlayer = document.getElementById('player');
const miniArt = document.getElementById('miniArt');
const miniWaveform = document.getElementById('miniWaveform');
const playerTitle = document.getElementById('pTitle');
const playerArtist = document.getElementById('pArtist');
const playBtn = document.getElementById('playBtn');
const nextBtn = document.getElementById('nextBtn');

const nowPlaying = document.getElementById('nowPlaying');
const npBg = document.getElementById('npBg');
const npArt = document.getElementById('npArt');
const npTitle = document.getElementById('npTitle');
const npArtist = document.getElementById('npArtist');
const npSeek = document.getElementById('npSeek');
const npWaveform = document.getElementById('npWaveform');
const npCur = document.getElementById('npCur');
const npRemain = document.getElementById('npRemain');
const npPlay = document.getElementById('npPlay');
const npPrev = document.getElementById('npPrev');
const npNext = document.getElementById('npNext');
const npShuffle = document.getElementById('npShuffle');
const npRepeat = document.getElementById('npRepeat');
const npClose = document.getElementById('npClose');
const npDelete = document.getElementById('npDelete');
const npDeleteIconDownload = npDelete.querySelector('.np-icon-download');
const npDeleteIconTrash = npDelete.querySelector('.np-icon-trash');
const npLyrics = document.getElementById('npLyrics');

const lyricsSheet = document.getElementById('lyricsSheet');
const lyricsClose = document.getElementById('lyricsClose');
const lyricsBody = document.getElementById('lyricsBody');
const lyricsSource = document.getElementById('lyricsSource');
const npArtWrap = document.getElementById('npArtWrap');
const npInlineLyrics = document.getElementById('npInlineLyrics');
const npInlineBody = document.getElementById('npInlineBody');
const npInlineSource = document.getElementById('npInlineSource');
const npInlineSourcePicker = document.getElementById('npInlineSourcePicker');
const npInlineSourcePickerList = document.getElementById('npInlineSourcePickerList');
const lyricsTrackTitle = document.getElementById('lyricsTrackTitle');
const lyricsTrackArtist = document.getElementById('lyricsTrackArtist');

const toastElement = document.getElementById('toast');
const progress = document.getElementById('progress');
const progressText = document.getElementById('progressText');
const addBtn = document.getElementById('addBtn');
const addBtn2 = document.getElementById('addBtn2');

const uniSheet = document.getElementById('uniSheet');
const uniInput = document.getElementById('uniInput');
const uniGo = document.getElementById('uniGo');
const uniState = document.getElementById('uniState');
const uniList = document.getElementById('uniList');
const uniSentinel = document.getElementById('uniSentinel');
const uniLoader = document.getElementById('uniLoader');
const uniEnd = document.getElementById('uniEnd');
const uniRetry = document.getElementById('uniRetry');
const uniHistory = document.getElementById('uniHistory');
const UNI_HISTORY_KEY = 'noipa.uniSearchHistory';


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

function formatDurationStats(seconds) {
  const totalMinutes = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (IS_RU) {
    if (hours > 0) return minutes > 0
      ? `${hours} ${plural(hours, 'час', 'часа', 'часов')} ${minutes} мин`
      : `${hours} ${plural(hours, 'час', 'часа', 'часов')}`;
    return `${minutes} мин`;
  }
  if (hours > 0) return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`;
  return `${minutes} min`;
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

async function importFiles(fileList, options = {}) {
  const all = Array.from(fileList || []);
  const files = all.filter(isAudioFile);
  const skipped = all.length - files.length;
  const relativePaths = Array.from(options.relativePaths || []);
  const source = options.source || '';
  const dedupe = Boolean(options.dedupe);
  const silent = Boolean(options.silent);

  if (!files.length) {
    if (!silent) showToast(t('noAudio'));
    return { added: 0, skippedExisting: 0, quotaReached: false };
  }

  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => {});
  }

  const existingKeys = new Set();
  if (dedupe) {
    try {
      const existing = await db.getAll(STORE_TRACKS);
      existing.forEach((track) => {
        if (track && track.sourceKey) existingKeys.add(track.sourceKey);
      });
    } catch (error) {
      console.warn('Не удалось прочитать список песен для проверки дублей', error);
    }
  }

  let added = 0;
  let skippedExisting = 0;
  let quotaReached = false;

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const relativePath = relativePaths[index] || file.webkitRelativePath || file.name;
    const sourceKey = source ? `${source}:${relativePath}:${file.size}:${file.lastModified}` : '';
    if (dedupe && sourceKey && existingKeys.has(sourceKey)) {
      skippedExisting += 1;
      continue;
    }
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
      if (sourceKey) {
        record.source = options.source || 'folder';
        record.sourceKey = sourceKey;
        record.sourcePath = relativePath;
      }
      await db.put(STORE_TRACKS, record);
      await db.put(STORE_BLOBS, file, id);
      if (sourceKey) existingKeys.add(sourceKey);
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
  if (added > 0) await loadLibrary();

  if (quotaReached) {
    showToast(t('quota'), 3600);
  } else if (added > 0) {
    if (silent) {
      showToast(`Добавлено из папки: ${added}`);
    } else {
      showToast(added === 1 ? t('addedOne') : t('addedMany', { n: added, p: plural(added, 'песня', 'песни', 'песен') }));
    }
  } else if (!silent && skippedExisting === 0) {
    showToast(t('noAudio'), 3000);
  }

  if (skipped > 0) {
    setTimeout(() => showToast(t('skipped', { n: skipped })), 2000);
  }

  return { added, skippedExisting, quotaReached };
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
  const totalDuration = state.tracks.reduce((sum, track) => {
    const duration = Number(track.duration);
    return sum + (Number.isFinite(duration) && duration > 0 ? duration : 0);
  }, 0);
  const label = IS_RU ? `${count} ${plural(count, 'песня', 'песни', 'песен')}` : `${count} ${count === 1 ? 'song' : 'songs'}`;
  stats.textContent = `${label} · ${formatSize(totalSize)} · ${formatDurationStats(totalDuration)}`;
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

  item.append(main);
  return item;
}

let libraryView = 'overview';

const QUICK_PLAY_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M8 5.6a1.2 1.2 0 0 1 1.8-1l9.1 6.4a1.2 1.2 0 0 1 0 2l-9.1 6.4a1.2 1.2 0 0 1-1.8-1z"/></svg>';
const QUICK_PAUSE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2"/></svg>';

function setQuickPlayButtonState(button, playing, title) {
  if (!button) return;
  button.innerHTML = playing ? QUICK_PAUSE_ICON : QUICK_PLAY_ICON;
  button.classList.toggle('playing', playing);
  button.setAttribute('aria-label', t(playing ? 'ariaPauseTrack' : 'ariaPlayTrack', { t: title }));
}

function updateQuickPlayButtons(playing) {
  document.querySelectorAll('#quickSongs .quick-track').forEach((card) => {
    const button = card.querySelector('.quick-track-play');
    const isCurrent = card.dataset.id === state.currentId;
    setQuickPlayButtonState(button, playing && isCurrent, card.dataset.title || '');
  });
}

function createQuickTrackCard(track) {
  const card = document.createElement('article');
  card.className = 'quick-track';
  card.dataset.id = track.id;
  const titleText = track.title || stripExtension(track.name) || 'Без названия';
  card.dataset.title = titleText;

  const art = document.createElement('div');
  art.className = 'quick-track-art';
  applyArt(art, track);

  const play = document.createElement('button');
  play.className = 'quick-track-play';
  play.type = 'button';
  setQuickPlayButtonState(play, state.currentId === track.id && !audio.paused, titleText);

  const title = document.createElement('div');
  title.className = 'quick-track-title';
  title.textContent = titleText;

  const artist = document.createElement('div');
  artist.className = 'quick-track-artist';
  artist.textContent = track.artist || 'Аудио';

  const text = document.createElement('div');
  text.className = 'quick-track-text';
  text.append(title, artist);

  card.append(art, text, play);
  return card;
}

function renderQuickSongs() {
  const quickSongs = document.getElementById('quickSongs');
  if (!quickSongs) return;
  quickSongs.textContent = '';
  const tracks = filteredTracks().slice(0, 6);
  tracks.forEach((track) => quickSongs.appendChild(createQuickTrackCard(track)));
  quickSongs.dataset.count = String(tracks.length);
  quickSongs.hidden = tracks.length === 0;
  updateQuickPlayButtons(!audio.paused);
}

let nativeBackEntries = [];

function pushNativeBack(id, action) {
  nativeBackEntries = nativeBackEntries.filter((entry) => entry.id !== id);
  nativeBackEntries.push({ id, action });
  try {
    history.pushState({ noipaBack: id }, '', location.href);
  } catch (_) { /* file:// and restricted contexts */ }
}

function removeNativeBack(id) {
  nativeBackEntries = nativeBackEntries.filter((entry) => entry.id !== id);
}

function popNativeBack() {
  const entry = nativeBackEntries[nativeBackEntries.length - 1];
  if (!entry) return false;
  nativeBackEntries.pop();
  entry.action();
  return true;
}

function syncBottomNavSelection(tabName) {
  const nav = document.getElementById('bottomNav');
  const selection = nav?.querySelector('.bottom-nav-selection');
  const activeItem = nav?.querySelector(`[data-tab-target="${tabName}"]`);
  if (!selection || !activeItem || !nav) return;

  const itemRect = activeItem.getBoundingClientRect();
  const navRect = nav.getBoundingClientRect();
  selection.style.transform = `translate3d(${itemRect.left - navRect.left - 6}px, 0, 0)`;
}

function setActiveTab(tabName) {
  const homeTabBefore = document.getElementById('homeTab');
  const wasHomeActive = Boolean(homeTabBefore && !homeTabBefore.hidden && tabName === 'home');
  document.querySelectorAll('[data-tab]').forEach((tab) => {
    tab.hidden = tab.dataset.tab !== tabName;
  });
  document.querySelectorAll('[data-tab-target]').forEach((button) => {
    button.classList.toggle('active', button.dataset.tabTarget === tabName);
  });
  requestAnimationFrame(() => syncBottomNavSelection(tabName));

  const topTitle = document.querySelector('.topbar .titles h1');
  const titles = { home: 'Главная', search: 'Поиск', library: 'Медиатека', settings: 'Настройки' };
  if (topTitle) topTitle.textContent = titles[tabName] || 'Медиатека';
  if (stats) stats.hidden = tabName !== 'library';

  if (tabName === 'library') {
    const topActions = document.querySelector('.topbar-actions');
    if (topActions) topActions.hidden = false;
  } else {
    const topActions = document.querySelector('.topbar-actions');
    if (topActions) topActions.hidden = true;
  }

  if (tabName === 'search') openUni();
  else if (!uniSheet.hidden) closeUni();

  if (tabName === 'home' && !wasHomeActive) enterHomeRecommendations();
  else if (tabName !== 'home') leaveHomeRecommendations();
}

function renderLibrary() {
  const tracks = filteredTracks();
  const total = state.tracks.length;

  // Переключаем вид до отрисовки списков: если рендер трека упадёт,
  // кнопка «Назад» всё равно должна вернуть в медиатеку.
  const overview = document.getElementById('libraryOverview');
  const songsPage = document.getElementById('songsPage');
  if (overview) overview.hidden = libraryView !== 'overview';
  if (songsPage) songsPage.hidden = libraryView !== 'songs';

  empty.hidden = total > 0;
  if (searchWrap) searchWrap.hidden = total === 0;
  if (sectionTitle) sectionTitle.hidden = total === 0;
  noResults.hidden = !(total > 0 && tracks.length === 0);
  list.hidden = tracks.length === 0;

  list.textContent = '';
  const fragment = document.createDocumentFragment();
  tracks.forEach((track) => fragment.appendChild(createTrackRow(track)));
  list.appendChild(fragment);

  updateStats();
  renderQuickSongs();
  renderHomeLocalSections();

  list.hidden = libraryView !== 'songs' || tracks.length === 0;
  empty.hidden = libraryView !== 'songs' || total > 0;
  noResults.hidden = libraryView !== 'songs' || !(total > 0 && tracks.length === 0);

  syncHomeRecommendationsWithLibrary();
}

async function loadLibrary() {
  try {
    state.tracks = await db.getAll(STORE_TRACKS);
  } catch (error) {
    console.error('Не удалось прочитать медиатеку', error);
    state.tracks = [];
    showToast(t('mediaError'));
  }

  state.tracks.sort((a, b) => {
    const aTime = Number.isFinite(a.addedAt) ? a.addedAt : 0;
    const bTime = Number.isFinite(b.addedAt) ? b.addedAt : 0;
    return bTime - aTime;
  });

  if (listeningStatsApi) {
    const previousStats = JSON.stringify(listeningStats);
    listeningStats = listeningStatsApi.pruneStats(listeningStats, state.tracks.map((track) => track.id));
    if (JSON.stringify(listeningStats) !== previousStats) persistListeningStats();
  }

  if (state.currentId && !getTrack(state.currentId)) {
    resetPlayback();
  }

  renderLibrary();
}

function resetListenSession() {
  listenSession = null;
}

function setLocalPlaybackIdentity(trackId) {
  const nextId = trackId && getTrack(trackId) ? trackId : null;
  if (nextId === localPlaybackTrackId) return;
  flushListenSession();
  resetListenSession();
  localPlaybackTrackId = nextId;
}

function startListenSession() {
  if (!listeningStatsApi || !localPlaybackTrackId) return;
  const now = Date.now();
  if (!listenSession || listenSession.trackId !== localPlaybackTrackId) {
    listenSession = {
      trackId: localPlaybackTrackId,
      lastPosition: Number(audio.currentTime) || 0,
      lastWallAt: now,
      playedMs: 0,
      pendingMs: 0,
      counted: false,
      lastFlushAt: now,
    };
  } else {
    listenSession.lastPosition = Number(audio.currentTime) || 0;
    listenSession.lastWallAt = now;
  }
}

function flushListenSession({ countCompletion = false } = {}) {
  const session = listenSession;
  if (!listeningStatsApi || !session || !session.trackId) return false;
  const countedPlay = countCompletion && !session.counted;
  if (session.pendingMs > 0 || countedPlay) {
    listeningStats = listeningStatsApi.applyListening(listeningStats, session.trackId, {
      listenedMs: session.pendingMs,
      countPlay: countedPlay ? 1 : 0,
      at: Date.now(),
    });
    if (countedPlay) session.counted = true;
    session.pendingMs = 0;
    session.lastFlushAt = Date.now();
    persistListeningStats();
    renderHomeLocalSections();
    return true;
  }
  return false;
}

function recordListenProgress() {
  const session = listenSession;
  if (!session || audio.paused || session.trackId !== localPlaybackTrackId) return;
  const now = Date.now();
  const currentPosition = Number(audio.currentTime);
  const elapsedMs = Math.max(0, now - session.lastWallAt);
  const deltaSeconds = currentPosition - session.lastPosition;
  session.lastPosition = Number.isFinite(currentPosition) ? currentPosition : session.lastPosition;
  session.lastWallAt = now;

  const maxDeltaSeconds = Math.min(12, Math.max(1.25, (elapsedMs / 1000) * 1.75 + 0.5));
  if (Number.isFinite(deltaSeconds) && deltaSeconds > 0 && deltaSeconds <= maxDeltaSeconds) {
    const listenedMs = Math.round(deltaSeconds * 1000);
    session.playedMs += listenedMs;
    session.pendingMs += listenedMs;
  }

  const track = getTrack(session.trackId);
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Number(track?.duration) || 0;
  const threshold = listeningStatsApi.getListenThresholdMs(duration);
  if (!session.counted && session.playedMs >= threshold) {
    listeningStats = listeningStatsApi.applyListening(listeningStats, session.trackId, {
      listenedMs: session.pendingMs,
      countPlay: 1,
      at: now,
    });
    session.counted = true;
    session.pendingMs = 0;
    session.lastFlushAt = now;
    persistListeningStats();
    renderHomeLocalSections();
    return;
  }

  if (session.pendingMs >= listeningStatsApi.FLUSH_INTERVAL_MS || (session.pendingMs > 0 && now - session.lastFlushAt >= listeningStatsApi.FLUSH_INTERVAL_MS)) {
    flushListenSession();
  }
}

function rebaseListenProgress() {
  if (!listenSession) return;
  listenSession.lastPosition = Number(audio.currentTime) || 0;
  listenSession.lastWallAt = Date.now();
}

/* ================= Плеер ================= */

/* ---------- Визуализация прогресса ---------- */

const playerMotion = globalThis.NoipaPlayerMotion;
const PV_FULL_BARS = playerMotion.FULL_BARS;
const PV_MINI_BARS = playerMotion.MINI_BARS;
const PV_RESTING_SCALE = 0.16;
const PV_ACTIVE_BASE = playerMotion.ACTIVE_BASE;
const PV_ACTIVE_RANGE = playerMotion.ACTIVE_RANGE;
const PV_SETTLE_MS = 140;
const PV_ATTACK = playerMotion.ATTACK;
const PV_RELEASE = playerMotion.RELEASE;
const PV_ANALYSER_SMOOTHING = 0.76;
const PV_MAX_DRIFT_SECONDS = 0.25;

function createProgressBarBank(host, count, seed) {
  if (!host) return null;
  const fragment = document.createDocumentFragment();
  const bars = [];
  for (let index = 0; index < count; index += 1) {
    const bar = document.createElement('span');
    bar.className = 'pv-bar';
    bar.style.transform = `scaleY(${PV_RESTING_SCALE})`;
    fragment.appendChild(bar);
    bars.push(bar);
  }
  host.replaceChildren(fragment);
  return { host, bars, levels: new Float32Array(count), lastPlayedCount: -1, seed };
}

function isAnalyzableSource(source) {
  if (!source) return false;
  try {
    const url = new URL(source, window.location.href);
    if (url.protocol === 'blob:' || url.protocol === 'data:') return true;
    if (url.protocol === 'file:' && window.location.protocol === 'file:') return true;
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === window.location.origin;
  } catch (_) {
    return false;
  }
}

function initProgressVisualizer() {
  const reducedMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let reducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  const fullBank = createProgressBarBank(npWaveform, PV_FULL_BARS, 0.17);
  const miniBank = createProgressBarBank(miniWaveform, PV_MINI_BARS, 0.63);
  const banks = [fullBank, miniBank].filter(Boolean);
  const fullLevels = fullBank ? fullBank.levels : new Float32Array(PV_FULL_BARS);
  const miniLevels = miniBank ? miniBank.levels : new Float32Array(PV_MINI_BARS);
  let companion = null;
  let graph = null;
  let analysisUnavailable = false;
  let state = 'idle';
  let runToken = 0;
  let frameId = 0;
  let settleTimer = 0;
  let lastFrameAt = 0;

  function stopAnimation() {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  function clearSettleTimer() {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
  }

  function setSettling(active) {
    banks.forEach((bank) => bank.host.classList.toggle('is-settling', active));
  }

  function pauseCompanion() {
    if (!companion) return;
    try { companion.pause(); } catch (_) { /* companion может быть ещё не готов */ }
  }

  function getCompanion() {
    if (!companion) {
      companion = new Audio();
      companion.preload = 'auto';
      companion.setAttribute('aria-hidden', 'true');
      companion.addEventListener('error', () => {
        if (state === 'starting' || state === 'reactive') showStatic('static-fallback');
      });
    }
    return companion;
  }

  function resetCompanion() {
    if (!companion) return;
    pauseCompanion();
    try {
      companion.removeAttribute('src');
      companion.load();
    } catch (_) { /* сброс необязателен */ }
  }

  function getAudioSource() {
    return audio.getAttribute('src') || '';
  }

  function isAudible() {
    return !audio.paused && !audio.ended && !audio.muted && audio.volume > 0;
  }

  function getSafeRate() {
    const rate = Number(audio.playbackRate);
    return Number.isFinite(rate) && rate > 0 ? rate : 1;
  }

  function ensureGraph() {
    if (graph) return graph;
    if (analysisUnavailable) throw new Error('Audio analysis unavailable');
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) {
      analysisUnavailable = true;
      throw new Error('Web Audio unavailable');
    }
    let context = null;
    try {
      context = new AudioContextCtor();
      const sourceNode = context.createMediaElementSource(getCompanion());
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = PV_ANALYSER_SMOOTHING;
      const gainNode = context.createGain();
      gainNode.gain.value = 0;
      sourceNode.connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(context.destination);
      graph = {
        context,
        sourceNode,
        analyser,
        gainNode,
        frequencyData: new Uint8Array(analyser.frequencyBinCount),
      };
      return graph;
    } catch (error) {
      analysisUnavailable = true;
      try {
        const closing = context && context.close ? context.close() : null;
        if (closing && closing.catch) closing.catch(() => {});
      } catch (_) { /* контекст уже закрыт */ }
      throw error;
    }
  }

  function syncPlayedBars(bank, ratio) {
    if (!bank) return;
    const safeRatio = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
    const nextCount = Math.round(safeRatio * bank.bars.length);
    const previousCount = bank.lastPlayedCount;
    if (nextCount === previousCount) return;
    const from = previousCount < 0 ? 0 : Math.min(previousCount, nextCount);
    const to = previousCount < 0 ? bank.bars.length : Math.max(previousCount, nextCount);
    for (let index = from; index < to; index += 1) {
      bank.bars[index].classList.toggle('is-played', index < nextCount);
    }
    bank.lastPlayedCount = nextCount;
  }

  function setProgress(ratio) {
    const safeRatio = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
    syncPlayedBars(fullBank, safeRatio);
    syncPlayedBars(miniBank, safeRatio);
    return safeRatio;
  }

  function showStatic(nextState = 'static-fallback') {
    runToken += 1;
    stopAnimation();
    clearSettleTimer();
    setSettling(false);
    pauseCompanion();
    banks.forEach((bank) => {
      bank.levels.fill(0);
      bank.bars.forEach((bar, index) => {
        bar.style.transform = `scaleY(${playerMotion.staticWaveformScale(bank.seed, index).toFixed(3)})`;
      });
    });
    state = nextState;
  }

  function settleResting() {
    runToken += 1;
    stopAnimation();
    clearSettleTimer();
    pauseCompanion();
    banks.forEach((bank) => {
      bank.host.classList.add('is-settling');
      bank.levels.fill(0);
      bank.bars.forEach((bar) => {
        bar.style.transform = `scaleY(${PV_RESTING_SCALE})`;
      });
    });
    state = 'resting';
    if (!banks.length) return;
    settleTimer = setTimeout(() => {
      settleTimer = 0;
      if (state === 'resting') setSettling(false);
    }, PV_SETTLE_MS);
  }

  function updateBankLevels(bank, levels, frequencyData, elapsed) {
    if (!bank) return;
    const count = levels.length;
    const binCount = frequencyData.length;
    const usableBins = Math.max(2, Math.floor(binCount * 0.72));
    const minLog = Math.log(1);
    const maxLog = Math.log(usableBins);
    const attack = 1 - Math.pow(1 - PV_ATTACK, elapsed * 60);
    const release = 1 - Math.pow(1 - PV_RELEASE, elapsed * 60);
    for (let index = 0; index < count; index += 1) {
      const startRatio = index / count;
      const endRatio = (index + 1) / count;
      const fromBin = Math.min(usableBins - 1, Math.floor(Math.exp(minLog + (maxLog - minLog) * startRatio)));
      const toBin = Math.max(fromBin + 1, Math.ceil(Math.exp(minLog + (maxLog - minLog) * endRatio)));
      let sum = 0;
      let peak = 0;
      for (let bin = fromBin; bin < toBin && bin < binCount; bin += 1) {
        const value = frequencyData[bin] / 255;
        sum += value;
        if (value > peak) peak = value;
      }
      const bins = Math.max(1, Math.min(toBin, binCount) - fromBin);
      const tilt = 1 + 0.16 * (index / Math.max(1, count - 1));
      const rawLevel = Math.min(1, Math.max(0, ((sum / bins) * 0.65 + peak * 0.35) * tilt));
      const target = playerMotion.shapeWaveformTarget(rawLevel);
      const current = levels[index];
      const blend = target > current ? attack : release;
      const next = current + (target - current) * blend;
      levels[index] = next;
      bank.bars[index].style.transform = `scaleY(${playerMotion.visualizerBarScale(next).toFixed(3)})`;
    }
  }

  function syncCompanionPlaybackState() {
    if (!companion || state === 'idle') return;
    try { companion.playbackRate = getSafeRate(); } catch (_) { /* rate может не поддерживаться */ }
    if (companion.readyState >= 1) {
      try {
        const target = Number(audio.currentTime);
        if (Number.isFinite(target) && target >= 0) companion.currentTime = target;
      } catch (_) { /* перемотка ещё недоступна */ }
    }
  }

  function renderReactiveFrame(timestamp) {
    if (state !== 'reactive' || !graph) return;
    const { context, analyser, frequencyData } = graph;
    if (context.state !== 'running') {
      showStatic('static-fallback');
      return;
    }
    if (audio.paused || audio.ended) {
      settleResting();
      return;
    }
    if (audio.muted || audio.volume <= 0) {
      settleResting();
      return;
    }
    if (!companion || companion.paused) {
      showStatic('static-fallback');
      return;
    }

    const elapsed = lastFrameAt ? Math.min(0.1, Math.max(0.008, (timestamp - lastFrameAt) / 1000)) : 1 / 60;
    lastFrameAt = timestamp;
    analyser.getByteFrequencyData(frequencyData);
    updateBankLevels(fullBank, fullLevels, frequencyData, elapsed);
    updateBankLevels(miniBank, miniLevels, frequencyData, elapsed);

    if (companion.readyState >= 1) {
      const target = Number(audio.currentTime);
      if (Number.isFinite(target) && target >= 0 && Math.abs(companion.currentTime - target) > PV_MAX_DRIFT_SECONDS) {
        try { companion.currentTime = target; } catch (_) { /* повторная попытка на следующем кадре */ }
      }
      const rate = getSafeRate();
      if (Math.abs((companion.playbackRate || 1) - rate) > 0.01) {
        try { companion.playbackRate = rate; } catch (_) { /* rate не поддерживается */ }
      }
    }
  }

  function startReactiveLoop() {
    if (frameId) return;
    const frame = (timestamp) => {
      frameId = 0;
      if (state !== 'reactive') return;
      try {
        renderReactiveFrame(timestamp);
      } catch (error) {
        console.warn('Визуализация прогресса недоступна', error);
        showStatic('static-fallback');
        return;
      }
      if (state === 'reactive' && !frameId) frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
  }

  function syncCompanionSource(source) {
    const target = getCompanion();
    if (target.getAttribute('src') !== source) {
      target.src = source;
      try { target.load(); } catch (_) { /* загрузка начнётся автоматически */ }
    }
    target.playbackRate = getSafeRate();
    return target;
  }

  async function startAnalysis() {
    const token = ++runToken;
    stopAnimation();
    clearSettleTimer();
    setSettling(false);
    state = 'starting';
    try {
      if (reducedMotion) {
        showStatic('static-fallback');
        return;
      }
      const source = getAudioSource();
      if (!isAnalyzableSource(source)) {
        showStatic('static-fallback');
        return;
      }
      if (!isAudible()) {
        settleResting();
        return;
      }
      const audioGraph = ensureGraph();
      if (audioGraph.context.state !== 'running') await audioGraph.context.resume();
      if (token !== runToken) return;
      if (audioGraph.context.state !== 'running') {
        showStatic('static-fallback');
        return;
      }
      if (reducedMotion || !isAnalyzableSource(getAudioSource())) {
        showStatic('static-fallback');
        return;
      }
      if (!isAudible()) {
        settleResting();
        return;
      }

      const target = syncCompanionSource(getAudioSource());
      const syncPosition = () => {
        if (token !== runToken || target.readyState < 1) return;
        try {
          const position = Number(audio.currentTime);
          if (Number.isFinite(position) && position >= 0) target.currentTime = position;
        } catch (_) { /* метаданные ещё не применены */ }
      };
      if (target.readyState >= 1) syncPosition();
      else target.addEventListener('loadedmetadata', syncPosition, { once: true });
      try {
        await target.play();
      } finally {
        target.removeEventListener('loadedmetadata', syncPosition);
      }
      if (token !== runToken) return;
      if (reducedMotion || !isAnalyzableSource(getAudioSource())) {
        showStatic('static-fallback');
        return;
      }
      if (!isAudible()) {
        settleResting();
        return;
      }
      if (!companion || companion.paused) {
        showStatic('static-fallback');
        return;
      }
      syncPosition();
      state = 'reactive';
      startReactiveLoop();
    } catch (error) {
      if (token !== runToken) return;
      console.warn('Визуализация прогресса недоступна', error);
      showStatic('static-fallback');
    }
  }

  function handlePlay() {
    try {
      if (reducedMotion || !isAnalyzableSource(getAudioSource())) {
        showStatic('static-fallback');
        return;
      }
      if (!isAudible()) {
        settleResting();
        return;
      }
      void startAnalysis();
    } catch (error) {
      console.warn('Визуализация прогресса недоступна', error);
      showStatic('static-fallback');
    }
  }

  function handlePause() {
    if (state === 'reactive' || state === 'starting') settleResting();
  }

  function handleEnded() {
    setProgress(0);
    if (reducedMotion) {
      showStatic('static-fallback');
      return;
    }
    settleResting();
  }

  function handleEmptied() {
    if (getAudioSource()) return;
    resetCompanion();
    setProgress(0);
    showStatic('idle');
  }

  function handleVolumeChange() {
    if (audio.muted || audio.volume <= 0) {
      if (state === 'reactive' || state === 'starting') settleResting();
      return;
    }
    if (!audio.paused && !audio.ended && state === 'resting') void startAnalysis();
  }

  function handleSeeked() {
    syncCompanionPlaybackState();
  }

  function handleRateChange() {
    syncCompanionPlaybackState();
  }

  function setReducedMotion(matches) {
    const next = Boolean(matches);
    if (next === reducedMotion) return;
    reducedMotion = next;
    if (reducedMotion) {
      showStatic('static-fallback');
      return;
    }
    if (!audio.paused && !audio.ended && (state === 'static-fallback' || state === 'idle')) handlePlay();
  }

  if (reducedMotionQuery) {
    const onReducedMotionChange = (event) => setReducedMotion(event.matches);
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', onReducedMotionChange);
    } else if (typeof reducedMotionQuery.addListener === 'function') {
      reducedMotionQuery.addListener(onReducedMotionChange);
    }
  }

  audio.addEventListener('play', handlePlay);
  audio.addEventListener('pause', handlePause);
  audio.addEventListener('ended', handleEnded);
  audio.addEventListener('emptied', handleEmptied);
  audio.addEventListener('volumechange', handleVolumeChange);
  audio.addEventListener('seeked', handleSeeked);
  audio.addEventListener('ratechange', handleRateChange);

  showStatic(reducedMotion ? 'static-fallback' : 'idle');
  return { setProgress, setReducedMotion };
}

const progressVisualizer = initProgressVisualizer();

function setPlayingUI(playing) {
  [playBtn, npPlay].forEach((button) => {
    button.classList.toggle('playing', playing);
    button.setAttribute('aria-label', playing ? 'Пауза' : 'Играть');
  });
  updateQuickPlayButtons(playing);
  renderHomeLocalSections();
  updateSecondChancePlayback();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  }
}

function updateSeekUI(current, duration) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const ratio = safeDuration ? Math.min(Math.max(current / safeDuration, 0), 1) : 0;

  npSeek.value = String(Math.round(ratio * 1000));
  progressVisualizer.setProgress(ratio);
  npCur.textContent = formatTime(current);
  npRemain.textContent = `-${formatTime(Math.max(0, safeDuration - current))}`;
  updateSecondChancePlayback();
}

function setPlayerAction(downloaded, busy = false, visible = true) {
  const showDownload = !downloaded;
  npDeleteIconDownload.style.display = showDownload ? '' : 'none';
  npDeleteIconTrash.style.display = showDownload ? 'none' : '';
  npDelete.setAttribute('aria-label', downloaded ? 'Удалить' : 'Скачать');
  npDelete.title = busy ? 'Подготавливаем файл…' : (downloaded ? 'Удалить' : 'Скачать');
  npDelete.disabled = busy;
  npDelete.hidden = !visible;
  npDelete.classList.toggle('busy', busy);
  npDelete.dataset.downloaded = downloaded ? 'true' : 'false';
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
    if (!lyricsSheet.hidden || (npInlineLyrics && !npInlineLyrics.hidden)) closeLyricsSheet();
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
  if (!lyricsSheet.hidden || (npInlineLyrics && !npInlineLyrics.hidden)) void loadLyricsForCurrentTrack();
}

function openNowPlaying() {
  if (!state.currentId || nowPlaying.hidden === false) return;
  nowPlaying.hidden = false;
  nowPlaying.classList.remove('np-dragging', 'np-snap-back', 'np-closing');
  nowPlaying.style.removeProperty('transform');
  document.body.classList.add('np-open');
  updateSeekUI(audio.currentTime || 0, audio.duration);
}

function closeNowPlaying() {
  nowPlaying.classList.remove('np-dragging', 'np-snap-back', 'np-closing');
  nowPlaying.style.removeProperty('transform');
  nowPlaying.hidden = true;
  document.body.classList.remove('np-open');
}

function collapseNowPlayingAnimated(offsetY) {
  const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const distance = Math.max(viewportHeight, Number(offsetY) + viewportHeight * 0.15);
  nowPlaying.classList.remove('np-dragging', 'np-snap-back');
  nowPlaying.classList.add('np-closing');
  nowPlaying.style.transform = `translate3d(0, ${Math.round(distance)}px, 0)`;
  window.setTimeout(() => {
    closeNowPlaying();
  }, 280);
}

function snapNowPlayingBack() {
  nowPlaying.classList.remove('np-dragging', 'np-closing');
  nowPlaying.classList.add('np-snap-back');
  nowPlaying.style.transform = 'translate3d(0, 0, 0)';
  window.setTimeout(() => {
    nowPlaying.classList.remove('np-snap-back');
    nowPlaying.style.removeProperty('transform');
  }, 320);
}

/* ================= Текст песни ================= */

const lyricsCache = new Map();
let lyricsLoadToken = 0;
let lyricsAbortController = null;
let lyricsState = {
  trackId: null,
  lines: [],
  lineEls: [],
  synced: false,
  activeIndex: -1,
  manualScrollUntil: 0,
};

function getLyricsAutoLoad() {
  try { return localStorage.getItem(LYRICS_AUTO_LOAD_KEY) === 'true'; } catch (_) { return false; }
}

function setLyricsAutoLoad(enabled) {
  try { localStorage.setItem(LYRICS_AUTO_LOAD_KEY, enabled ? 'true' : 'false'); } catch (_) { /* private mode */ }
}

function formatCacheSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

function getEnabledLyricsSources() {
  const api = window.NoipaLyrics;
  const allowed = api ? api.DEFAULT_SOURCES : ['lrclib', 'netease'];
  try {
    const raw = localStorage.getItem(LYRICS_SOURCES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = allowed.filter((id) => parsed.includes(id));
        if (filtered.length) return filtered;
      }
    }
  } catch (_) { /* private mode или повреждённые данные */ }
  return allowed.slice();
}

function getTrackLyricsSource(track) {
  if (!track) return null;
  const sourceId = String(track.lyricsSource || '').trim().toLowerCase();
  const api = window.NoipaLyrics;
  return api?.DEFAULT_SOURCES?.includes(sourceId) ? sourceId : null;
}

function renderInlineLyricsSourcePicker() {
  if (!npInlineSourcePickerList) return;
  const api = window.NoipaLyrics;
  const allowed = api?.DEFAULT_SOURCES || ['lrclib', 'netease'];
  const track = state.currentId ? getTrack(state.currentId) : null;
  const selected = getTrackLyricsSource(track) || getEnabledLyricsSources()[0];
  npInlineSourcePickerList.replaceChildren();
  allowed.forEach((sourceId) => {
    const active = sourceId === selected;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `np-inline-source-option${active ? ' is-active' : ''}`;
    button.setAttribute('aria-pressed', active ? 'true' : 'false');

    const text = document.createElement('span');
    const name = document.createElement('span');
    name.className = 'np-inline-source-option-name';
    name.textContent = api ? api.sourceLabel(sourceId, false) : sourceId;
    const state = document.createElement('span');
    state.className = 'np-inline-source-option-state';
    state.textContent = active ? 'Выбран для этого трека' : 'Нажмите, чтобы выбрать';
    text.append(name, state);

    const check = document.createElement('span');
    check.className = 'np-inline-source-option-check';
    check.setAttribute('aria-hidden', 'true');
    button.append(text, check);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      selectTrackLyricsSource(sourceId);
    });
    npInlineSourcePickerList.append(button);
  });
}

async function selectTrackLyricsSource(sourceId) {
  const track = state.currentId ? getTrack(state.currentId) : null;
  const api = window.NoipaLyrics;
  if (!track || !api?.DEFAULT_SOURCES?.includes(sourceId)) return;
  track.lyricsSource = sourceId;
  track.lyrics = null;
  for (const key of [...lyricsCache.keys()]) {
    if (key.startsWith(`${track.id}|`)) lyricsCache.delete(key);
  }
  try { await db.put(STORE_TRACKS, track); } catch (_) { /* офлайн-кеш необязателен */ }
  if (npInlineSourcePicker) npInlineSourcePicker.hidden = true;
  renderInlineLyricsSourcePicker();
  if (!lyricsSheet.hidden || (npInlineLyrics && !npInlineLyrics.hidden)) {
    void loadLyricsForCurrentTrack({ force: true, sources: [sourceId] });
  }
}

function renderLyricsSourcesSetting() {
  const api = window.NoipaLyrics;
  const enabled = getEnabledLyricsSources();
  const status = document.getElementById('lyricsSourcesStatus');
  if (status) {
    const names = enabled.map((id) => (api ? api.sourceLabel(id, true) : id));
    status.textContent = names.length ? names.join(', ') : 'Источник не выбран';
  }
  document.querySelectorAll('[data-lyrics-source]').forEach((row) => {
    const active = enabled.includes(row.dataset.lyricsSource);
    row.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function setEnabledLyricsSources(sources) {
  const api = window.NoipaLyrics;
  const allowed = api ? api.DEFAULT_SOURCES : ['lrclib', 'netease'];
  const normalized = allowed.filter((id) => sources.includes(id));
  if (!normalized.length) return;
  try { localStorage.setItem(LYRICS_SOURCES_KEY, JSON.stringify(normalized)); } catch (_) { /* private mode */ }
  lyricsCache.clear();
  renderLyricsSourcesSetting();
  renderInlineLyricsSourcePicker();
  if (lyricsSource && npInlineSource && !npInlineSource.hidden) {
    syncInlineLyrics();
  }
  if (!lyricsSheet.hidden || (npInlineLyrics && !npInlineLyrics.hidden)) void loadLyricsForCurrentTrack({ force: true });
}

function toggleLyricsSource(sourceId) {
  const enabled = getEnabledLyricsSources();
  if (enabled.includes(sourceId)) {
    if (enabled.length <= 1) {
      showToast('Нужен хотя бы один источник текстов');
      return;
    }
    setEnabledLyricsSources(enabled.filter((id) => id !== sourceId));
  } else {
    setEnabledLyricsSources(enabled.concat(sourceId));
  }
}

/* ================= Обложки ================= */

function getCoverAutoLoad() {
  try { return localStorage.getItem(COVER_AUTO_LOAD_KEY) === 'true'; } catch (_) { return false; }
}

function setCoverAutoLoad(enabled) {
  try { localStorage.setItem(COVER_AUTO_LOAD_KEY, enabled ? 'true' : 'false'); } catch (_) { /* private mode */ }
}

async function autoLoadCoverForNewTrack(record) {
  if (!getCoverAutoLoad() || record?.image || !(record.title || record.name)) return;
  try {
    const url = await searchCoverArt(record);
    if (!url) return;
    record.image = url;
    await db.put(STORE_TRACKS, record).catch(() => {});
  } catch (_) { /* Автозагрузка обложки не меняет offline-состояние медиатеки. */ }
}

function getEnabledCoverSources() {
  let allowed = COVER_SOURCES_DEFAULT;
  try {
    const raw = localStorage.getItem(COVER_SOURCES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = COVER_SOURCES_DEFAULT.filter((id) => parsed.includes(id));
        if (filtered.length) allowed = filtered;
      }
    }
  } catch (_) { /* private mode */ }
  return allowed;
}

function renderCoverArtSetting() {
  const enabled = getEnabledCoverSources();
  const status = document.getElementById('coverArtStatus');
  if (status) {
    const labels = enabled.map((id) => COVER_SOURCE_LABELS[id] || id);
    status.textContent = labels.length ? labels.join(', ') : 'Источник не выбран';
  }
  document.querySelectorAll('[data-cover-source]').forEach((row) => {
    const active = enabled.includes(row.dataset.coverSource);
    row.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function toggleCoverSource(sourceId) {
  const enabled = getEnabledCoverSources();
  if (enabled.includes(sourceId)) {
    if (enabled.length <= 1) {
      showToast('Нужен хотя бы один источник обложек');
      return;
    }
    const next = enabled.filter((id) => id !== sourceId);
    try { localStorage.setItem(COVER_SOURCES_KEY, JSON.stringify(next)); } catch (_) { /* ignore */ }
    renderCoverArtSetting();
  } else {
    const next = enabled.concat(sourceId);
    try { localStorage.setItem(COVER_SOURCES_KEY, JSON.stringify(next)); } catch (_) { /* ignore */ }
    renderCoverArtSetting();
  }
}

function normalizeCoverText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBestCoverCandidate(track, candidates) {
  const trackTitle = normalizeCoverText(track.title || track.name || '');
  const trackArtist = normalizeCoverText(track.artist || '');
  if (!trackTitle && !candidates.length) return null;

  const ranked = candidates.map((candidate) => {
    const title = normalizeCoverText(candidate.title);
    const artist = normalizeCoverText(candidate.artist);
    let score = 0;
    if (title && trackTitle) {
      if (title === trackTitle) score += 10;
      else if (title.includes(trackTitle) || trackTitle.includes(title)) score += 5;
    }
    if (trackArtist && artist) {
      if (artist === trackArtist) score += 8;
      else if (artist.includes(trackArtist) || trackArtist.includes(artist)) score += 3;
    }
    if (candidate.image) score += 1;
    return { candidate, score };
  }).sort((a, b) => b.score - a.score);

  const best = ranked[0];
  if (!best) return null;
  const threshold = trackArtist ? 8 : 6;
  return best.score >= threshold ? best.candidate : null;
}

async function fetchCoverCandidatesFromWorker(source, track, query) {
  const workerBase = await resolveUniWorkerBase();
  if (!workerBase) return [];
  const params = new URLSearchParams({ source, q: query });
  if (track.title || track.name) params.set('track_name', track.title || track.name);
  if (track.artist) params.set('artist_name', track.artist);
  if (source === 'musicbrainz') {
    params.delete('q');
    params.set('title', track.title || track.name || query);
    if (track.artist) params.set('artist', track.artist);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${workerBase}/cover?${params.toString()}`, { signal: controller.signal });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.candidates) ? data.candidates : [];
  } catch (_) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCoverCandidates(track) {
  const enabled = getEnabledCoverSources();
  const title = String(track.title || track.name || '').trim();
  const artist = String(track.artist || '').trim();
  const query = `${artist} ${title}`.trim();
  if (!query) return [];

  const all = [];
  for (const source of COVER_SOURCES_DEFAULT) {
    if (!enabled.includes(source)) continue;

    let candidates = [];
    if (source === 'itunes') {
      try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=5`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        candidates = (Array.isArray(data.results) ? data.results : []).map((item) => ({
          title: item.trackName || item.collectionName || '',
          artist: item.artistName || '',
          album: item.collectionName || '',
          image: item.artworkUrl100
            ? item.artworkUrl100.replace('100x100bb', '600x600bb')
            : '',
        }));
      } catch (_) {
        continue;
      }
    } else {
      candidates = await fetchCoverCandidatesFromWorker(source, track, query);
    }

    candidates.forEach((candidate) => {
      if (candidate.image) all.push({ ...candidate, source });
    });
  }

  const unique = [];
  const seen = new Set();
  all.forEach((candidate) => {
    const key = candidate.image;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(candidate);
    }
  });
  return unique;
}

async function searchCoverArt(track) {
  const candidates = await fetchCoverCandidates(track);
  const best = getBestCoverCandidate(track, candidates);
  return best?.image || '';
}

async function openPlayerCoverPicker() {
  const track = state.currentId ? getTrack(state.currentId) : null;
  if (!track) return;

  const picker = document.getElementById('npArtPicker');
  const list = document.getElementById('npArtPickerList');
  const status = document.getElementById('npArtPickerStatus');
  if (!picker || !list || !status) return;

  if (!picker.hidden) {
    picker.hidden = true;
    return;
  }

  picker.hidden = false;
  list.textContent = '';
  status.textContent = 'Поиск…';
  const loading = document.createElement('span');
  loading.className = 'np-art-picker-empty';
  loading.textContent = 'Ищем обложки…';
  list.appendChild(loading);

  const candidates = await fetchCoverCandidates(track);
  if (picker.hidden) return;
  list.textContent = '';

  if (!candidates.length) {
    status.textContent = 'Нет результатов';
    const empty = document.createElement('span');
    empty.className = 'np-art-picker-empty';
    empty.textContent = 'Обложки не найдены';
    list.appendChild(empty);
    return;
  }

  status.textContent = `${candidates.length}`;
  candidates.slice(0, 8).forEach((candidate) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'np-art-source';

    const art = document.createElement('span');
    art.className = 'np-art-source-art';
    art.style.backgroundImage = `url("${candidate.image}")`;

    const text = document.createElement('span');
    text.className = 'np-art-source-text';
    const name = document.createElement('span');
    name.className = 'np-art-source-name';
    name.textContent = candidate.title || track.title || track.name || 'Без названия';
    const meta = document.createElement('span');
    meta.className = 'np-art-source-meta';
    meta.textContent = `${COVER_SOURCE_LABELS[candidate.source] || candidate.source} · ${candidate.artist || track.artist || ''}`.replace(/ · $/, '');
    text.append(name, meta);

    button.append(art, text);
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      track.image = candidate.image;
      try { await db.put(STORE_TRACKS, track); } catch (_) { /* ignore */ }
      applyArt(npArt, track);
      applyArt(miniArt, track);
      applyArt(npBg, track);
      renderLibrary();
      picker.hidden = true;
      showToast('Обложка выбрана');
    });
    list.appendChild(button);
  });
}

async function applyCoverArtToTrack(trackId) {
  const track = getTrack(trackId);
  if (!track) return;
  const existing = track.image || '';
  if (existing) return; // already has art
  const url = await searchCoverArt(track);
  if (!url) return;
  track.image = url;
  try {
    await db.put(STORE_TRACKS, track);
  } catch (_) { /* ignore */ }
  renderLibrary();
  if (state.currentId === track.id) renderPlayer(track);
  showToast('Обложка найдена');
}

function estimateCacheSizes(tracks) {
  let cover = 0;
  let lyrics = 0;
  let libraryRecords = 0;
  tracks.forEach((track) => {
    if (track.image) cover += new Blob([typeof track.image === 'string' ? track.image : JSON.stringify(track.image)]).size;
    if (track.lyrics) lyrics += new Blob([JSON.stringify(track.lyrics)]).size;
    libraryRecords += new Blob([JSON.stringify(track)]).size;
  });
  return { cover, lyrics, libraryRecords, total: cover + lyrics };
}

async function refreshCacheSheet() {
  const tracks = await db.getAll(STORE_TRACKS).catch(() => []);
  const sizes = estimateCacheSizes(tracks);
  const libraryBlobs = await db.getAll(STORE_BLOBS).catch(() => []);
  const libraryBytes = sizes.libraryRecords + libraryBlobs.reduce((sum, blob) => sum + (blob?.size || 0), 0);
  const coverNode = document.getElementById('coverCacheSize');
  const lyricsNode = document.getElementById('lyricsCacheSize');
  const libraryNode = document.getElementById('libraryCacheSize');
  const totalNode = document.getElementById('cacheTotalSize');
  const statusNode = document.getElementById('cacheSettingStatus');
  if (coverNode) coverNode.textContent = formatCacheSize(sizes.cover);
  if (lyricsNode) lyricsNode.textContent = formatCacheSize(sizes.lyrics);
  if (libraryNode) libraryNode.textContent = formatCacheSize(libraryBytes);
  if (totalNode) totalNode.textContent = formatCacheSize(sizes.total);
  if (statusNode) statusNode.textContent = `Кэш: ${formatCacheSize(sizes.total)}, без медиатеки`;
}

async function clearTrackCacheField(fieldName, label) {
  if (!window.confirm(`Удалить ${label}?`)) return;
  const tracks = await db.getAll(STORE_TRACKS).catch(() => []);
  for (const track of tracks) {
    if (track[fieldName]) {
      delete track[fieldName];
      await db.put(STORE_TRACKS, track).catch(() => {});
    }
  }
  if (fieldName === 'lyrics') lyricsCache.clear();
  await refreshCacheSheet();
  renderLibrary();
  showToast(label + ' удалены');
}

async function clearMediaLibrary() {
  if (!window.confirm('Удалить всю медиатеку с устройства? Аудиозаписи и записи треков будут удалены.')) return;
  try {
    resetPlayback();
    const database = await openDB();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Не удалось очистить медиатеку'));
      transaction.onabort = () => reject(transaction.error || new Error('Очистка отменена'));
      transaction.objectStore(STORE_TRACKS).clear();
      transaction.objectStore(STORE_BLOBS).clear();
    });
    state.tracks = [];
    state.currentId = null;
    if (listeningStatsApi) {
      listeningStats = {};
      persistListeningStats();
    }
    await refreshCacheSheet();
    renderLibrary();
    showToast('Медиатека удалена');
  } catch (_) {
    showToast('Не удалось удалить медиатеку');
  }
}

async function fetchLyricsAll() {
  const api = window.NoipaLyrics;
  if (!api) {
    showToast('Модуль текстов недоступен');
    return;
  }
  const tracks = state.tracks.filter((track) => !track.lyrics && (track.title || track.name));
  if (!tracks.length) {
    showToast('Все тексты уже загружены');
    return;
  }

  const sources = getEnabledLyricsSources();
  const workerBase = await resolveUniWorkerBase();
  let found = 0;
  showProgress(`Ищем тексты… 0/${tracks.length}`);
  for (let i = 0; i < tracks.length; i += 1) {
    const track = tracks[i];
    try {
      const result = await api.fetchLyrics(track, {
        workerBase,
        sources,
        timeoutMs: api.LYRICS_TIMEOUT_MS,
      });
      if (result) {
        track.lyrics = result;
        await db.put(STORE_TRACKS, track).catch(() => {});
        found += 1;
      }
    } catch (error) {
      console.warn('Не удалось загрузить текст трека', track.title || track.name, error);
    }
    showProgress(`Ищем тексты… ${i + 1}/${tracks.length}`);
  }
  hideProgress();
  renderLibrary();
  showToast(found ? `Текстов загружено: ${found}` : 'Тексты не найдены');
}

async function fetchCoverArtAll() {
  const tracks = state.tracks.filter((t) => !t.image && t.title);
  if (!tracks.length) {
    showToast('Все обложки уже загружены');
    return;
  }
  const total = tracks.length;
  let found = 0;
  showProgress(`Ищем обложки… 0/${total}`);
  for (let i = 0; i < total; i += 1) {
    const track = tracks[i];
    const url = await searchCoverArt(track);
    if (url) {
      track.image = url;
      try { await db.put(STORE_TRACKS, track); } catch (_) { /* ignore */ }
      found += 1;
    }
    showProgress(`Ищем обложки… ${i + 1}/${total}`);
  }
  hideProgress();
  renderLibrary();
  showToast(found ? `Обложек найдено: ${found}` : 'Обложки не найдены');
}

function syncInlineLyrics() {
  if (!npInlineLyrics || npInlineLyrics.hidden || !npInlineBody) return;
  npInlineSource.replaceChildren();
  npInlineSource.className = 'np-inline-source';
  npInlineSource.hidden = !lyricsSource.textContent;
  if (lyricsSource.textContent) {
    npInlineSource.textContent = lyricsSource.textContent;
  }
  npInlineBody.className = lyricsBody.className;
  npInlineBody.classList.add('np-inline-body');
  npInlineBody.replaceChildren(...[...lyricsBody.childNodes].map((node) => node.cloneNode(true)));
}

function renderLyricsStatus(title, detail = '', { loading = false } = {}) {
  lyricsBody.classList.remove('lyrics-synced', 'lyrics-plain');
  lyricsBody.textContent = '';
  const box = document.createElement('div');
  box.className = 'lyrics-status';
  if (loading) {
    const spinner = document.createElement('span');
    spinner.className = 'lyrics-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    box.appendChild(spinner);
  }
  if (title) {
    const heading = document.createElement('div');
    heading.className = 'lyrics-status-title';
    heading.textContent = title;
    box.appendChild(heading);
  }
  if (detail) {
    const text = document.createElement('div');
    text.textContent = detail;
    box.appendChild(text);
  }
  lyricsBody.appendChild(box);
  syncInlineLyrics();
}

function setLyricsTrackHeader(track) {
  if (!track) {
    lyricsTrackTitle.textContent = '—';
    lyricsTrackArtist.textContent = '';
    return;
  }
  lyricsTrackTitle.textContent = track.title || track.name || 'Без названия';
  lyricsTrackArtist.textContent = track.artist || '';
}

function scrollLyricLineToCenter(element, smooth = true) {
  if (!element) return;
  const body = npInlineLyrics?.hidden === false ? npInlineBody : lyricsBody;
  if (!body) return;
  const inlineIndex = element.dataset.index;
  const target = inlineIndex != null
    ? body.querySelector(`[data-index="${CSS.escape(inlineIndex)}"]`) || element
    : element;
  const bodyRect = body.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const targetCenter = targetRect.top - bodyRect.top + body.scrollTop + targetRect.height / 2;
  const top = targetCenter - body.clientHeight / 2;
  body.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
}

function updateInlineLyricsEdgeFade() {
  if (!npInlineBody || npInlineLyrics?.hidden !== false) return;
  const bodyRect = npInlineBody.getBoundingClientRect();
  const center = bodyRect.top + bodyRect.height / 2;
  npInlineBody.querySelectorAll('.lyric-line').forEach((line) => {
    if (line.classList.contains('active')) {
      line.style.opacity = '1';
      line.style.filter = 'none';
      return;
    }
    const rect = line.getBoundingClientRect();
    const lineCenter = rect.top + rect.height / 2;
    const distance = Math.abs(lineCenter - center);
    const radius = Math.max(bodyRect.height * 0.48, 160);
    const strength = Math.min(1, distance / radius);
    line.style.opacity = String((0.82 - strength * 0.52).toFixed(2));
    line.style.filter = `blur(${(strength * 0.9).toFixed(2)}px)`;
  });
}

function syncLyricsToTime(time, { instant = false, force = false } = {}) {
  const inlineOpen = Boolean(npInlineLyrics && !npInlineLyrics.hidden);
  const sheetOpen = Boolean(lyricsSheet && !lyricsSheet.hidden);
  if ((!sheetOpen && !inlineOpen) || !lyricsState.synced || !lyricsState.lines.length) return;
  const current = Number.isFinite(Number(time)) ? Number(time) : 0;
  const lines = lyricsState.lines;
  let low = 0;
  let high = lines.length - 1;
  let index = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= current + 0.12) {
      index = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  if (!force && index === lyricsState.activeIndex) return;

  lyricsState.activeIndex = index;
  lyricsState.lineEls.forEach((element, i) => {
    element.classList.toggle('active', i === index);
    element.classList.toggle('past', index >= 0 && i < index);
    if (npInlineBody) {
      const inlineElement = npInlineBody.querySelector(`[data-index="${CSS.escape(String(i))}"]`);
      if (inlineElement) {
        inlineElement.classList.toggle('active', i === index);
        inlineElement.classList.toggle('past', index >= 0 && i < index);
      }
    }
  });
  if (index >= 0 && Date.now() >= lyricsState.manualScrollUntil) {
    scrollLyricLineToCenter(lyricsState.lineEls[index], !instant);
  }
  requestAnimationFrame(updateInlineLyricsEdgeFade);
}

function applyLyricsResult(result, track) {
  if (!result) {
    lyricsSource.textContent = '';
    renderLyricsStatus(
      'Текст не найден',
      'В выбранных источниках нет подходящего текста для этой песни. Попробуйте включить другой источник в настройках.',
    );
    return;
  }
  lyricsSource.textContent = result.synced
    ? `${result.sourceLabel} · синхронизировано`
    : `${result.sourceLabel} · без таймингов`;

  if (result.instrumental) {
    renderLyricsStatus('Инструментальная композиция', 'Для этой записи текст не предусмотрен.');
    return;
  }
  if (!Array.isArray(result.lines) || !result.lines.length) {
    renderLyricsStatus('Текст не найден', 'Источник не вернул строки текста.');
    return;
  }

  lyricsBody.textContent = '';
  lyricsBody.classList.toggle('lyrics-synced', result.synced);
  lyricsBody.classList.toggle('lyrics-plain', !result.synced);
  const list = document.createElement('div');
  list.className = 'lyrics-lines';
  const lineEls = [];

  result.lines.forEach((line, index) => {
    const element = document.createElement(result.synced ? 'button' : 'div');
    element.className = 'lyric-line';
    element.dataset.index = String(index);
    if (result.synced) {
      element.type = 'button';
      element.dataset.time = String(line.time);
      element.setAttribute('aria-label', `${formatTime(line.time)} — перейти к строке: ${line.text}`);
    }
    element.textContent = line.text;
    list.appendChild(element);
    lineEls.push(element);
  });

  lyricsBody.appendChild(list);
  lyricsBody.scrollTop = 0;
  syncInlineLyrics();
  lyricsState = {
    trackId: track ? track.id : null,
    lines: result.lines,
    lineEls,
    synced: Boolean(result.synced),
    activeIndex: -1,
    manualScrollUntil: 0,
  };
  if (result.synced) syncLyricsToTime(audio.currentTime || 0, { instant: true, force: true });
}

async function loadLyricsForCurrentTrack({ force = false, sources: sourceOverride = null } = {}) {
  const track = state.currentId ? getTrack(state.currentId) : null;
  setLyricsTrackHeader(track);
  if (!track) {
    lyricsSource.textContent = '';
    renderLyricsStatus('Нет активной песни', 'Включите песню, чтобы увидеть текст.');
    return;
  }

  const api = window.NoipaLyrics;
  if (!api) {
    lyricsSource.textContent = '';
    renderLyricsStatus('Текст недоступен', 'Не удалось загрузить модуль поиска текстов.');
    return;
  }

  const trackSource = getTrackLyricsSource(track);
  const sources = Array.isArray(sourceOverride) && sourceOverride.length
    ? sourceOverride
    : (trackSource ? [trackSource] : getEnabledLyricsSources());
  const cacheKey = `${track.id}|${sources.join(',')}|${api.normalizeForMatch(track.title || track.name || '')}|${api.normalizeForMatch(track.artist || '')}`;
  if (!force && track.lyrics) {
    const cachedResult = track.lyrics;
    lyricsCache.set(cacheKey, cachedResult);
    applyLyricsResult(cachedResult, track);
    return;
  }
  if (!force && lyricsCache.has(cacheKey)) {
    const cached = lyricsCache.get(cacheKey);
    lyricsSource.textContent = cached
      ? `${cached.sourceLabel}${cached.synced ? ' · синхронизировано' : ' · без таймингов'}`
      : '';
    syncInlineLyrics();
    applyLyricsResult(cached, track);
    return;
  }

  if (lyricsAbortController) lyricsAbortController.abort();
  const token = ++lyricsLoadToken;
  const controller = new AbortController();
  lyricsAbortController = controller;
  lyricsState = {
    trackId: track.id,
    lines: [],
    lineEls: [],
    synced: false,
    activeIndex: -1,
    manualScrollUntil: 0,
  };
  lyricsSource.textContent = '';
  renderLyricsStatus(
    'Ищем текст…',
    sources.map((id) => api.sourceLabel(id, true)).join(' · '),
    { loading: true },
  );

  try {
    const workerBase = await resolveUniWorkerBase();
    if (token !== lyricsLoadToken) return;
    const result = await api.fetchLyrics(track, {
      workerBase,
      sources,
      signal: controller.signal,
      timeoutMs: api.LYRICS_TIMEOUT_MS,
    });
    if (token !== lyricsLoadToken) return;
    lyricsCache.set(cacheKey, result);
    if (result) {
      track.lyrics = result;
      try { await db.put(STORE_TRACKS, track); } catch (_) { /* офлайн-кеш необязателен при сбое хранения */ }
    }
    if (state.currentId === track.id && !audio.paused) syncLyricsToTime(audio.currentTime || 0, { force: true });
    applyLyricsResult(result, track);
  } catch (error) {
    if (token !== lyricsLoadToken || error?.name === 'AbortError') return;
    console.warn('Не удалось загрузить текст песни', error);
    lyricsSource.textContent = '';
    renderLyricsStatus(
      'Не удалось загрузить текст',
      'Проверьте подключение к интернету или выберите другой источник в настройках.',
    );
  } finally {
    if (lyricsAbortController === controller) lyricsAbortController = null;
  }
}

function openLyricsSheet() {
  if (!state.currentId) return;
  if (npInlineLyrics?.hidden === false) {
    closeLyricsSheet();
    return;
  }

  lyricsSheet.hidden = true;
  npInlineLyrics.hidden = false;
  npArtWrap.classList.add('is-lyrics');
  npInlineBody.replaceChildren(...[...lyricsBody.childNodes].map((node) => node.cloneNode(true)));
  npInlineBody.className = lyricsBody.className;
  npInlineBody.classList.add('np-inline-body');
  npInlineSource.textContent = lyricsSource.textContent;
  syncLyricsToTime(audio.currentTime || 0, { instant: true, force: true });
  requestAnimationFrame(updateInlineLyricsEdgeFade);

  npLyrics.classList.add('on');
  npLyrics.setAttribute('aria-expanded', 'true');
  lyricsState.manualScrollUntil = 0;
  void loadLyricsForCurrentTrack();
}

function closeLyricsSheet() {
  if (npInlineLyrics?.hidden !== false) return;

  npInlineLyrics.hidden = true;
  npArtWrap.classList.remove('is-lyrics');
  lyricsSheet.hidden = true;
  npLyrics.classList.remove('on');
  npLyrics.setAttribute('aria-expanded', 'false');
  lyricsLoadToken += 1;
  if (lyricsAbortController) {
    lyricsAbortController.abort();
    lyricsAbortController = null;
  }
  lyricsState.activeIndex = -1;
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
    setLocalPlaybackIdentity(null);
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
    setLocalPlaybackIdentity(id);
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
  if (switching) {
    setLocalPlaybackIdentity(null);
    audio.pause();
  }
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
  flushListenSession();
  resetListenSession();
  localPlaybackTrackId = null;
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

  const downloaded = await trackHasDownloadedBlob(id);
  if (downloaded) {
    await removeTrack(id);
    return;
  }

  playerActionBusy = true;
  setPlayerAction(false, true, true);

  try {
    await downloadCurrentTrack();
  } catch (error) {
    if (error && error.name === 'AbortError') return;
    console.error('Не удалось обработать файл', error);
    showToast('Не удалось скачать трек');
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
  // YouTube теперь интегрирован в универсальный поиск — используем уни-state
  if (!uniState) return;
  uniState.hidden = false;
  uniState.className = `zaycev-state ${kind}`;
  uniState.textContent = message;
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

function showYoutubeFailure(error) {
  if (error?.name === 'AbortError') return;
  console.warn(t('youtubeAudioErrorLog'), error);
  const message = error?.message || (IS_RU ? 'Не удалось обработать трек' : 'Could not process the track');
  showToast(message, 4000);
  try {
    if (!uniSheet || uniSheet.hidden) setYoutubeState(message, 'error');
  } catch { /* UI may not be ready yet */ }
}

async function youtubeSearch() {
  // YouTube теперь интегрирован в универсальный поиск
  const query = uniInput ? uniInput.value.trim() : '';
  if (!query) {
    setYoutubeState(IS_RU ? 'Введите название песни или исполнителя' : 'Enter a song title or artist', 'error');
    return;
  }
  await startUniSearch(query);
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
  if (switching) {
    setLocalPlaybackIdentity(null);
    audio.pause();
  }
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
      else {
        await db.remove(STORE_TRACKS, outputId);
        removeListeningStatsForTrack(outputId);
      }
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


async function removeTrack(id, { skipConfirm = false } = {}) {
  const track = getTrack(id);
  if (!track) return false;
  if (!skipConfirm && !window.confirm(t('removeConfirm', { t: track.title || track.name }))) return false;

  const wasCurrent = state.currentId === id;

  try {
    const database = await openDB();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Не удалось удалить запись'));
      transaction.onabort = () => reject(transaction.error || new Error('Удаление отменено'));
      transaction.objectStore(STORE_TRACKS).delete(id);
      transaction.objectStore(STORE_BLOBS).delete(id);
    });
  } catch (error) {
    console.error('Не удалось удалить песню', error);
    showToast(t('removeError'));
    return false;
  }

  if (wasCurrent) resetPlayback();
  removeListeningStatsForTrack(id);

  state.queue = state.queue.filter((queued) => queued !== id);
  await loadLibrary();
  showToast(t('removed'));
  return true;
}

async function openYoutube() {
  // YouTube теперь открывается через универсальный поиск
  openUni();
  if (uniInput) uniInput.value = '';
}

function closeYoutube() {
  closeUni();
  if (youtubeReturnFocus && typeof youtubeReturnFocus.focus === 'function') youtubeReturnFocus.focus();
  youtubeReturnFocus = null;
}

async function openZaycev() {
  // Zaycev теперь открывается через универсальный поиск
  openUni();
}

function closeZaycev() {
  closeUni();
}

function setZaycevState(message, kind = 'loading') {
  // Zaycev теперь интегрирован в универсальный поиск — используем уни-state
  if (!uniState) return;
  uniState.hidden = false;
  uniState.className = `zaycev-state ${kind}`;
  uniState.textContent = message;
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
  // Zaycev теперь интегрирован в универсальный поиск
  const query = uniInput ? uniInput.value.trim() : '';
  if (!query) {
    setZaycevState('Введите название песни или исполнителя', 'error');
    return;
  }
  await startUniSearch(query);
}

async function fetchZaycevStreamUrl(trackId, signal = null) {
  const metaUrl = `https://zaycev.net/api/external/track/filezmeta`;
  const metaRes = await fetchWithTimeout(metaUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackIds: [trackId], subscription: false }),
    signal,
  }, UNI_TIMEOUT_JSON_MS);
  if (!metaRes.ok) throw new Error('meta failed');
  const meta = await metaRes.json();
  const hash = meta.tracks?.[0]?.streaming;
  if (!hash) throw new Error('no stream');

  const playUrl = `https://zaycev.net/api/external/track/play/${hash}`;
  const playRes = await fetchWithTimeout(playUrl, { signal }, UNI_TIMEOUT_JSON_MS);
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
async function fetchZaycevDownloadUrl(trackId, signal = null) {
  const metaUrl = `https://zaycev.net/api/external/track/filezmeta`;
  const metaRes = await fetchWithTimeout(metaUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackIds: [trackId], subscription: true }),
    signal,
  }, UNI_TIMEOUT_JSON_MS);
  if (!metaRes.ok) throw new Error('meta failed');
  const meta = await metaRes.json();
  const track = meta.tracks?.[0];
  const hash = track?.download || track?.streaming;
  if (!hash) throw new Error('no download');

  if (!track?.download) return fetchZaycevStreamUrl(trackId, signal);

  const dlUrl = `https://zaycev.net/api/external/track/download/${hash}`;
  const dlRes = await fetchWithTimeout(dlUrl, { signal }, UNI_TIMEOUT_JSON_MS);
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
    setLocalPlaybackIdentity(null);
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
  const stateEl = uniState;
  const setState = setUniState;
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
    const sheet = uniSheet;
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
      setUniState(IS_RU ? 'Файл сохранён' : 'File saved', 'success');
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

/* ================= Универсальный поиск и скачивание =================
   Поиск по открытым источникам: Internet Archive, Zaycev, Openverse,
   Hitmo, HitmoX (ru.hitmox.net — самостоятельный источник). Результаты дедуплицируются по
   исполнителю+названию; скачивается наилучшее качество из доступных источников. */

const UNI_STATE = {
  activeDownloads: new Map(),
  abortControllers: new Map(),
};

// Тот же Cloudflare Worker, что проксирует YouTube-аудио для Video→MP3.
const UNI_WORKER_BASE = String(YOUTUBE_API_BASES[0] || '').replace(/\/+$/, '');
// На части сетей workers.dev на 443 недоступен, но альтернативные HTTPS-порты
// Cloudflare (8443/2053/2083/2087/2096) отвечают тем же Worker'ом.
const UNI_WORKER_PORTS = [null, 8443, 2053, 2083, 2087, 2096];
const UNI_WORKER_PROBE_TIMEOUT_MS = 3500;
const UNI_WORKER_BASE_TTL_MS = 5 * 60 * 1000;
let UNI_WORKER_RESOLVER = null;

function uniWorkerResolver() {
  if (UNI_WORKER_RESOLVER) return UNI_WORKER_RESOLVER;
  const transport = globalThis.NoipaWorkerTransport;
  UNI_WORKER_RESOLVER = transport && typeof transport.createResolver === 'function'
    ? transport.createResolver({
      origin: UNI_WORKER_BASE,
      ports: UNI_WORKER_PORTS,
      timeoutMs: UNI_WORKER_PROBE_TIMEOUT_MS,
      ttlMs: UNI_WORKER_BASE_TTL_MS,
    })
    : {
      resolve: async () => UNI_WORKER_BASE,
      invalidate() {},
      bases: () => [UNI_WORKER_BASE],
    };
  return UNI_WORKER_RESOLVER;
}

async function resolveUniWorkerBase(force = false) {
  try {
    return await uniWorkerResolver().resolve(force);
  } catch {
    return UNI_WORKER_BASE;
  }
}

// Таймауты на источник: медленный сайт не должен задерживать всю пачку.
const UNI_TIMEOUT_JSON_MS = 8000;

const UNI_SOURCES = [
  { name: 'Hitmo', fetchPage: searchHitmo, qualityKbps: 128 },
  { name: 'HitmoX', fetchPage: searchHitmoX, qualityKbps: 128 },
  { name: 'Zaycev', fetchPage: searchZaycevUnified, qualityKbps: 320 },
  { name: 'Internet Archive', fetchPage: searchInternetArchive, qualityKbps: 192 },
  { name: 'Openverse', fetchPage: searchOpenverse, qualityKbps: 128 },
];

function setUniState(message, kind = 'loading') {
  if (!uniState) return;
  uniState.hidden = false;
  uniState.className = `zaycev-state ${kind}`;
  uniState.textContent = message;
}

function getUniHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(UNI_HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string').slice(0, 12) : [];
  } catch (_) {
    return [];
  }
}

function saveUniHistory(query) {
  const text = String(query || '').trim();
  if (!text) return;
  const next = [text, ...getUniHistory().filter((item) => item !== text)].slice(0, 12);
  try { localStorage.setItem(UNI_HISTORY_KEY, JSON.stringify(next)); } catch (_) {}
  renderUniHistory();
}

function renderUniHistory() {
  if (!uniHistory) return;
  const history = getUniHistory();
  uniHistory.textContent = '';
  uniHistory.hidden = history.length === 0;
  history.forEach((query) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'uni-history-chip';
    button.textContent = query;
    button.title = query;
    let holdTimer = null;
    let held = false;
    let startX = 0;
    let startY = 0;

    const cancelHold = () => {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
      button.classList.remove('is-held');
    };

    button.addEventListener('pointerdown', (event) => {
      held = false;
      startX = event.clientX;
      startY = event.clientY;
      button.classList.add('is-held');
      holdTimer = setTimeout(() => {
        held = true;
        holdTimer = null;
        const next = getUniHistory().filter((item) => item !== query);
        try { localStorage.setItem(UNI_HISTORY_KEY, JSON.stringify(next)); } catch (_) {}
        renderUniHistory();
      }, 600);
    });
    button.addEventListener('pointermove', (event) => {
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 12) cancelHold();
    });
    button.addEventListener('pointerup', cancelHold);
    button.addEventListener('pointercancel', cancelHold);
    button.addEventListener('pointerleave', cancelHold);
    button.addEventListener('click', (event) => {
      if (held) {
        held = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      uniInput.value = query;
      void startUniSearch(query);
    });
    uniHistory.appendChild(button);
  });
}

function openUni() {
  if (!uniSheet) return;
  uniSheet.hidden = false;
  pushNativeBack('uni-search', closeUni);
  document.body.classList.add('zaycev-open');
  document.body.classList.add('search-open');
  uniInput?.blur();
  renderUniHistory();
}

function closeUni() {
  if (!uniSheet) return;
  removeNativeBack('uni-search');
  uniSheet.hidden = true;
  document.body.classList.remove('zaycev-open');
  document.body.classList.remove('search-open');
  uniInput?.blur();
}

function normalizeUniKey(artist, title) {
  const ranking = globalThis.NoipaSearchRanking;
  if (ranking) return ranking.uniKey(artist, title);
  // Резервный путь, если search-ranking.js ещё не загрузился.
  const s = (a) => String(a || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${s(artist)}:::${s(title)}`;
}

async function fetchWithTimeout(url, opts = {}, ms = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  const external = opts.signal || null;
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  try {
    return await fetch(url, { ...opts, signal: controller.signal, credentials: 'omit' });
  } finally {
    clearTimeout(timeout);
    if (external) external.removeEventListener('abort', onAbort);
  }
}

/* ---------- Internet Archive ---------- */

const UNI_ARCHIVE_CACHE = new Map();
const UNI_ARCHIVE_CACHE_TTL_MS = 30 * 60 * 1000;
const UNI_ARCHIVE_CONCURRENCY = 6;
const UNI_ARCHIVE_AUDIO_EXT_RE = /\.(mp3|ogg|oga|opus|flac|m4a)$/i;

function parseArchiveBitrate(value) {
  const match = String(value ?? '').match(/\d+/);
  const bitrate = match ? Number(match[0]) : 0;
  return Number.isFinite(bitrate) && bitrate > 0 ? Math.round(bitrate) : 0;
}

function isEligibleArchiveAudioFile(file) {
  if (!file || typeof file !== 'object') return false;
  const name = String(file.name || '').trim();
  if (!name || name.startsWith('__') || /(^|\/)private(\/|$)/i.test(name)) return false;
  if (file.private === true || String(file.private || '').toLowerCase() === 'true') return false;
  if (!UNI_ARCHIVE_AUDIO_EXT_RE.test(name)) return false;
  const format = String(file.format || '').toLowerCase();
  return !/^(video|text|image|metadata)/.test(format);
}

function chooseArchiveAudioFile(files) {
  let best = null;
  let bestMp3 = false;
  let bestBitrate = 0;
  let bestSize = 0;
  for (const file of Array.isArray(files) ? files : []) {
    if (!isEligibleArchiveAudioFile(file)) continue;
    const name = String(file.name).trim();
    const ext = (name.match(UNI_ARCHIVE_AUDIO_EXT_RE) || [''])[0].toLowerCase();
    const isMp3 = ext === '.mp3';
    const bitrate = parseArchiveBitrate(file.bitrate);
    const size = Number(file.size) || 0;
    if (best) {
      if (bestMp3 !== isMp3 && !isMp3) continue;
      if (bestMp3 === isMp3 && bitrate < bestBitrate) continue;
      if (bestMp3 === isMp3 && bitrate === bestBitrate && size <= bestSize) continue;
    }
    const durationValue = Number(String(file.length || '').trim());
    best = {
      name,
      format: String(file.format || ''),
      bitrate: bitrate || 192,
      size,
      duration: Number.isFinite(durationValue) && durationValue > 0 ? durationValue : 0,
    };
    bestMp3 = isMp3;
    bestBitrate = bitrate;
    bestSize = size;
  }
  return best;
}

function archiveDownloadUrl(identifier, fileName) {
  const path = String(fileName || '').split('/').map((part) => encodeURIComponent(part)).join('/');
  return `https://archive.org/download/${encodeURIComponent(identifier)}/${path}`;
}

async function loadArchiveAudioFile(identifier, signal = null) {
  const key = String(identifier || '').trim();
  if (!key) return null;
  const cached = UNI_ARCHIVE_CACHE.get(key);
  if (cached) {
    if (cached.expiresAt > Date.now()) return cached.file;
    UNI_ARCHIVE_CACHE.delete(key);
  }

  const res = await fetchWithTimeout(
    `https://archive.org/metadata/${encodeURIComponent(key)}`,
    { headers: { Accept: 'application/json' }, signal },
    UNI_TIMEOUT_JSON_MS,
  );
  if (!res.ok) throw new Error(`Internet Archive metadata HTTP ${res.status}`);
  const data = await res.json();
  const file = chooseArchiveAudioFile(data?.files);
  UNI_ARCHIVE_CACHE.set(key, {
    identifier: key,
    expiresAt: Date.now() + UNI_ARCHIVE_CACHE_TTL_MS,
    file,
  });
  return file;
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const run = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index], index);
    }
  };
  const runners = Math.min(Math.max(1, limit), items.length);
  await Promise.all(Array.from({ length: runners }, () => run()));
  return results;
}

async function searchInternetArchive(query, page = 1, signal = null) {
  const rows = 30;
  // Только музыка: без mediatype/collection архив отдаёт подкасты.
  const archiveQuery = `${query} AND mediatype:audio AND collection:(audio_music OR opensource_audio)`;
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(archiveQuery)}&fl[]=identifier,title,creator,date&rows=${rows}&page=${page}&output=json`;
  try {
    const res = await fetchWithTimeout(url, { signal }, UNI_TIMEOUT_JSON_MS);
    if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
    const data = await res.json();
    const docs = data.response?.docs || [];
    const numFound = Number(data.response?.numFound) || 0;
    const resolved = await mapWithConcurrency(docs, UNI_ARCHIVE_CONCURRENCY, async (doc) => {
      const identifier = String(doc?.identifier || '').trim();
      if (!identifier) return null;
      let file;
      try {
        file = await loadArchiveAudioFile(identifier, signal);
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
        return null;
      }
      if (!file) return null;
      return {
        id: `ia-${identifier}`,
        source: 'Internet Archive',
        sourceId: identifier,
        title: doc.title || 'Без названия',
        artist: doc.creator || 'Internet Archive',
        duration: Math.round(file.duration || 0),
        qualityKbps: file.bitrate,
        size: file.size,
        downloadUrl: archiveDownloadUrl(identifier, file.name),
        thumbnail: '',
      };
    });
    const items = resolved.filter(Boolean);
    const hasMore = docs.length >= rows && (!numFound || page * rows < numFound);
    return { items, hasMore };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    console.warn('Internet Archive search failed:', error);
    throw error;
  }
}

/* ---------- Zaycev (unified wrapper) ---------- */

async function searchZaycevUnified(query, page = 1, signal = null) {
  try {
    const searchUrl = `https://zaycev.net/api/external/pages/search/tracks?q=${encodeURIComponent(query)}&page=${page}&limit=30`;
    const response = await fetchWithTimeout(searchUrl, { signal }, UNI_TIMEOUT_JSON_MS);
    if (!response.ok) throw new Error(`Zaycev HTTP ${response.status}`);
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
    return { items: rows, hasMore: trackIds.length >= 30 };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    console.warn('Zaycev unified search failed:', error);
    throw error;
  }
}

/* ---------- Openverse (aggregated openly licensed audio, no API key) ---------- */

async function searchOpenverse(query, page = 1, signal = null) {
  try {
    // Анонимный доступ Openverse разрешает не больше 20 записей на страницу.
    const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(query)}&page=${page}&page_size=20`;
    const res = await fetchWithTimeout(url, { headers: { 'Accept': 'application/json' }, signal }, UNI_TIMEOUT_JSON_MS);
    if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
    const data = await res.json();
    const items = (data.results || []).map((track) => ({
      id: `ov-${track.id}`,
      source: 'Openverse',
      sourceId: track.id || '',
      title: track.title || '',
      artist: track.creator || '',
      duration: Math.round((Number(track.duration) || 0) / 1000),
      qualityKbps: Math.round((Number(track.bit_rate) || 0) / 1000) || 128,
      downloadUrl: track.url || '',
      thumbnail: track.thumbnail || '',
    })).filter((row) => row.title && row.downloadUrl);
    return { items, hasMore: items.length >= 20 };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    console.warn('Openverse search failed:', error);
    throw error;
  }
}

/* ---------- Hitmo (proxied search + audio) ---------- */

async function searchHitmoLike(query, page, signal, source = 'hitmo') {
  if (page > 1) return { items: [], hasMore: false };
  const trimmed = String(query || '').trim();
  if (!trimmed) return { items: [], hasMore: false };

  const searchPath = `/hitmo-search?q=${encodeURIComponent(trimmed)}&source=${source}&page=${Math.max(1, Number(page) || 1)}`;
  const requestOptions = { headers: { Accept: 'application/json' }, credentials: 'omit', signal };

  try {
    let base = await resolveUniWorkerBase();
    let res;
    try {
      res = await fetchWithTimeout(`${base}${searchPath}`, requestOptions, UNI_TIMEOUT_JSON_MS);
    } catch (error) {
      if (signal?.aborted) throw error;
      uniWorkerResolver().invalidate();
      const retryBase = await resolveUniWorkerBase(true);
      if (!retryBase || retryBase === base) throw error;
      res = await fetchWithTimeout(`${retryBase}${searchPath}`, requestOptions, UNI_TIMEOUT_JSON_MS);
    }
    if (!res.ok) throw new Error(`Hitmo proxy HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.tracks)) throw new Error('Hitmo proxy: no tracks array');
    const items = data.tracks
      .filter((track) => track && typeof track.title === 'string' && track.title.trim())
      .map((track) => ({
        ...track,
        title: String(track.title).trim(),
        artist: String(track.artist || '').trim() || (source === 'hitmox' ? 'HitmoX' : 'Hitmo'),
        source: String(track.sourceName || track.source || (source === 'hitmox' ? 'HitmoX' : 'Hitmo')),
        sourceName: String(track.sourceName || track.source || (source === 'hitmox' ? 'HitmoX' : 'Hitmo')),
        qualityKbps: Number(track.qualityKbps ?? track.bitrate) || 0,
        duration: Number(track.duration) || 0,
        size: Number(track.size) || 0,
      }));
    return {
      items,
      hasMore: source === 'hitmox'
        ? data.hasMore === true || items.length >= 48
        : false,
    };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    console.warn(`Hitmo (${source}) search failed:`, error);
    throw error;
  }
}

async function searchHitmo(query, page = 1, signal = null) {
  return searchHitmoLike(query, page, signal, 'hitmo');
}

async function searchHitmoX(query, page = 1, signal = null) {
  return searchHitmoLike(query, page, signal, 'hitmox');
}

/* ---------- Универсальный поиск: сессия, ранжирование, порции ---------- */

const UNI_BATCH_SIZE = 30;
const UNI_MAX_ROUNDS = 12;

let UNI_SESSION = null;
let UNI_GENERATION = 0;
let uniObserver = null;
let uniScrollHandler = null;

function uniRanking() {
  return globalThis.NoipaSearchRanking || null;
}

function isCurrentUniSession(session) {
  return Boolean(session) && session === UNI_SESSION && session.generation === UNI_GENERATION;
}

function createUniSession(raw) {
  const ranking = uniRanking();
  const query = ranking
    ? ranking.analyzeQuery(raw)
    : {
      raw: String(raw || ''),
      norm: String(raw || '').trim().toLowerCase(),
      compact: String(raw || '').trim().toLowerCase().replace(/\s+/g, ''),
      tokens: [],
      singleToken: false,
      intent: 'track',
    };
  return {
    generation: ++UNI_GENERATION,
    query,
    controller: new AbortController(),
    sources: UNI_SOURCES.map((source) => ({
      name: source.name,
      fetchPage: source.fetchPage,
      qualityKbps: source.qualityKbps,
      page: 1,
      exhausted: false,
      failed: false,
      seenKeys: new Set(),
      loadedCount: 0,
    })),
    pool: [],
    displayedKeys: new Set(),
    allItems: [],
    artistGroups: null,
    artistCardsRendered: false,
    loading: false,
    exhausted: false,
    error: false,
    failedSources: 0,
    emptyBatches: 0,
    shownCount: 0,
    rounds: 0,
    seqCounter: 0,
    batchSize: UNI_BATCH_SIZE,
    lastTiers: { exact: 0, related: 0, similar: 0 },
  };
}

async function startUniSearch(raw) {
  const text = String(raw || '').trim();
  if (!text) return;
  saveUniHistory(text);
  uniInput.value = text;
  uniInput.blur();
  if (UNI_SESSION) UNI_SESSION.controller.abort();

  const session = createUniSession(text);
  UNI_SESSION = session;

  uniList.innerHTML = '';
  uniList.classList.remove('uni-filtered');
  uniList.removeAttribute('data-artist-filter');
  if (uniRetry) uniRetry.hidden = true;
  if (uniEnd) uniEnd.hidden = true;
  if (uniLoader) uniLoader.hidden = true;
  if (uniSentinel) uniSentinel.hidden = true;
  setUniState(t('uniSearching'), 'loading');
  if (uniEnd) uniEnd.textContent = t('uniEnd');
  if (uniRetry) uniRetry.textContent = t('uniRetry');
  const loaderLabel = uniLoader ? uniLoader.querySelector('span:not(.spinner)') : null;
  if (loaderLabel) loaderLabel.textContent = t('uniLoading');
  if (uniSheet) uniSheet.scrollTop = 0;

  setupUniInfiniteScroll();
  await loadNextUniBatch(session);
}

async function fetchUniRound(session) {
  const pending = session.sources.filter((source) => !source.exhausted && !source.failed);
  if (!pending.length) return 0;
  const ranking = uniRanking();
  let added = 0;

  await Promise.all(pending.map(async (source) => {
    if (!isCurrentUniSession(session)) return;
    const page = source.page;
    try {
      const response = await source.fetchPage(session.query.raw, page, session.controller.signal);
      if (!isCurrentUniSession(session)) return;
      const items = Array.isArray(response?.items) ? response.items : [];
      const fresh = ranking
        ? ranking.mergePage(items, source.seenKeys)
        : items.filter((item) => {
          const key = normalizeUniKey(item.artist, item.title);
          if (source.seenKeys.has(key)) return false;
          source.seenKeys.add(key);
          return true;
        });

      for (const item of fresh) {
        item.qualityKbps = item.qualityKbps || source.qualityKbps;
        item.sourceName = source.name;
        item.seq = ++session.seqCounter; // стабильный порядок между пачками
        source.loadedCount += 1;
        added += 1;
      }
      session.pool.push(...fresh);

      source.page = page + 1;
      const hasMore = response?.hasMore === true;
      if (!hasMore || !items.length || !fresh.length) source.exhausted = true;
      source.failed = false;
    } catch (error) {
      if (error?.name === 'AbortError' && session.controller.signal.aborted) return;
      source.failed = true;
      session.failedSources += 1;
      console.warn(`Universal source ${source.name} failed:`, error);
    }
  }));

  return added;
}

async function loadNextUniBatch(session) {
  if (!session || session !== UNI_SESSION || session.loading || session.exhausted) return;
  if (session.error) {
    // Повтор после ошибки: даём упавшим источникам второй шанс.
    session.sources.forEach((source) => { source.failed = false; });
    session.failedSources = 0;
    session.rounds = 0;
    session.emptyBatches = 0;
  }
  session.loading = true;
  session.error = false;
  session.rounds = 0; // лимит раундов — на одну пачку, а не на весь поиск
  if (uniRetry) uniRetry.hidden = true;
  setUniState(t('uniSearching'), 'loading');
  syncUniLoader(session);

  try {
    const ranking = uniRanking();
    if (!ranking) throw new Error('search-ranking.js is not loaded');

    // Добираем источники, пока в пуле не наберётся достаточно кандидатов.
    while (session.pool.length < session.batchSize && !session.exhausted && session.rounds < UNI_MAX_ROUNDS) {
      session.rounds += 1;
      const added = await fetchUniRound(session);
      if (!isCurrentUniSession(session)) return;
      // Источники могут кончиться раньше пула: оставшиеся кандидаты ещё покажем.
      if (!session.sources.some((source) => !source.exhausted)) break;
      if (!added) break;
    }

    const ranked = ranking.rankCandidates(session.pool, session.query, {
      seen: session.displayedKeys,
      previousArtists: session.artistGroups,
      maxArtists: 5,
    });
    if (!isCurrentUniSession(session)) return;

    session.artistGroups = ranked.artists;
    session.lastTiers = ranked.tiers;

    const batch = ranked.items.slice(0, session.batchSize);
    const shownKeys = new Set(batch.map((item) => item.uniKey));
    for (const item of batch) session.displayedKeys.add(item.uniKey);
    session.pool = session.pool.filter((item) => {
      const key = item.uniKey || normalizeUniKey(item.artist, item.title);
      return !shownKeys.has(key);
    });

    if (batch.length) {
      session.emptyBatches = 0;
      appendUniBatch(session, batch);
      session.shownCount += batch.length;
    } else {
      session.emptyBatches += 1;
      const fetchable = session.sources.some((source) => !source.exhausted && !source.failed);
      if (!fetchable) {
        if (!session.shownCount && session.sources.some((source) => source.failed)) {
          session.error = true;
        } else {
          session.exhausted = true;
        }
      } else if (session.emptyBatches >= 3) {
        session.exhausted = true;
      }
    }

    if (session.error && !session.shownCount) {
      setUniState(t('uniError'), 'error');
    } else {
      applyUniStatus(session);
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
    if (!isCurrentUniSession(session)) return;
    console.warn('Universal search batch failed:', error);
    session.error = true;
    setUniState(t('uniError'), 'error');
    if (uniRetry) uniRetry.hidden = false;
  } finally {
    if (isCurrentUniSession(session)) {
      session.loading = false;
      syncUniLoader(session);
    }
  }
}

function syncUniLoader(session) {
  const loading = Boolean(session && session.loading);
  const exhausted = Boolean(session && session.exhausted);
  const error = Boolean(session && session.error);
  if (uniLoader) uniLoader.hidden = !loading;
  if (uniRetry) uniRetry.hidden = !error;
  if (uniSentinel) {
    const wasHidden = uniSentinel.hidden;
    uniSentinel.hidden = loading || exhausted || error;
    if (uniObserver && wasHidden && !uniSentinel.hidden) {
      uniObserver.unobserve(uniSentinel);
      uniObserver.observe(uniSentinel);
    }
  }
  if (uniEnd) uniEnd.hidden = !(exhausted && !error && !loading);
}

function applyUniStatus(session) {
  if (!session.shownCount) {
    setUniState(t('uniNothing'), 'empty');
    return;
  }
  let message = t('uniFound', { n: session.shownCount });
  const unavailable = session.sources.filter((source) => source.failed).length;
  if (unavailable) {
    message += ` · ${t('uniUnavailable', { n: unavailable })}`;
  }
  // Совпадение имени исполнителя — тоже точное: карточка уже сообщает о нём.
  if (session.lastTiers && session.lastTiers.exact === 0
    && !(session.artistGroups && session.artistGroups.length)) {
    message = `${t('uniNoExact')} · ${message}`;
  }
  setUniState(message, 'success');
}

function appendUniBatch(session, batch) {
  if (!uniList) return;
  const beforeHeight = uniSheet ? uniSheet.scrollHeight : 0;
  const beforeTop = uniSheet ? uniSheet.scrollTop : 0;
  const sheetTop = uniSheet ? uniSheet.getBoundingClientRect().top : 0;
  let insertedAbove = false;

  if (!session.artistCardsRendered) {
    session.artistCardsRendered = true;
    if (session.artistGroups && session.artistGroups.length) renderUniArtistCards(session);
  }

  for (const track of batch) {
    const li = buildUniTrackLi(track);
    insertUniItem(li);
    session.allItems.push(track);
    if (session.allItems.length > 600) {
      session.allItems.splice(0, session.allItems.length - 600);
    }
    if (uniSheet && li.getBoundingClientRect().top < sheetTop) insertedAbove = true;
  }

  updateUniArtistCounts(session);

  if (uniSheet && insertedAbove) {
    const delta = uniSheet.scrollHeight - beforeHeight;
    if (delta > 0) uniSheet.scrollTop = beforeTop + delta;
  }
}

function updateUniArtistCounts(session) {
  if (!uniList) return;
  const groups = session.artistGroups || [];
  if (!groups.length) return;
  uniList.querySelectorAll('.uni-artist-card').forEach((card) => {
    const group = groups.find((item) => item.key === card.dataset.artistKey);
    if (!group) return;
    const countEl = card.querySelector('.uni-artist-count');
    if (countEl) countEl.textContent = t('uniArtistTracks', { n: group.count });
  });
}

function uniSectionLabel(section) {
  if (section === 'artists') return t('uniArtists');
  if (section === 'exact') return t('uniExact');
  if (section === 'related') return t('uniRelated');
  return t('uniSimilar');
}

function ensureUniHeading(section) {
  let heading = uniList.querySelector(`li.uni-section-heading[data-section="${section}"]`);
  if (heading) return heading;

  heading = document.createElement('li');
  heading.className = 'uni-section-heading';
  heading.dataset.section = section;
  heading.setAttribute('role', 'presentation');
  heading.textContent = uniSectionLabel(section);

  const order = ['artists', 'exact', 'related', 'similar'];
  const later = order.slice(order.indexOf(section) + 1)
    .map((name) => uniList.querySelector(`li.uni-section-heading[data-section="${name}"]`))
    .find(Boolean);
  uniList.insertBefore(heading, later || null);
  return heading;
}

function insertUniItem(li) {
  const section = li.dataset.section || 'similar';
  const heading = ensureUniHeading(section);
  let boundary = null;
  for (let node = heading.nextElementSibling; node; node = node.nextElementSibling) {
    if (node.classList.contains('uni-section-heading')) {
      boundary = node;
      break;
    }
  }

  let before = boundary;
  const rank = Number(li.dataset.rank) || 0;
  const seq = Number(li.dataset.seq) || 0;
  for (let node = heading.nextElementSibling; node && node !== boundary; node = node.nextElementSibling) {
    if (!node.classList.contains('zaycev-item')) continue;
    const nodeRank = Number(node.dataset.rank) || 0;
    const nodeSeq = Number(node.dataset.seq) || 0;
    if (nodeRank > rank || (nodeRank === rank && nodeSeq > seq)) {
      before = node;
      break;
    }
  }

  uniList.insertBefore(li, before);
  const filter = uniList.getAttribute('data-artist-filter');
  if (filter) {
    if (li.dataset.artist === filter) li.setAttribute('data-artist-match', '1');
    else li.removeAttribute('data-artist-match');
  }
}

function renderUniArtistCards(session) {
  const groups = session.artistGroups || [];
  if (!groups.length || !uniList) return;

  const heading = ensureUniHeading('artists');
  let boundary = null;
  for (let node = heading.nextElementSibling; node; node = node.nextElementSibling) {
    if (node.classList.contains('uni-section-heading') || node.classList.contains('zaycev-item')) {
      boundary = node;
      break;
    }
  }

  const cards = [];
  for (const group of groups) {
    const li = document.createElement('li');
    li.className = 'uni-artist-card';
    li.dataset.artist = group.key;
    li.dataset.artistKey = group.key;
    li.dataset.rank = String(group.order);
    li.dataset.match = group.match;

    if (group.image) {
      const img = document.createElement('img');
      img.className = 'uni-artist-thumb';
      img.src = group.image;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove(), { once: true });
      li.append(img);
    }

    const meta = document.createElement('div');
    meta.className = 'uni-artist-meta';
    const name = document.createElement('div');
    name.className = 'uni-artist-name';
    name.textContent = group.name;
    const count = document.createElement('div');
    count.className = 'uni-artist-count';
    count.textContent = t('uniArtistTracks', { n: group.count });
    meta.append(name, count);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'uni-artist-filter';
    button.dataset.artist = group.key;
    button.setAttribute('aria-pressed', 'false');
    button.textContent = t('uniFilterArtist');

    li.append(meta, button);
    cards.push(li);
  }

  cards.forEach((card) => uniList.insertBefore(card, boundary));
}

function toggleUniArtistFilter(key, button) {
  const active = uniList.getAttribute('data-artist-filter') === key;
  uniList.querySelectorAll('.uni-artist-filter').forEach((el) => el.setAttribute('aria-pressed', 'false'));
  uniList.querySelectorAll('[data-artist-match]').forEach((el) => el.removeAttribute('data-artist-match'));

  if (active) {
    uniList.classList.remove('uni-filtered');
    uniList.removeAttribute('data-artist-filter');
    return;
  }

  uniList.classList.add('uni-filtered');
  uniList.setAttribute('data-artist-filter', key);
  uniList.querySelectorAll('li[data-artist]').forEach((el) => {
    if (el.dataset.artist === key) el.setAttribute('data-artist-match', '1');
  });
  button.setAttribute('aria-pressed', 'true');
}

function buildUniTrackLi(track) {
  const li = document.createElement('li');
  li.className = 'zaycev-item';
  li.dataset.section = track.tier || 'similar';
  li.dataset.artist = track.artistKey || '';
  li.dataset.rank = String(Number(track.score) || 0);
  li.dataset.seq = String(Number(track.seq) || 0);
  li.dataset.uniKey = track.uniKey || '';
  li.dataset.id = track.id || '';

  const artUrl = String(track.image || track.thumbnail || '').trim();
  let thumb = null;
  if (artUrl) {
    thumb = document.createElement('img');
    thumb.className = 'zaycev-thumb';
    thumb.src = artUrl;
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    thumb.referrerPolicy = 'no-referrer';
    thumb.addEventListener('error', () => {
      thumb.remove();
      li.classList.remove('has-art');
    }, { once: true });
    li.classList.add('has-art');
  }

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'zaycev-play';
  play.textContent = IS_RU ? 'Слушать' : 'Play';
  play.addEventListener('click', () => playUniTrack(track));

  const download = document.createElement('button');
  download.type = 'button';
  download.className = 'zaycev-download';
  download.textContent = IS_RU ? 'Скачать' : 'Download';
  download.title = `${track.artist} - ${track.title}`;
  download.disabled = UNI_STATE.activeDownloads.has(track.id);
  download.addEventListener('click', () => downloadUniTrack(track, download));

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
  artistEl.textContent = [track.artist, track.sourceName, track.version]
    .filter(Boolean)
    .join(' · ');
  const infoEl = document.createElement('div');
  infoEl.className = 'zaycev-info';
  infoEl.textContent = [
    track.qualityKbps ? `${track.qualityKbps} кбит/с` : '',
    track.duration ? formatTime(track.duration) : '',
    track.size ? formatSize(track.size) : '',
  ].filter(Boolean).join(' · ');
  meta.append(titleEl, artistEl, infoEl);

  const linkHref = String(track.artistUrl || track.sourceUrl || '').trim();
  if (linkHref) {
    const link = document.createElement('a');
    link.className = 'zaycev-source-link';
    link.href = linkHref;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = track.artistUrl ? (IS_RU ? 'Об исполнителе' : 'About artist') : (IS_RU ? 'Источник' : 'Source');
    meta.appendChild(link);
  }

  const actions = document.createElement('div');
  actions.className = 'zaycev-item-actions';
  actions.append(play, download);
  if (thumb) li.append(thumb, meta, actions);
  else li.append(meta, actions);
  return li;
}

function setupUniInfiniteScroll() {
  if (!uniSentinel || !uniSheet) return;
  if (uniObserver) {
    uniObserver.disconnect();
    uniObserver = null;
  }
  if (uniScrollHandler) {
    uniSheet.removeEventListener('scroll', uniScrollHandler);
    uniScrollHandler = null;
  }

  if (typeof IntersectionObserver === 'function') {
    uniObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) maybeLoadMoreUni();
    }, { root: uniSheet, rootMargin: '600px 0px' });
    uniObserver.observe(uniSentinel);
  } else {
    uniScrollHandler = () => {
      const remaining = uniSheet.scrollHeight - uniSheet.scrollTop - uniSheet.clientHeight;
      if (remaining < 200) maybeLoadMoreUni();
    };
    uniSheet.addEventListener('scroll', uniScrollHandler, { passive: true });
  }
}

function maybeLoadMoreUni() {
  const session = UNI_SESSION;
  if (!session || session.loading || session.exhausted || session.error) return;
  void loadNextUniBatch(session);
}

/* ---------- Воспроизведение трека из универсального поиска ---------- */

async function playUniTrack(track, options = {}) {
  const silent = Boolean(options && options.silent);
  if (!silent) setUniState('Загружаем…', 'loading');
  try {
    let candidates = [];
    const hitmoHelper = globalThis.NoipaHitmoAudio;
    const isHitmoLike = hitmoHelper?.isHitmoLikeTrack
      ? hitmoHelper.isHitmoLikeTrack(track)
      : Boolean(track.source === 'Hitmo' || track.sourceName === 'Hitmo'
          || track.source === 'HitmoX' || track.sourceName === 'HitmoX'
          || track.hitmoTrackId);

    if (isHitmoLike) {
      const base = await resolveUniWorkerBase();
      candidates = hitmoHelper.buildAudioCandidates(track, { workerBase: base, prefer: 'play' });
    } else {
      const audioUrl = await fetchUniAudioUrl(track, null, 'play');
      if (audioUrl) candidates = [{ kind: 'direct', url: audioUrl, source: track.source }];
    }

    if (!candidates.length) {
      if (!silent) {
        setUniState(
          IS_RU ? 'Этот трек сейчас недоступен для прослушивания' : 'This track is currently unavailable for playback',
          'error',
        );
      }
      return false;
    }

    let audioUrl = '';
    let lastError = null;
    for (const candidate of candidates) {
      try {
        setLocalPlaybackIdentity(null);
        audio.pause();
        audio.removeAttribute('src');
        audio.src = candidate.url;
        audio.load();

        const timeoutMs = candidate.kind === 'direct' && hitmoHelper
          ? hitmoHelper.DIRECT_PLAY_TIMEOUT_MS
          : 15000;
        await Promise.race([
          audio.play(),
          new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('audio playback timeout')), timeoutMs);
            const clear = () => clearTimeout(timer);
            audio.addEventListener('playing', clear, { once: true });
          }),
        ]);
        audioUrl = candidate.url;
        break;
      } catch (error) {
        lastError = error;
        audio.pause();
      }
    }

    if (!audioUrl) {
      if (track.source === 'HitmoX' || track.sourceName === 'HitmoX') {
        const fallbackUrl = await findUniFallbackAudioUrl(track, null, 'play');
        if (fallbackUrl) {
          audio.src = fallbackUrl;
          audio.load();
          await audio.play();
          audioUrl = fallbackUrl;
        }
      }
    }

    if (!audioUrl) throw lastError || new Error('could not load track');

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
      image: track.image || track.thumbnail || '',
      sourceUrl: audioUrl,
      source: track.source,
      sourceName: track.sourceName || track.source,
      qualityKbps: track.qualityKbps || track.bitrate || 0,
      bitrate: track.bitrate || track.qualityKbps || 0,
      version: track.version || '',
      hitmoTrackId: track.hitmoTrackId,
      downloadAvailable: track.downloadAvailable,
    };

    loadedTrackId = id;
    state.currentId = id;
    renderPlayer(record);
    if (!silent) {
      setUniState('Слушаем', 'success');
      closeUni();
    }
    return true;
  } catch (error) {
    console.warn('Не удалось прослушать трек', error);
    if (!silent) {
      setUniState(IS_RU ? 'Не удалось загрузить трек' : 'Could not load track', 'error');
    }
    return false;
  }
}

/* ---------- Скачивание наилучшего качества ---------- */

function isHitmoWorkerAudioUrl(url) {
  if (!UNI_WORKER_BASE || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    const worker = new URL(UNI_WORKER_BASE);
    return parsed.protocol === 'https:'
      && parsed.hostname === worker.hostname
      && parsed.pathname === '/hitmo-download';
  } catch {
    return false;
  }
}

function directHitmoAudioUrl(track) {
  const helper = globalThis.NoipaHitmoAudio;
  if (helper?.directAudioUrl) return helper.directAudioUrl(track, 'download');
  const isHitmo = track && (track.source === 'Hitmo' || track.sourceName === 'Hitmo');
  if (!isHitmo || track.hitmoXSourceUrl) return '';
  return String(track.downloadUrl || track.playUrl || '');
}

function triggerDirectAudioDownload(url) {
  const link = document.createElement('a');
  link.href = url;
  link.download = '';
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function linkAbortController(signal) {
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal.reason);
  if (signal?.aborted) controller.abort(signal.reason);
  else signal?.addEventListener('abort', onAbort, { once: true });
  return {
    controller,
    cleanup: () => signal?.removeEventListener('abort', onAbort),
  };
}

function validateAudioContentType(contentType) {
  const normalized = String(contentType || '').toLowerCase();
  if (normalized.startsWith('video/')
    || normalized.startsWith('text/')
    || normalized.startsWith('application/json')
    || normalized.startsWith('application/xml')) {
    throw new Error(`unsupported content type: ${normalized}`);
  }
  return normalized;
}

async function fetchAudioBlobWithStallTimeout(url, signal, stallMs = 5000, connectMs = 10000) {
  const { controller, cleanup } = linkAbortController(signal);
  let stallTimer = null;
  let connectTimer = null;
  let localTimeout = null;
  try {
    let res;
    try {
      connectTimer = setTimeout(() => {
        localTimeout = new Error('audio response timeout');
        controller.abort();
      }, connectMs);
      res = await fetch(url, { credentials: 'omit', signal: controller.signal });
    } catch (error) {
      if (localTimeout) throw localTimeout;
      throw error;
    } finally {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (!res.ok) throw new Error(`audio fetch ${res.status}`);
    const contentType = validateAudioContentType(res.headers.get('content-type') || 'audio/mpeg');
    if (!res.body) {
      const blob = await res.blob();
      return { blob, contentType };
    }

    const reader = res.body.getReader();
    const parts = [];
    try {
      while (true) {
        let result;
        try {
          result = await new Promise((resolve, reject) => {
            stallTimer = setTimeout(() => {
              localTimeout = new Error('audio response stalled');
              controller.abort();
              reject(localTimeout);
            }, stallMs);
            reader.read().then(resolve, (error) => reject(localTimeout || error));
          });
        } finally {
          clearTimeout(stallTimer);
          stallTimer = null;
        }
        if (result.done) break;
        if (result.value?.byteLength) parts.push(result.value);
      }
    } finally {
      clearTimeout(stallTimer);
    }
    return { blob: new Blob(parts, { type: contentType }), contentType };
  } finally {
    clearTimeout(connectTimer);
    clearTimeout(stallTimer);
    cleanup();
  }
}

async function fetchUniAudioBlob(audioUrl, signal, track = null) {
  if (isHitmoWorkerAudioUrl(audioUrl)) {
    try {
      return await fetchAudioBlobWithStallTimeout(audioUrl, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      const directUrl = directHitmoAudioUrl(track);
      if (directUrl) {
        console.warn('Прокси не отдал аудио, скачиваем напрямую:', error);
        triggerDirectAudioDownload(directUrl);
        return { directDownload: true };
      }
      throw error;
    }
  }

  const res = await fetch(audioUrl, { credentials: 'omit', signal });
  if (!res.ok) throw new Error(`audio fetch ${res.status}`);
  const contentType = validateAudioContentType(res.headers.get('content-type') || '');
  return { blob: await res.blob(), contentType };
}

async function downloadUniTrack(track, button = null, options = {}) {
  const silent = Boolean(options && options.silent);
  const key = track.id;
  if (UNI_STATE.activeDownloads.has(key)) return 'busy';
  UNI_STATE.activeDownloads.set(key, true);
  if (!silent) setUniState(`Скачиваем: ${track.title}`, 'loading');

  const abort = new AbortController();
  UNI_STATE.abortControllers.set(key, abort);
  const originalButtonLabel = button ? button.textContent : '';
  if (button) {
    button.disabled = true;
    if (!silent) button.textContent = IS_RU ? 'Скачиваем…' : 'Downloading…';
  }

  let insertedId = '';
  try {
    let result = null;
    let audioUrl = '';
    const helper = globalThis.NoipaHitmoAudio;
    const isHitmoLike = helper?.isHitmoLikeTrack
      ? helper.isHitmoLikeTrack(track)
      : Boolean(track.source === 'Hitmo' || track.sourceName === 'Hitmo'
          || track.source === 'HitmoX' || track.sourceName === 'HitmoX'
          || track.hitmoTrackId);

    if (isHitmoLike) {
      const base = await resolveUniWorkerBase();
      const candidates = helper?.buildDownloadCandidates
        ? helper.buildDownloadCandidates(track, { workerBase: base })
        : [];
      let lastError = null;
      for (const candidate of candidates) {
        try {
          audioUrl = candidate.url;
          result = await fetchAudioBlobWithStallTimeout(
            candidate.url,
            abort.signal,
            5000,
            candidate.kind === 'direct'
              ? (helper?.DIRECT_DOWNLOAD_CONNECT_TIMEOUT_MS || 6000)
              : 10000,
          );
          break;
        } catch (error) {
          if (abort.signal.aborted || error?.name === 'AbortError') throw error;
          lastError = error;
        }
      }

      if (!result) {
        if (track.source === 'HitmoX' || track.sourceName === 'HitmoX') {
          const fallbackUrl = await findUniFallbackAudioUrl(track, abort.signal, 'download');
          if (fallbackUrl) {
            audioUrl = fallbackUrl;
            result = await fetchUniAudioBlob(fallbackUrl, abort.signal, track);
          }
        }
        if (!result) {
          const directUrl = directHitmoAudioUrl(track);
          if (directUrl) {
            triggerDirectAudioDownload(directUrl);
            if (!silent) {
              setUniState(
                IS_RU ? 'Скачивание началось в браузере' : 'Download started in your browser',
                'success',
              );
            }
            return 'direct';
          }
          throw lastError || new Error('could not download track');
        }
      }
    } else {
      audioUrl = await fetchUniAudioUrl(track, abort.signal, 'download');
      if (!audioUrl) {
        if (!silent) {
          setUniState(
            IS_RU ? 'Этот трек сейчас недоступен для скачивания' : 'This track is currently unavailable for download',
            'error',
          );
        }
        return 'unavailable';
      }
      result = await fetchUniAudioBlob(audioUrl, abort.signal, track);
    }

    if (!result) throw new Error('could not download track');
    if (result.directDownload) {
      if (!silent) {
        setUniState(
          IS_RU ? 'Скачивание началось в браузере' : 'Download started in your browser',
          'success',
        );
      }
      return 'direct';
    }
    const blob = result.blob;
    if (!blob.size) throw new Error('empty audio response');

    const isHitmo = track.source === 'Hitmo' || track.sourceName === 'Hitmo'
      || track.source === 'HitmoX' || track.sourceName === 'HitmoX'
      || track.hitmoTrackId;
    if (isHitmo && !await hasMp3BlobSignature(blob)) throw new Error('response is not MP3 audio');

    const downloadName = safeMp3Name(track.artist, track.title);
    const id = `${isHitmo ? 'hitmo-dl' : 'uni-dl'}-${Date.now()}`;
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
      uniSource: track.source || 'Hitmo',
      uniSourceId: track.sourceId || '',
      source: track.source || 'Hitmo',
      sourceName: track.sourceName || track.source || 'Hitmo',
      sourceUrl: audioUrl,
      image: track.image || track.thumbnail || '',
      qualityKbps: track.qualityKbps || track.bitrate || 0,
      bitrate: track.bitrate || track.qualityKbps || 0,
      version: track.version || '',
      hitmoTrackId: track.hitmoTrackId,
      downloadAvailable: track.downloadAvailable,
    };

    await db.put(STORE_TRACKS, record);
    try {
      await db.put(STORE_BLOBS, blob, id);
    } catch (error) {
      await db.delete(STORE_TRACKS, id).catch(() => {});
      removeListeningStatsForTrack(id);
      throw error;
    }
    insertedId = id;

    state.tracks.unshift(record);
    state.queue = [id, ...state.queue];
    renderLibrary();

    try {
      saveDownloadedFile(blob, downloadName, 'uni');
    } catch (error) {
      await db.delete(STORE_TRACKS, id).catch(() => {});
      await db.delete(STORE_BLOBS, id).catch(() => {});
      state.tracks = state.tracks.filter((item) => item.id !== id);
      state.queue = state.queue.filter((queuedId) => queuedId !== id);
      removeListeningStatsForTrack(id);
      insertedId = '';
      renderLibrary();
      throw error;
    }

    if (!silent) {
      setUniState(IS_RU ? 'Скачано и добавлено в медиатеку' : 'Downloaded and added to library', 'success');
    }
    return 'saved';
  } catch (error) {
    if (insertedId) {
      await db.delete(STORE_TRACKS, insertedId).catch(() => {});
      await db.delete(STORE_BLOBS, insertedId).catch(() => {});
      state.tracks = state.tracks.filter((item) => item.id !== insertedId);
      state.queue = state.queue.filter((queuedId) => queuedId !== insertedId);
      removeListeningStatsForTrack(insertedId);
      renderLibrary();
    }
    if (error?.name === 'AbortError') return 'aborted';
    console.warn('Не удалось скачать трек', error);
    if (!silent) {
      setUniState(IS_RU ? 'Не удалось скачать трек' : 'Could not download track', 'error');
    }
    return 'error';
  } finally {
    UNI_STATE.activeDownloads.delete(key);
    UNI_STATE.abortControllers.delete(key);
    if (button && button.isConnected) {
      button.disabled = false;
      button.textContent = originalButtonLabel;
    }
  }
}

function normalizeFallbackText(value) {
  const ranking = globalThis.NoipaSearchRanking;
  if (ranking?.norm) return ranking.norm(value);
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fallbackTitleBase(value) {
  const ranking = globalThis.NoipaSearchRanking;
  if (ranking?.stripVersion) return normalizeFallbackText(ranking.stripVersion(value).base);
  return normalizeFallbackText(value).replace(/\s*[-–—]\s*(?:live|remix|version|edit|radio).*$/i, '').trim();
}

function fallbackArtistKey(value) {
  const key = normalizeFallbackText(value);
  if (!key || key === 'hitmo' || key === 'hitmox' || key === 'unknown') return '';
  return key;
}

function isEquivalentFallbackTrack(requested, candidate) {
  if (!requested || !candidate) return false;
  const requestedTitle = fallbackTitleBase(requested.title);
  const candidateTitle = fallbackTitleBase(candidate.title);
  if (!requestedTitle || !candidateTitle) return false;
  const titleMatches = requestedTitle === candidateTitle
    || (requestedTitle.length >= 5 && candidateTitle.includes(requestedTitle));
  if (!titleMatches) return false;

  const requestedArtist = fallbackArtistKey(requested.artist);
  const candidateArtist = fallbackArtistKey(candidate.artist);
  if (!requestedArtist || !candidateArtist) return true;
  return requestedArtist === candidateArtist
    || (requestedArtist.length >= 3 && candidateArtist.includes(requestedArtist))
    || (candidateArtist.length >= 3 && requestedArtist.includes(candidateArtist));
}

async function findUniFallbackAudioUrl(track, signal = null, prefer = 'download') {
  const title = String(track?.title || '').trim();
  if (!title) return null;
  const artistRaw = String(track?.artist || '').trim();
  const artistKey = fallbackArtistKey(artistRaw);
  const query = `${artistKey ? `${artistRaw} ` : ''}${title}`.trim();

  const settled = await Promise.allSettled([
    searchHitmoLike(query, 1, signal, 'hitmo'),
    searchZaycevUnified(query, 1, signal),
  ]);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const candidates = [];
  const seen = new Set();
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    for (const item of result.value?.items || []) {
      if (!isEquivalentFallbackTrack(track, item)) continue;
      const key = `${item.source || item.artist}:::${item.sourceId || item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push(item);
    }
  }

  for (const candidate of candidates.slice(0, 6)) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      const url = await fetchUniAudioUrl(candidate, signal, prefer, { allowHitmoXFallback: false });
      if (!url) continue;
      const candidateIsHitmo = candidate.source === 'Hitmo' || candidate.sourceName === 'Hitmo';
      if (candidateIsHitmo) {
        try {
          const probe = await fetchWithTimeout(url, { method: 'HEAD', signal }, 6000);
          if (!probe.ok && probe.status !== 206) continue;
        } catch (error) {
          if (error?.name === 'AbortError') throw error;
          continue;
        }
      }
      return url;
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
    }
  }
  return null;
}

async function fetchUniAudioUrl(track, signal = null, prefer = 'download', options = {}) {
  const helper = globalThis.NoipaHitmoAudio;
  const isHitmoXLike = track.source === 'HitmoX' || track.sourceName === 'HitmoX';
  const isHitmoLike = helper?.isHitmoLikeTrack
    ? helper.isHitmoLikeTrack(track)
    : (track.source === 'Hitmo' || track.sourceName === 'Hitmo'
      || isHitmoXLike || track.hitmoTrackId);

  if (isHitmoLike) {
    const base = await resolveUniWorkerBase();
    const candidates = prefer === 'play'
      ? (helper?.buildAudioCandidates ? helper.buildAudioCandidates(track, { workerBase: base, prefer: 'play' }) : [])
      : (helper?.buildDownloadCandidates ? helper.buildDownloadCandidates(track, { workerBase: base }) : []);

    if (prefer === 'play') {
      const direct = candidates.find((candidate) => candidate.kind === 'direct');
      if (direct) return direct.url;
      return candidates.find((candidate) => candidate.kind === 'proxy')?.url || null;
    }

    // Download: без HEAD-префлайта. Прямой fetch пытается downloadUniTrack ниже;
    // если кандидатов нет и это HitmoX — сохраняем существующий поиск эквивалентов.
    if (options.allowHitmoXFallback === false && isHitmoXLike) return null;
    const direct = candidates.find((candidate) => candidate.kind === 'direct');
    if (direct) return direct.url;
    if (candidates.length) return candidates.find((candidate) => candidate.kind === 'proxy')?.url || null;
    if (isHitmoXLike) {
      if (options.allowHitmoXFallback === false) return null;
      return await findUniFallbackAudioUrl(track, signal, prefer);
    }
  }
  // Zaycev: используем существующий получение ссылки на скачивание
  if (track.zaycevTrackId) {
    try {
      return await fetchZaycevDownloadUrl(track.zaycevTrackId, signal);
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      console.warn('Zaycev download URL failed:', error);
    }
  }
  // Прямая ссылка на скачивание (Internet Archive, Jamendo, FMA и др.)
  if (track.downloadUrl) {
    try {
      const res = await fetch(track.downloadUrl, { method: 'HEAD', credentials: 'omit', signal });
      if (res.ok) return track.downloadUrl;
    } catch {
      // HEAD может не поддерживаться — пробуем GET
    }
    return track.downloadUrl;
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
    const database = await openDB();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Не удалось очистить медиатеку'));
      transaction.onabort = () => reject(transaction.error || new Error('Очистка отменена'));
      transaction.objectStore(STORE_TRACKS).clear();
      transaction.objectStore(STORE_BLOBS).clear();
    });
  } catch (error) {
    console.error('Не удалось очистить медиатеку', error);
    showToast(t('removeError'));
    return;
  }
  if (listeningStatsApi) {
    listeningStats = {};
    persistListeningStats();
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
  if (track && !track.image && getCoverAutoLoad()) {
    void applyCoverArtToTrack(track.id);
  }

  updateSeekUI(audio.currentTime || 0, duration);
  updatePositionState();
}

function onTimeUpdate() {
  if (userSeeking) {
    syncLyricsToTime(audio.currentTime);
    return;
  }

  recordListenProgress();
  updateSeekUI(audio.currentTime, audio.duration);
  syncLyricsToTime(audio.currentTime);

  if (Date.now() - lastPositionUpdate > 900) {
    lastPositionUpdate = Date.now();
    updatePositionState();
  }
}

function onEnded() {
  flushListenSession({ countCompletion: true });
  resetListenSession();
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

/* ================= Настройки ================= */

const APP_VERSION = '1.1.0';
const THEME_VALUES = ['light', 'dark', 'auto'];
const ICON_VARIANTS = [
  { id: 'classic', name: 'Нейтральная', icon180: './icons/icon-180.png', icon192: './icons/icon-192.png', manifest: './manifest.webmanifest' },
  { id: 'blue', name: 'Синяя', icon180: './icons/icon-180-blue.png', icon192: './icons/icon-192-blue.png', manifest: './manifest-blue.webmanifest' },
  { id: 'emerald', name: 'Изумрудная', icon180: './icons/icon-180-emerald.png', icon192: './icons/icon-192-emerald.png', manifest: './manifest-emerald.webmanifest' },
  { id: 'violet', name: 'Фиолетовая', icon180: './icons/icon-180-violet.png', icon192: './icons/icon-192-violet.png', manifest: './manifest-violet.webmanifest' },
];
const systemDarkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

let audioFolderHandle = null;
let folderScanInFlight = false;
let lastFolderScanAt = 0;

function getThemePref() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEME_VALUES.includes(saved)) return saved;
  } catch (_) { /* private mode */ }
  return 'auto';
}

function applyTheme(preference, { persist = false } = {}) {
  const pref = THEME_VALUES.includes(preference) ? preference : 'auto';
  if (persist) {
    try { localStorage.setItem(THEME_KEY, pref); } catch (_) { /* private mode */ }
  }
  const dark = pref === 'dark' || (pref === 'auto' && Boolean(systemDarkQuery && systemDarkQuery.matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const themeColor = document.getElementById('themeColor');
  if (themeColor) themeColor.setAttribute('content', dark ? '#000000' : '#ffffff');
  const themeSub = document.getElementById('themeSub');
  if (themeSub) {
    themeSub.textContent = pref === 'light' ? 'Дневная' : pref === 'dark' ? 'Ночная' : 'Как в системе';
  }
  document.querySelectorAll('[data-theme-choice]').forEach((button) => {
    const active = button.dataset.themeChoice === pref;
    button.setAttribute('aria-checked', active ? 'true' : 'false');
    button.classList.toggle('active', active);
  });
}

function getIconVariant() {
  try {
    const saved = localStorage.getItem(ICON_KEY);
    const found = ICON_VARIANTS.find((variant) => variant.id === saved);
    if (found) return found;
  } catch (_) { /* private mode */ }
  return ICON_VARIANTS[0];
}

function applyIconChoice(id, { persist = false } = {}) {
  const variant = ICON_VARIANTS.find((item) => item.id === id) || ICON_VARIANTS[0];
  if (persist) {
    try { localStorage.setItem(ICON_KEY, variant.id); } catch (_) { /* private mode */ }
  }
  const appleTouchIcon = document.getElementById('appleTouchIcon');
  if (appleTouchIcon) {
    appleTouchIcon.href = variant.icon180;
    appleTouchIcon.setAttribute('sizes', '180x180');
  }
  const faviconLink = document.getElementById('faviconLink');
  if (faviconLink) faviconLink.href = variant.icon192;
  const manifestLink = document.getElementById('manifestLink');
  if (manifestLink) manifestLink.href = variant.manifest;
  const iconStatus = document.getElementById('iconStatus');
  if (iconStatus) iconStatus.textContent = variant.name;
  const iconPreview = document.getElementById('iconSettingPreview');
  if (iconPreview) iconPreview.style.backgroundImage = `url("${variant.icon180}")`;
  const aboutIcon = document.getElementById('aboutIcon');
  if (aboutIcon) aboutIcon.src = variant.icon180;
  document.querySelectorAll('#iconGrid .icon-option').forEach((button) => {
    const active = button.dataset.iconId === variant.id;
    button.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function renderIconGrid() {
  const grid = document.getElementById('iconGrid');
  if (!grid) return;
  grid.textContent = '';
  const currentId = getIconVariant().id;
  ICON_VARIANTS.forEach((variant) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-option';
    button.dataset.iconId = variant.id;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', variant.id === currentId ? 'true' : 'false');
    const image = document.createElement('img');
    image.src = variant.icon180;
    image.alt = '';
    image.width = 84;
    image.height = 84;
    const name = document.createElement('span');
    name.className = 'icon-option-name';
    name.textContent = variant.name;
    const check = document.createElement('span');
    check.className = 'icon-option-check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg>';
    button.append(image, name, check);
    button.addEventListener('click', () => {
      applyIconChoice(variant.id, { persist: true });
      showToast('Иконка выбрана. На iPhone добавьте приложение на экран «Домой» заново.', 4200);
    });
    grid.appendChild(button);
  });
}

function supportsFolderPicker() {
  return typeof window.showDirectoryPicker === 'function';
}

async function loadFolderHandle() {
  try {
    audioFolderHandle = (await db.get(STORE_SETTINGS, 'audioFolder')) || null;
  } catch (error) {
    console.warn('Не удалось прочитать выбранную папку', error);
    audioFolderHandle = null;
  }
  return audioFolderHandle;
}

async function saveFolderHandle(handle) {
  audioFolderHandle = handle;
  try {
    await db.put(STORE_SETTINGS, handle, 'audioFolder');
  } catch (error) {
    console.warn('Не удалось сохранить доступ к папке', error);
  }
  if (handle && handle.name) {
    try { localStorage.setItem(FOLDER_NAME_KEY, handle.name); } catch (_) { /* private mode */ }
  }
}

async function clearFolderHandle() {
  audioFolderHandle = null;
  try { await db.remove(STORE_SETTINGS, 'audioFolder'); } catch (error) { console.warn('Не удалось отвязать папку', error); }
  try { localStorage.removeItem(FOLDER_NAME_KEY); } catch (_) { /* private mode */ }
}

async function renderFolderSetting() {
  const status = document.getElementById('folderStatus');
  const actions = document.getElementById('folderActions');
  const hint = document.getElementById('folderHint');
  const rescan = document.getElementById('folderRescanBtn');
  if (!status || !actions || !hint || !rescan) return;

  if (!audioFolderHandle) {
    let manualName = '';
    try { manualName = localStorage.getItem(FOLDER_NAME_KEY) || ''; } catch (_) { /* private mode */ }
    status.textContent = manualName ? `Выбрана вручную: ${manualName}` : 'Папка не выбрана';
    actions.hidden = true;
    if (supportsFolderPicker()) {
      hint.textContent = 'Выберите папку — новые аудиофайлы из неё будут добавляться в медиатеку автоматически.';
    } else {
      hint.textContent = 'На этом устройстве браузер не сохраняет постоянный доступ к папке. Папку можно выбрать вручную, но при следующем запуске выбрать её снова.';
    }
    return;
  }

  let permission = 'prompt';
  try { permission = await audioFolderHandle.queryPermission({ mode: 'read' }); } catch (_) { /* ignore */ }
  const folderName = audioFolderHandle.name || 'Папка';
  actions.hidden = false;
  if (permission === 'granted') {
    status.textContent = `Автоимпорт включён · ${folderName}`;
    hint.textContent = 'Новые аудиофайлы из выбранной папки добавляются автоматически при запуске и возвращении в приложение.';
    rescan.textContent = 'Проверить сейчас';
  } else if (permission === 'prompt') {
    status.textContent = `Нужно разрешить доступ · ${folderName}`;
    hint.textContent = 'Нажмите «Разрешить доступ», чтобы снова включить автоматическое добавление файлов из папки.';
    rescan.textContent = 'Разрешить доступ';
  } else {
    status.textContent = `Доступ закрыт · ${folderName}`;
    hint.textContent = 'Отвяжите папку и выберите её заново, чтобы снова включить автоимпорт.';
    rescan.textContent = 'Проверить сейчас';
  }
}

async function scanAudioFolder({ silent = true } = {}) {
  if (!audioFolderHandle || folderScanInFlight) return { added: 0, skippedExisting: 0, quotaReached: false };
  if (silent && Date.now() - lastFolderScanAt < 4000) return { added: 0, skippedExisting: 0, quotaReached: false };

  let permission = 'prompt';
  try { permission = await audioFolderHandle.queryPermission({ mode: 'read' }); } catch (_) { /* ignore */ }
  if (permission !== 'granted') {
    if (silent) {
      await renderFolderSetting();
      return { added: 0, skippedExisting: 0, quotaReached: false };
    }
    try { permission = await audioFolderHandle.requestPermission({ mode: 'read' }); } catch (_) { permission = 'denied'; }
    await renderFolderSetting();
    if (permission !== 'granted') return { added: 0, skippedExisting: 0, quotaReached: false };
  }

  folderScanInFlight = true;
  try {
    const files = [];
    const relativePaths = [];
    const walk = async (directory, prefix = '') => {
      for await (const entry of directory.values()) {
        if (entry.kind === 'file') {
          const file = await entry.getFile();
          if (isAudioFile(file)) {
            files.push(file);
            relativePaths.push(`${prefix}${file.name}`);
          }
        } else if (entry.kind === 'directory') {
          await walk(entry, `${prefix}${entry.name}/`);
        }
      }
    };
    await walk(audioFolderHandle);
    lastFolderScanAt = Date.now();
    if (!files.length) {
      if (!silent) showToast('В выбранной папке нет аудиофайлов');
      return { added: 0, skippedExisting: 0, quotaReached: false };
    }
    const result = await importFiles(files, {
      relativePaths,
      source: 'folder',
      dedupe: true,
      silent,
    });
    return result;
  } catch (error) {
    console.warn('Не удалось прочитать выбранную папку', error);
    if (!silent) showToast('Не удалось прочитать папку. Разрешите доступ заново.');
    return { added: 0, skippedExisting: 0, quotaReached: false };
  } finally {
    folderScanInFlight = false;
    await renderFolderSetting();
  }
}

async function pickAudioFolder() {
  if (!supportsFolderPicker()) {
    const input = document.getElementById('folderInput');
    if (input) input.click();
    return;
  }
  if (audioFolderHandle) {
    await scanAudioFolder({ silent: false });
    return;
  }
  try {
    const handle = await window.showDirectoryPicker({ id: 'noipa-audio-folder', mode: 'read' });
    await saveFolderHandle(handle);
    await renderFolderSetting();
    await scanAudioFolder({ silent: false });
  } catch (error) {
    if (error && error.name === 'AbortError') return;
    console.warn('Не удалось выбрать папку', error);
    showToast('Не удалось открыть папку');
  }
}

function handleFolderInputChange() {
  const input = document.getElementById('folderInput');
  if (!input) return;
  const all = Array.from(input.files || []);
  input.value = '';
  const audioFiles = all.filter(isAudioFile);
  if (!audioFiles.length) {
    showToast(t('noAudio'));
    return;
  }
  const relativePaths = audioFiles.map((file) => file.webkitRelativePath || file.name);
  const folderName = relativePaths[0] ? relativePaths[0].split('/')[0] : '';
  if (folderName) {
    try { localStorage.setItem(FOLDER_NAME_KEY, folderName); } catch (_) { /* private mode */ }
  }
  void importFiles(audioFiles, {
    relativePaths,
    source: 'folder-manual',
    dedupe: true,
    silent: false,
  }).then(() => renderFolderSetting());
}

function updateAboutInfo() {
  const variant = getIconVariant();
  const aboutIcon = document.getElementById('aboutIcon');
  if (aboutIcon) aboutIcon.src = variant.icon180;
  const aboutVersion = document.getElementById('aboutVersion');
  if (aboutVersion) aboutVersion.textContent = `Версия ${APP_VERSION}`;
  const aboutStats = document.getElementById('aboutStats');
  if (aboutStats) {
    const count = state.tracks.length;
    const totalSize = state.tracks.reduce((sum, track) => sum + (track.size || 0), 0);
    aboutStats.textContent = count
      ? `В медиатеке: ${count} ${plural(count, 'песня', 'песни', 'песен')} · ${formatSize(totalSize)}`
      : 'В медиатеке пока нет песен.';
  }
}

function enterSubpage(title) {
  document.body.classList.add('subpage-active');
  const topTitle = document.querySelector('.topbar .titles h1');
  if (topTitle) topTitle.textContent = title;
}

function exitSubpage() {
  document.body.classList.remove('subpage-active');
  const activeTab = document.querySelector('[data-tab]:not([hidden])');
  if (activeTab) {
    const names = { home: 'Главная', search: 'Поиск', library: 'Медиатека', settings: 'Настройки' };
    const topTitle = document.querySelector('.topbar .titles h1');
    if (topTitle) topTitle.textContent = names[activeTab.dataset.tab] || 'Медиатека';
  }
}

window.enterSubpage = enterSubpage;
window.exitSubpage = exitSubpage;

function openSimpleSheet(sheet) {
  if (!sheet) return;
  sheet.hidden = false;
  const titles = {
    iconSheet: 'Иконка',
    cacheSheet: 'Кэш',
    aboutSheet: 'О приложении',
    lyricsSourcesSheet: 'Источники текстов',
    coverArtSheet: 'Источники обложек',
  };
  enterSubpage(titles[sheet.id] || sheet.getAttribute('aria-label') || 'Настройки');
  pushNativeBack(`sheet:${sheet.id}`, () => closeSimpleSheet(sheet));
}

function closeSimpleSheet(sheet) {
  if (!sheet) return;
  removeNativeBack(`sheet:${sheet.id}`);
  sheet.hidden = true;
  exitSubpage();
}

async function initSettings() {
  applyTheme(getThemePref());
  if (systemDarkQuery) {
    const handleSystemThemeChange = () => {
      if (getThemePref() === 'auto') applyTheme('auto');
    };
    if (typeof systemDarkQuery.addEventListener === 'function') systemDarkQuery.addEventListener('change', handleSystemThemeChange);
    else if (typeof systemDarkQuery.addListener === 'function') systemDarkQuery.addListener(handleSystemThemeChange);
  }
  renderIconGrid();
  applyIconChoice(getIconVariant().id);
  renderLyricsSourcesSetting();
  renderCoverArtSetting();
  await loadFolderHandle();
  await renderFolderSetting();
  if (audioFolderHandle) {
    let permission = 'prompt';
    try { permission = await audioFolderHandle.queryPermission({ mode: 'read' }); } catch (_) { /* ignore */ }
    if (permission === 'granted') {
      lastFolderScanAt = 0;
      void scanAudioFolder({ silent: true });
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && audioFolderHandle) {
      void scanAudioFolder({ silent: true });
    }
  });
}

/* ================= Интерфейс ================= */

function pickFiles() {
  fileInput.click();
}

function syncRenameVisualViewport() {
  const sheet = document.getElementById('renameTrackSheet');
  if (!sheet || sheet.hidden) return;
  const viewport = window.visualViewport;
  if (!viewport) return;
  sheet.style.setProperty('--rename-vv-height', `${Math.round(viewport.height)}px`);
  sheet.style.setProperty('--rename-vv-offset-top', `${Math.round(viewport.offsetTop)}px`);
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncRenameVisualViewport);
  window.visualViewport.addEventListener('scroll', syncRenameVisualViewport);
}

function openRenameTrackSheet(trackId) {
  const track = getTrack(trackId);
  const sheet = document.getElementById('renameTrackSheet');
  const input = document.getElementById('renameTrackInput');
  const artistInput = document.getElementById('renameTrackArtistInput');
  if (!track || !sheet || !input) return;
  renameTrackId = trackId;
  input.value = track.title || track.name || '';
  if (artistInput) artistInput.value = track.artist || '';
  sheet.hidden = false;
  enterSubpage('Переименовать песню');
  pushNativeBack('rename-track', closeRenameTrackSheet);
  document.body.classList.add('rename-track-open');
  syncRenameVisualViewport();
  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

function closeRenameTrackSheet() {
  removeNativeBack('rename-track');
  const sheet = document.getElementById('renameTrackSheet');
  if (sheet) {
    sheet.hidden = true;
    sheet.style.removeProperty('--rename-vv-height');
    sheet.style.removeProperty('--rename-vv-offset-top');
  }
  document.body.classList.remove('rename-track-open');
  exitSubpage();
  renameTrackId = '';
}

async function saveTrackRename(trackId, title, artist) {
  const track = getTrack(trackId);
  const nextTitle = String(title || '').trim().slice(0, 180);
  const nextArtist = String(artist || '').trim().slice(0, 180);
  if (!track || !nextTitle) {
    showToast('Название не может быть пустым');
    return;
  }
  track.title = nextTitle;
  track.artist = nextArtist;
  try {
    await db.put(STORE_TRACKS, track);
  } catch (_) {
    showToast('Не удалось сохранить название и исполнителя');
    return;
  }
  closeRenameTrackSheet();
  renderLibrary();
  if (state.currentId === track.id) renderPlayer(track);
  showToast('Название и исполнитель сохранены');
}

function bindEvents() {
  document.querySelectorAll('[data-tab-target]').forEach((button) => {
    button.addEventListener('click', () => setActiveTab(button.dataset.tabTarget));
  });

  const homeRefreshBtn = document.getElementById('homeRefreshBtn');
  if (homeRefreshBtn) {
    homeRefreshBtn.addEventListener('click', () => {
      void loadHomeRecommendations({ force: true });
    });
  }

  const secondChanceOpenButton = document.getElementById('secondChanceOpen');
  const secondChanceCloseButton = document.getElementById('secondChanceClose');
  const secondChanceKeepButton = document.getElementById('secondChanceKeep');
  const secondChanceDeleteButton = document.getElementById('secondChanceDelete');
  const secondChanceDoneButton = document.getElementById('secondChanceDone');
  const secondChancePlayButton = document.getElementById('secondChancePlay');
  const secondChanceOverlay = document.getElementById('secondChance');
  if (secondChanceOpenButton) secondChanceOpenButton.addEventListener('click', () => { void openSecondChance(); });
  if (secondChanceCloseButton) secondChanceCloseButton.addEventListener('click', closeSecondChance);
  if (secondChanceKeepButton) secondChanceKeepButton.addEventListener('click', () => { void decideSecondChance('keep'); });
  if (secondChanceDeleteButton) secondChanceDeleteButton.addEventListener('click', () => { void decideSecondChance('delete'); });
  if (secondChanceDoneButton) secondChanceDoneButton.addEventListener('click', closeSecondChance);
  if (secondChancePlayButton) secondChancePlayButton.addEventListener('click', togglePlay);
  if (secondChanceOverlay) secondChanceOverlay.addEventListener('click', (event) => {
    if (event.target === secondChanceOverlay) closeSecondChance();
  });
  bindSecondChanceCard();

  const homeFeed = document.getElementById('homeFeed');
  if (homeFeed) {
    homeFeed.addEventListener('click', (event) => {
      const recButton = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('button[data-rec-item-id]')
        : null;
      if (recButton && homeFeed.contains(recButton)) {
        const recItemId = recButton.dataset.recItemId;
        const recItem = homeRecommendationsState.renderedTracks.find((track) => (track.id || '') === recItemId);
        if (recItem) {
          if (recButton.classList.contains('primary')) {
            void playRecommendationItem(recItem, recButton);
          } else {
            void addRecommendationItem(recItem, recButton);
          }
          return;
        }
      }

      const button = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('button[data-home-action]')
        : null;
      if (!button || !homeFeed.contains(button)) return;
      const trackIndex = Number(button.dataset.trackIndex);
      const track = Number.isInteger(trackIndex) && trackIndex >= 0
        ? homeRecommendationsState.renderedTracks[trackIndex]
        : null;
      if (!track) return;
      if (button.dataset.homeAction === 'play') {
        void playHomeRecommendation(track, button);
      } else if (button.dataset.homeAction === 'add') {
        void addHomeRecommendation(track, button);
      }
    });
  }

  const songsEntry = document.getElementById('songsEntry');
  const songsBack = document.getElementById('songsBack');
  if (songsEntry) songsEntry.addEventListener('click', () => {
    libraryView = 'songs';
    renderLibrary();
    enterSubpage('Песни');
    pushNativeBack('library-songs', () => {
      libraryView = 'overview';
      renderLibrary();
      exitSubpage();
    });
  });
  if (songsBack) songsBack.addEventListener('click', () => {
    removeNativeBack('library-songs');
    libraryView = 'overview';
    renderLibrary();
    exitSubpage();
  });

  const quickSongs = document.getElementById('quickSongs');
  if (quickSongs) quickSongs.addEventListener('click', (event) => {
    const card = event.target.closest('.quick-track');
    if (!card) return;
    const id = card.dataset.id;
    if (id === state.currentId) togglePlay();
    else playById(id, { rebuildQueue: true });
  });

  addBtn.addEventListener('click', pickFiles);
  addBtn2.addEventListener('click', pickFiles);

  fileInput.addEventListener('change', () => {
    // Копируем список до сброса value: FileList живой и очищается вместе с input
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (files.length) importFiles(files);
  });

  uniSheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeUni();
  });
  uniGo.addEventListener('click', () => startUniSearch(uniInput.value));
  uniInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') startUniSearch(uniInput.value);
  });
  uniList.addEventListener('click', (event) => {
    const filterBtn = event.target.closest('.uni-artist-filter');
    if (!filterBtn) return;
    toggleUniArtistFilter(filterBtn.dataset.artist, filterBtn);
  });
  if (uniRetry) {
    uniRetry.addEventListener('click', () => {
      if (UNI_SESSION) void loadNextUniBatch(UNI_SESSION);
    });
  }

  list.addEventListener('click', (event) => {
    const item = event.target.closest('.track');
    if (!item) return;
    const id = item.dataset.id;
    if (renameLongPressTimer) {
      clearTimeout(renameLongPressTimer);
      renameLongPressTimer = null;
    }
    if (renameSuppressClick) {
      renameSuppressClick = false;
      event.preventDefault();
      return;
    }
    if (id === state.currentId) {
      togglePlay();
    } else {
      playById(id, { rebuildQueue: true });
    }
  });

  list.addEventListener('pointerdown', (event) => {
    const item = event.target.closest('.track');
    if (!item || event.pointerType === 'mouse' && event.button !== 0) return;
    const id = item.dataset.id;
    if (renameLongPressTimer) clearTimeout(renameLongPressTimer);
    renameLongPressTimer = setTimeout(() => {
      renameLongPressTimer = null;
      renameSuppressClick = true;
      openRenameTrackSheet(id);
    }, 600);
  }, { passive: true });

  list.addEventListener('pointermove', (event) => {
    if (!renameLongPressTimer) return;
    clearTimeout(renameLongPressTimer);
    renameLongPressTimer = null;
  }, { passive: true });

  list.addEventListener('pointerup', () => {
    if (renameLongPressTimer) {
      clearTimeout(renameLongPressTimer);
      renameLongPressTimer = null;
    }
  }, { passive: true });

  list.addEventListener('pointercancel', () => {
    if (renameLongPressTimer) {
      clearTimeout(renameLongPressTimer);
      renameLongPressTimer = null;
    }
  }, { passive: true });

  list.addEventListener('contextmenu', (event) => {
    const item = event.target.closest('.track');
    if (!item) return;
    event.preventDefault();
    openRenameTrackSheet(item.dataset.id);
  });

  playBtn.addEventListener('click', togglePlay);
  npPlay.addEventListener('click', togglePlay);
  nextBtn.addEventListener('click', playNext);
  npNext.addEventListener('click', playNext);
  npPrev.addEventListener('click', playPrevious);
  npShuffle.addEventListener('click', toggleShuffle);
  npRepeat.addEventListener('click', cycleRepeat);
  npClose.addEventListener('click', closeNowPlaying);
  npDelete.addEventListener('click', handlePlayerAction);
  if (npLyrics) npLyrics.addEventListener('click', openLyricsSheet);
  if (lyricsClose) lyricsClose.addEventListener('click', closeLyricsSheet);
  if (lyricsBody) {
    const handleLyricsClick = (event) => {
      const line = event.target.closest('.lyric-line');
      if (!line || !lyricsState.synced) return;
      const time = Number(line.dataset.time);
      if (!Number.isFinite(time)) return;
      audio.currentTime = Math.max(0, time);
      lyricsState.manualScrollUntil = 0;
      syncLyricsToTime(audio.currentTime, { force: true });
    };
    const suspendLyricsAutoScroll = () => {
      lyricsState.manualScrollUntil = Date.now() + 3500;
    };
    lyricsBody.addEventListener('click', handleLyricsClick);
    lyricsBody.addEventListener('wheel', suspendLyricsAutoScroll, { passive: true });
    lyricsBody.addEventListener('touchstart', suspendLyricsAutoScroll, { passive: true });
  }
  if (npInlineBody) {
    npInlineBody.addEventListener('click', (event) => {
      const line = event.target.closest('.lyric-line');
      if (!line || !lyricsState.synced) return;
      const time = Number(line.dataset.time);
      if (!Number.isFinite(time)) return;
      audio.currentTime = Math.max(0, time);
      lyricsState.manualScrollUntil = 0;
      syncLyricsToTime(audio.currentTime, { force: true });
    });
    npInlineBody.addEventListener('wheel', () => {
      lyricsState.manualScrollUntil = Date.now() + 3500;
    }, { passive: true });
    npInlineBody.addEventListener('touchstart', () => {
      lyricsState.manualScrollUntil = Date.now() + 3500;
    }, { passive: true });
    npInlineBody.addEventListener('scroll', () => {
      updateInlineLyricsEdgeFade();
    }, { passive: true });
  }

  miniPlayer.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    openNowPlaying();
  });

  let npSwipeStart = null;
  nowPlaying.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target;
    if (target.closest('.np-inline-body, .np-inline-source-wrap, .np-progress, .np-art, .np-art-wrap, button, input')) return;
    const rect = nowPlaying.getBoundingClientRect();
    if (event.clientY - rect.top > Math.max(180, rect.height * 0.28)) return;
    npSwipeStart = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      offsetY: 0,
      valid: true,
      thresholdReached: false,
      velocityY: 0,
      lastY: event.clientY,
      lastAt: event.timeStamp,
    };
    try { nowPlaying.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
  }, { passive: true });
  nowPlaying.addEventListener('pointermove', (event) => {
    if (!npSwipeStart || event.pointerId !== npSwipeStart.id || !npSwipeStart.valid) return;
    const dy = event.clientY - npSwipeStart.y;
    const dx = event.clientX - npSwipeStart.x;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 0.8) {
      npSwipeStart.valid = false;
      snapNowPlayingBack();
      return;
    }
    playerMotion.sampleSwipeVelocity(npSwipeStart, event.clientY, event.timeStamp);
    if (dy < 4) return;
    event.preventDefault();
    npSwipeStart.offsetY = Math.max(0, dy);
    nowPlaying.classList.remove('np-snap-back', 'np-closing');
    nowPlaying.classList.add('np-dragging');
    nowPlaying.style.transform = `translate3d(0, ${Math.round(dy)}px, 0)`;

    const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (dy >= viewportHeight * playerMotion.SWIPE_MIDPOINT_RATIO) npSwipeStart.thresholdReached = true;
  }, { passive: false });
  nowPlaying.addEventListener('pointerup', (event) => {
    if (!npSwipeStart || event.pointerId !== npSwipeStart.id) return;
    playerMotion.sampleSwipeVelocity(npSwipeStart, event.clientY, event.timeStamp);
    const dy = event.clientY - npSwipeStart.y;
    const dx = event.clientX - npSwipeStart.x;
    const offsetY = Math.max(0, dy);
    const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const decision = playerMotion.shouldCollapseSwipe({
      offsetY,
      viewportHeight,
      velocityY: npSwipeStart.velocityY,
      thresholdReached: npSwipeStart.thresholdReached,
    });
    const verticalSwipe = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.25;
    if (npSwipeStart.valid && verticalSwipe && decision.collapse) {
      collapseNowPlayingAnimated(offsetY);
    } else if (npSwipeStart.valid && offsetY > 4) {
      snapNowPlayingBack();
    }
    npSwipeStart = null;
  }, { passive: true });
  nowPlaying.addEventListener('pointercancel', () => {
    npSwipeStart = null;
    snapNowPlayingBack();
  }, { passive: true });
  nowPlaying.addEventListener('lostpointercapture', () => {
    if (!npSwipeStart) return;
    npSwipeStart = null;
    snapNowPlayingBack();
  }, { passive: true });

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
    syncLyricsToTime(position);
  });
  npSeek.addEventListener('change', stopSeeking);
  npSeek.addEventListener('pointerup', stopSeeking);

  audio.addEventListener('play', () => {
    startListenSession();
    setPlayingUI(true);
  });
  audio.addEventListener('pause', () => {
    flushListenSession();
    setPlayingUI(false);
  });
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('loadedmetadata', onLoadedMetadata);
  audio.addEventListener('timeupdate', onTimeUpdate);
  audio.addEventListener('seeking', rebaseListenProgress);
  audio.addEventListener('seeked', rebaseListenProgress);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') flushListenSession();
    else rebaseListenProgress();
  });
  window.addEventListener('pagehide', () => flushListenSession());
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
    if (secondChanceSession && !secondChanceSession.closed) return;
    const tag = (event.target && event.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target.isContentEditable) return;

    if (event.code === 'Space') {
      event.preventDefault();
      togglePlay();
    } else if (event.key === 'Escape') {
      if ((lyricsSheet && !lyricsSheet.hidden) || (npInlineLyrics && !npInlineLyrics.hidden)) closeLyricsSheet();
      else if (!nowPlaying.hidden) closeNowPlaying();
    }
  });

  document.querySelectorAll('[data-theme-choice]').forEach((button) => {
    button.addEventListener('click', () => applyTheme(button.dataset.themeChoice, { persist: true }));
  });

  const iconSettingBtn = document.getElementById('iconSettingBtn');
  const iconSheet = document.getElementById('iconSheet');
  const iconSheetClose = document.getElementById('iconSheetClose');
  if (iconSettingBtn && iconSheet) {
    iconSettingBtn.addEventListener('click', () => {
      renderIconGrid();
      openSimpleSheet(iconSheet);
    });
  }
  if (iconSheetClose && iconSheet) iconSheetClose.addEventListener('click', () => closeSimpleSheet(iconSheet));
  if (iconSheet) iconSheet.addEventListener('click', (event) => {
    if (event.target === iconSheet) closeSimpleSheet(iconSheet);
  });

  const aboutBtn = document.getElementById('aboutBtn');
  const aboutSheet = document.getElementById('aboutSheet');
  const aboutClose = document.getElementById('aboutClose');
  if (aboutBtn && aboutSheet) {
    aboutBtn.addEventListener('click', () => {
      updateAboutInfo();
      openSimpleSheet(aboutSheet);
    });
  }
  if (aboutClose && aboutSheet) aboutClose.addEventListener('click', () => closeSimpleSheet(aboutSheet));
  if (aboutSheet) aboutSheet.addEventListener('click', (event) => {
    if (event.target === aboutSheet) closeSimpleSheet(aboutSheet);
  });

  const lyricsAutoLoadRow = document.getElementById('lyricsAutoLoadRow');
  if (lyricsAutoLoadRow) {
    lyricsAutoLoadRow.setAttribute('aria-checked', getLyricsAutoLoad() ? 'true' : 'false');
    lyricsAutoLoadRow.addEventListener('click', () => {
      const enabled = lyricsAutoLoadRow.getAttribute('aria-checked') !== 'true';
      setLyricsAutoLoad(enabled);
      lyricsAutoLoadRow.setAttribute('aria-checked', enabled ? 'true' : 'false');
      showToast(enabled ? 'Автозагрузка текстов включена' : 'Автозагрузка текстов выключена');
    });
  }

  const cacheSettingBtn = document.getElementById('cacheSettingBtn');
  const cacheSheet = document.getElementById('cacheSheet');
  const cacheSheetClose = document.getElementById('cacheSheetClose');
  if (cacheSettingBtn && cacheSheet) {
    cacheSettingBtn.addEventListener('click', () => {
      void refreshCacheSheet();
      openSimpleSheet(cacheSheet);
    });
  }
  if (cacheSheetClose && cacheSheet) cacheSheetClose.addEventListener('click', () => closeSimpleSheet(cacheSheet));
  if (cacheSheet) cacheSheet.addEventListener('click', (event) => {
    if (event.target === cacheSheet) closeSimpleSheet(cacheSheet);
  });
  const clearCoverCacheBtn = document.getElementById('clearCoverCacheBtn');
  const clearLyricsCacheBtn = document.getElementById('clearLyricsCacheBtn');
  const clearLibraryBtn = document.getElementById('clearLibraryBtn');
  if (clearCoverCacheBtn) clearCoverCacheBtn.addEventListener('click', () => { void clearTrackCacheField('image', 'загруженные обложки'); });
  if (clearLyricsCacheBtn) clearLyricsCacheBtn.addEventListener('click', () => { void clearTrackCacheField('lyrics', 'тексты песен'); });
  if (clearLibraryBtn) clearLibraryBtn.addEventListener('click', () => { void clearMediaLibrary(); });

  const lyricsSourcesBtn = document.getElementById('lyricsSourcesBtn');
  const lyricsSourcesSheet = document.getElementById('lyricsSourcesSheet');
  const lyricsSourcesClose = document.getElementById('lyricsSourcesClose');
  if (lyricsSourcesBtn && lyricsSourcesSheet) {
    lyricsSourcesBtn.addEventListener('click', () => {
      renderLyricsSourcesSetting();
      openSimpleSheet(lyricsSourcesSheet);
    });
  }
  if (lyricsSourcesClose && lyricsSourcesSheet) {
    lyricsSourcesClose.addEventListener('click', () => closeSimpleSheet(lyricsSourcesSheet));
  }
  if (lyricsSourcesSheet) {
    lyricsSourcesSheet.addEventListener('click', (event) => {
      if (event.target === lyricsSourcesSheet) closeSimpleSheet(lyricsSourcesSheet);
    });
  }
  document.querySelectorAll('[data-lyrics-source]').forEach((row) => {
    row.addEventListener('click', () => toggleLyricsSource(row.dataset.lyricsSource));
  });
  if (npInlineSource && npInlineSourcePicker) {
    npInlineSource.addEventListener('click', (event) => {
      event.stopPropagation();
      renderInlineLyricsSourcePicker();
      npInlineSourcePicker.hidden = !npInlineSourcePicker.hidden;
    });
    document.addEventListener('pointerdown', (event) => {
      if (!npInlineSourcePicker.hidden && !event.target.closest('.np-inline-source-wrap')) {
        npInlineSourcePicker.hidden = true;
      }
    });
  }

  const coverArtBtn = document.getElementById('coverArtBtn');
  const coverArtSheet = document.getElementById('coverArtSheet');
  const coverArtClose = document.getElementById('coverArtClose');
  const coverArtFetchBtn = document.getElementById('coverArtFetchBtn');
  const coverAutoLoadRow = document.getElementById('coverAutoLoadRow');
  const renameTrackSheet = document.getElementById('renameTrackSheet');
  const renameTrackClose = document.getElementById('renameTrackClose');
  const renameTrackCancel = document.getElementById('renameTrackCancel');
  const renameTrackForm = document.getElementById('renameTrackForm');
  const renameTrackInput = document.getElementById('renameTrackInput');
  const renameTrackArtistInput = document.getElementById('renameTrackArtistInput');
  const lyricsFetchBtn = document.getElementById('lyricsFetchBtn');
  if (lyricsFetchBtn) {
    lyricsFetchBtn.addEventListener('click', () => { void fetchLyricsAll(); });
  }
  if (coverArtBtn && coverArtSheet) {
    coverArtBtn.addEventListener('click', () => {
      renderCoverArtSetting();
      openSimpleSheet(coverArtSheet);
    });
  }
  if (coverArtClose && coverArtSheet) {
    coverArtClose.addEventListener('click', () => closeSimpleSheet(coverArtSheet));
  }
  if (coverArtSheet) {
    coverArtSheet.addEventListener('click', (event) => {
      if (event.target === coverArtSheet) closeSimpleSheet(coverArtSheet);
    });
  }
  document.querySelectorAll('[data-cover-source]').forEach((row) => {
    row.addEventListener('click', () => toggleCoverSource(row.dataset.coverSource));
  });

  if (coverAutoLoadRow) {
    coverAutoLoadRow.setAttribute('aria-checked', getCoverAutoLoad() ? 'true' : 'false');
    coverAutoLoadRow.addEventListener('click', () => {
      const enabled = coverAutoLoadRow.getAttribute('aria-checked') !== 'true';
      setCoverAutoLoad(enabled);
      coverAutoLoadRow.setAttribute('aria-checked', enabled ? 'true' : 'false');
      showToast(enabled ? 'Автозагрузка обложек включена' : 'Автозагрузка обложек выключена');
    });
  }

  if (renameTrackClose && renameTrackSheet) renameTrackClose.addEventListener('click', closeRenameTrackSheet);
  if (renameTrackCancel) renameTrackCancel.addEventListener('click', closeRenameTrackSheet);
  if (renameTrackSheet) {
    renameTrackSheet.addEventListener('click', (event) => {
      if (event.target === renameTrackSheet) closeRenameTrackSheet();
    });
  }
  if (renameTrackForm && renameTrackInput) {
    renameTrackForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (renameTrackId) void saveTrackRename(renameTrackId, renameTrackInput.value, renameTrackArtistInput?.value);
    });
  }

  if (npArt) {
    npArt.addEventListener('click', (event) => {
      event.stopPropagation();
      void openPlayerCoverPicker();
    });
  }
  document.addEventListener('click', (event) => {
    const picker = document.getElementById('npArtPicker');
    if (picker && !picker.hidden && !picker.contains(event.target) && event.target !== npArt) {
      picker.hidden = true;
    }
  });

  if (coverArtFetchBtn) {
    coverArtFetchBtn.addEventListener('click', () => { void fetchCoverArtAll(); });
  }

  const folderSettingBtn = document.getElementById('folderSettingBtn');
  const folderRescanBtn = document.getElementById('folderRescanBtn');
  const folderClearBtn = document.getElementById('folderClearBtn');
  const folderInput = document.getElementById('folderInput');
  if (folderSettingBtn) folderSettingBtn.addEventListener('click', () => { void pickAudioFolder(); });
  if (folderRescanBtn) {
    folderRescanBtn.addEventListener('click', async () => {
      if (!audioFolderHandle) {
        await pickAudioFolder();
        return;
      }
      await scanAudioFolder({ silent: false });
    });
  }
  if (folderClearBtn) {
    folderClearBtn.addEventListener('click', async () => {
      await clearFolderHandle();
      await renderFolderSetting();
      showToast('Папка отвязана');
    });
  }
  if (folderInput) folderInput.addEventListener('change', handleFolderInputChange);

  document.addEventListener('keydown', (event) => {
    if (secondChanceSession && !secondChanceSession.closed) {
      if (event.key === 'Tab') {
        const overlay = document.getElementById('secondChance');
        const focusable = [...overlay.querySelectorAll('button:not([disabled]):not([hidden]), [tabindex="0"]')]
          .filter((element) => !element.closest('[hidden]'));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        void decideSecondChance(event.key === 'ArrowRight' ? 'keep' : 'delete');
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        popNativeBack();
        return;
      }
    }
    if (event.key !== 'Escape') return;
    if (popNativeBack()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (iconSheet && !iconSheet.hidden) closeSimpleSheet(iconSheet);
    if (aboutSheet && !aboutSheet.hidden) closeSimpleSheet(aboutSheet);
    if (cacheSheet && !cacheSheet.hidden) closeSimpleSheet(cacheSheet);
    if (lyricsSourcesSheet && !lyricsSourcesSheet.hidden) closeSimpleSheet(lyricsSourcesSheet);
    if (coverArtSheet && !coverArtSheet.hidden) closeSimpleSheet(coverArtSheet);
    const renameTrackSheet = document.getElementById('renameTrackSheet');
    if (renameTrackSheet && !renameTrackSheet.hidden) closeRenameTrackSheet();
  });

  setActiveTab('library');
  window.addEventListener('popstate', () => {
    popNativeBack();
  });
  window.addEventListener('resize', () => {
    const active = document.querySelector('[data-tab-target].active');
    if (active) syncBottomNavSelection(active.dataset.tabTarget);
  }, { passive: true });

  if ('serviceWorker' in navigator) {
    const swWasControlled = Boolean(navigator.serviceWorker.controller);
    let swReloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!swWasControlled || swReloading) return;
      swReloading = true;
      window.location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then((registration) => registration.update())
        .catch((error) => console.error('Не удалось зарегистрировать service worker', error));
    });
  }

  /* ---------- Свайп справа налево для удаления трека ---------- */

  const SWIPE_EDGE_PX = 34;
  const SWIPE_DELETE_PX = 70;
  let touchStartX = 0;
  let touchStartY = 0;
  let swipeTrackItem = null;
  let swipeIndicator = null;
  let swipeMaxDelta = 0;
  let swipeActive = false;

  function ensureSwipeIndicator() {
    if (swipeIndicator) return swipeIndicator;
    swipeIndicator = document.createElement('div');
    swipeIndicator.className = 'swipe-delete-indicator';
    swipeIndicator.setAttribute('aria-hidden', 'true');
    swipeIndicator.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
    swipeIndicator.style.display = 'none';
    document.body.appendChild(swipeIndicator);
    return swipeIndicator;
  }

  function hideSwipeIndicator(animated = true) {
    if (!swipeIndicator) return;
    swipeIndicator.style.transition = animated ? 'opacity 0.15s ease' : 'none';
    swipeIndicator.style.opacity = '0';
    if (animated) {
      setTimeout(() => {
        if (swipeIndicator) swipeIndicator.style.display = 'none';
      }, 150);
    } else {
      swipeIndicator.style.display = 'none';
    }
  }

  function resetSwipeTrack() {
    if (!swipeTrackItem) return;
    swipeTrackItem.style.transition = 'transform 0.2s ease';
    swipeTrackItem.style.transform = 'translateX(0)';
    swipeTrackItem.style.willChange = '';
    swipeTrackItem = null;
    swipeActive = false;
    swipeMaxDelta = 0;
  }

  list.addEventListener('touchstart', (event) => {
    const item = event.target.closest('.track');
    if (!item) return;
    const touch = event.changedTouches[0];
    const rect = item.getBoundingClientRect();
    // Удаление начинается только у правого края строки,
    // чтобы не мешать обычному нажатию по треку.
    if (touch.clientX < rect.right - SWIPE_EDGE_PX) return;
    swipeTrackItem = item;
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    swipeMaxDelta = 0;
    swipeActive = false;
    item.style.transition = 'none';
    item.style.transform = 'translateX(0)';
    item.style.willChange = 'transform';
    ensureSwipeIndicator();
    hideSwipeIndicator(false);
  }, { passive: true });

  list.addEventListener('touchmove', (event) => {
    if (!swipeTrackItem) return;
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - touchStartX;
    const deltaY = touch.clientY - touchStartY;

    if (!swipeActive) {
      if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) return;
      // Вертикальный жест — это скролл, свайп отменяем.
      if (Math.abs(deltaY) > Math.abs(deltaX)) {
        hideSwipeIndicator();
        resetSwipeTrack();
        return;
      }
      swipeActive = true;
    }

    if (deltaX < 0) {
      if (event.cancelable) event.preventDefault();
      const delta = Math.max(deltaX, -120);
      swipeMaxDelta = delta;
      swipeTrackItem.style.transform = `translateX(${delta}px)`;
      const rect = swipeTrackItem.getBoundingClientRect();
      const magnitude = Math.abs(delta);
      swipeIndicator.style.display = 'block';
      swipeIndicator.style.top = `${rect.top}px`;
      swipeIndicator.style.left = `${rect.right - magnitude / 2 - 28}px`;
      swipeIndicator.style.height = `${rect.height}px`;
      swipeIndicator.style.opacity = String(Math.min(1, magnitude / SWIPE_DELETE_PX));
    } else {
      swipeMaxDelta = 0;
      swipeTrackItem.style.transform = 'translateX(0)';
      hideSwipeIndicator(false);
    }
  }, { passive: false });

  function finishSwipe(shouldDelete) {
    if (!swipeTrackItem) return;
    const item = swipeTrackItem;
    const id = item.dataset.id;
    hideSwipeIndicator();
    resetSwipeTrack();
    if (shouldDelete && id) removeTrack(id);
  }

  list.addEventListener('touchend', () => {
    if (!swipeTrackItem) return;
    const shouldDelete = swipeActive && swipeMaxDelta <= -SWIPE_DELETE_PX;
    finishSwipe(shouldDelete);
  });

  list.addEventListener('touchcancel', () => {
    if (!swipeTrackItem) return;
    finishSwipe(false);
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

async function autoLoadLyricsForNewTrack(record) {
  if (!getLyricsAutoLoad() || record?.lyrics || !(record.title || record.name)) return;
  const api = window.NoipaLyrics;
  if (!api) return;
  try {
    const workerBase = await resolveUniWorkerBase();
    const result = await api.fetchLyrics(record, {
      workerBase,
      sources: getEnabledLyricsSources(),
      timeoutMs: api.LYRICS_TIMEOUT_MS,
    });
    if (result) {
      record.lyrics = result;
      await db.put(STORE_TRACKS, record).catch(() => {});
    }
  } catch (_) { /* Автозагрузка не меняет offline-состояние медиатеки. */ }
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
    transaction.oncomplete = () => {
      resolve(record);
      if (!replacingInvalidOutput) {
        void autoLoadLyricsForNewTrack(record);
        void autoLoadCoverForNewTrack(record);
      }
    };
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

/* ================= Любимый трек и «Второй шанс» ================= */

function renderHomeLocalSections() {
  const section = document.getElementById('homeLocal');
  const content = document.getElementById('favoriteContent');
  const secondChanceButton = document.getElementById('secondChanceOpen');
  if (!section || !content || !secondChanceButton) return;
  if (!listeningStatsApi) {
    section.hidden = true;
    return;
  }
  section.hidden = state.tracks.length === 0;
  secondChanceButton.disabled = !state.tracks.length;
  secondChanceButton.setAttribute('aria-disabled', String(!state.tracks.length));
  content.replaceChildren();
  if (!state.tracks.length) return;

  const favorite = listeningStatsApi.getFavoriteTrack(state.tracks, listeningStats);
  if (!favorite) {
    const emptyState = document.createElement('div');
    emptyState.className = 'favorite-empty';
    const label = document.createElement('span');
    label.textContent = IS_RU ? 'Послушайте треки из медиатеки — здесь появится ваш фаворит.' : 'Listen to tracks in your library to find your favorite.';
    const openLibrary = document.createElement('button');
    openLibrary.type = 'button';
    openLibrary.textContent = IS_RU ? 'Медиатека' : 'Library';
    openLibrary.addEventListener('click', () => setActiveTab('library'));
    emptyState.append(label, openLibrary);
    content.appendChild(emptyState);
    return;
  }

  const art = document.createElement('div');
  art.className = 'favorite-art';
  art.setAttribute('aria-hidden', 'true');
  applyArt(art, favorite);

  const meta = document.createElement('div');
  meta.className = 'favorite-meta';
  const title = document.createElement('div');
  title.className = 'favorite-title';
  title.textContent = favorite.title || favorite.name || t('noTitle');
  title.title = title.textContent;
  const artist = document.createElement('div');
  artist.className = 'favorite-artist';
  artist.textContent = favorite.artist || t('artistLabel');
  const listened = listeningStats[favorite.id];
  const context = document.createElement('div');
  context.className = 'favorite-context';
  context.textContent = IS_RU
    ? `${listened.playCount} ${plural(listened.playCount, 'прослушивание', 'прослушивания', 'прослушиваний')} · ${formatDurationStats(listened.listenMs / 1000)}`
    : `${listened.playCount} ${listened.playCount === 1 ? 'play' : 'plays'} · ${formatDurationStats(listened.listenMs / 1000)}`;
  meta.append(title, artist, context);

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'favorite-play';
  play.setAttribute('aria-label', t('ariaPlayTrack', { t: title.textContent }));
  play.innerHTML = '<svg class="icon-play" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M8 5.6a1.2 1.2 0 0 1 1.8-1l9.1 6.4a1.2 1.2 0 0 1 0 2l-9.1 6.4a1.2 1.2 0 0 1-1.8-1z"/></svg><svg class="icon-pause" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.5"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.5"/></svg>';
  const isPlaying = state.currentId === favorite.id && !audio.paused;
  play.classList.toggle('playing', isPlaying);
  play.setAttribute('aria-label', t(isPlaying ? 'ariaPauseTrack' : 'ariaPlayTrack', { t: title.textContent }));
  play.addEventListener('click', () => {
    if (state.currentId === favorite.id) togglePlay();
    else void playById(favorite.id, { rebuildQueue: true });
  });
  content.append(art, meta, play);
}

function secondChanceElements() {
  return {
    overlay: document.getElementById('secondChance'),
    close: document.getElementById('secondChanceClose'),
    progress: document.getElementById('secondChanceProgress'),
    card: document.getElementById('secondChanceCard'),
    art: document.getElementById('secondChanceArt'),
    title: document.getElementById('secondChanceTrackTitle'),
    artist: document.getElementById('secondChanceTrackArtist'),
    context: document.getElementById('secondChanceTrackContext'),
    keepStamp: document.getElementById('secondChanceKeepStamp'),
    deleteStamp: document.getElementById('secondChanceDeleteStamp'),
    play: document.getElementById('secondChancePlay'),
    trackProgress: document.getElementById('secondChanceTrackProgress'),
    progressFill: document.getElementById('secondChanceTrackProgressFill'),
    complete: document.getElementById('secondChanceComplete'),
    summary: document.getElementById('secondChanceSummary'),
    hint: document.getElementById('secondChanceHint'),
    actions: document.getElementById('secondChanceActions'),
    keep: document.getElementById('secondChanceKeep'),
    delete: document.getElementById('secondChanceDelete'),
    done: document.getElementById('secondChanceDone'),
  };
}

function setSecondChanceBusy(busy) {
  const elements = secondChanceElements();
  if (elements.keep) elements.keep.disabled = busy;
  if (elements.delete) elements.delete.disabled = busy;
  if (elements.play) elements.play.disabled = busy;
  if (elements.card) elements.card.classList.toggle('busy', busy);
}

function updateSecondChancePlayback() {
  const elements = secondChanceElements();
  const session = secondChanceSession;
  const playing = Boolean(session && session.currentId === state.currentId && !audio.paused);
  if (elements.play) {
    elements.play.classList.toggle('playing', playing);
    elements.play.setAttribute('aria-label', playing ? t('pause') : t('play'));
  }
  if (elements.trackProgress && elements.progressFill) {
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const position = session && session.currentId === state.currentId ? Number(audio.currentTime) || 0 : 0;
    const ratio = duration ? Math.min(1, Math.max(0, position / duration)) : 0;
    elements.progressFill.style.width = `${ratio * 100}%`;
    elements.trackProgress.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  }
}

function renderSecondChanceCurrent() {
  const session = secondChanceSession;
  const elements = secondChanceElements();
  if (!session || !elements.overlay) return;
  const track = session.currentId ? getTrack(session.currentId) : null;
  const hasTrack = Boolean(track);
  const complete = !hasTrack;
  elements.card.hidden = complete;
  elements.complete.hidden = !complete;
  elements.actions.hidden = complete;
  elements.done.hidden = !complete;
  elements.hint.hidden = complete;
  if (complete) {
    elements.progress.textContent = IS_RU ? 'Подборка завершена' : 'Review complete';
    elements.summary.textContent = IS_RU
      ? `Оставлено: ${session.keptCount} · Удалено: ${session.deletedCount}`
      : `Kept: ${session.keptCount} · Deleted: ${session.deletedCount}`;
    return;
  }

  session.currentId = track.id;
  elements.progress.textContent = IS_RU
    ? `Песня ${session.total - session.queue.length + 1} из ${session.total} · осталось ${session.queue.length}`
    : `Track ${session.total - session.queue.length + 1} of ${session.total} · ${session.queue.length} left`;
  elements.title.textContent = track.title || track.name || t('noTitle');
  elements.artist.textContent = track.artist || t('artistLabel');
  applyArt(elements.art, track);
  const entry = listeningStats[track.id];
  if (!entry || (!entry.playCount && !entry.listenMs)) {
    elements.context.textContent = IS_RU ? 'Ещё не слушали' : 'Not listened yet';
  } else if (!entry.playCount) {
    elements.context.textContent = IS_RU ? 'Почти не слушали' : 'Barely listened';
  } else {
    elements.context.textContent = IS_RU
      ? `Прослушиваний: ${entry.playCount} · ${formatDurationStats(entry.listenMs / 1000)}`
      : `Plays: ${entry.playCount} · ${formatDurationStats(entry.listenMs / 1000)}`;
  }
  elements.card.classList.remove('dragging', 'fly-left', 'fly-right', 'busy');
  elements.card.style.setProperty('--card-dx', '0px');
  elements.card.style.setProperty('--card-rotation', '0deg');
  elements.keepStamp.style.opacity = '0';
  elements.deleteStamp.style.opacity = '0';
  elements.progressFill.style.width = '0%';
  elements.actions.querySelectorAll('button').forEach((button) => { button.disabled = false; });
  updateSecondChancePlayback();
}

async function openSecondChance() {
  if (!listeningStatsApi || !state.tracks.length || secondChanceSession) return;
  const elements = secondChanceElements();
  if (!elements.overlay) return;
  secondChanceOpener = document.activeElement;
  const queue = listeningStatsApi.rankSecondChance(state.tracks, listeningStats).map((track) => track.id);
  secondChanceSession = {
    queue,
    total: queue.length,
    keptCount: 0,
    deletedCount: 0,
    currentId: queue[0] || null,
    busy: false,
    closed: false,
  };
  elements.overlay.hidden = false;
  document.body.classList.add('sc-open');
  renderSecondChanceCurrent();
  pushNativeBack('second-chance', closeSecondChance);
  requestAnimationFrame(() => elements.close.focus());
  if (secondChanceSession.currentId) {
    state.queue = [secondChanceSession.currentId];
    void playById(secondChanceSession.currentId, { autoplay: true });
  }
}

function closeSecondChance() {
  const elements = secondChanceElements();
  const session = secondChanceSession;
  if (!session) return;
  session.closed = true;
  secondChanceSession = null;
  removeNativeBack('second-chance');
  if (elements.overlay) elements.overlay.hidden = true;
  document.body.classList.remove('sc-open');
  if (state.currentId && getTrack(state.currentId)) buildQueue(state.currentId);
  else state.queue = [];
  const focusTarget = secondChanceOpener;
  secondChanceOpener = null;
  if (focusTarget && typeof focusTarget.focus === 'function' && focusTarget.isConnected) focusTarget.focus();
}

function advanceSecondChance(session) {
  if (secondChanceSession !== session || session.closed) return;
  session.queue.shift();
  session.currentId = session.queue[0] || null;
  setSecondChanceBusy(false);
  renderSecondChanceCurrent();
  if (session.currentId) {
    state.queue = [session.currentId];
    void playById(session.currentId, { autoplay: true });
  }
}

async function decideSecondChance(decision, { swipe = false } = {}) {
  const session = secondChanceSession;
  const elements = secondChanceElements();
  if (!session || session.busy || !session.currentId) return;
  const trackId = session.currentId;
  const action = decision === 'keep' ? 'keep' : decision === 'delete' ? 'delete' : null;
  if (!action) return;
  session.busy = true;
  setSecondChanceBusy(true);

  if (swipe) {
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      elements.card.classList.add(action === 'keep' ? 'fly-right' : 'fly-left');
      await new Promise((resolve) => window.setTimeout(resolve, 225));
    }
  }

  if (action === 'keep') {
    listeningStats = listeningStatsApi.markReviewed(listeningStats, trackId, Date.now());
    persistListeningStats();
    session.keptCount += 1;
    renderHomeLocalSections();
  } else {
    const removed = await removeTrack(trackId, { skipConfirm: true });
    if (!removed) {
      session.busy = false;
      setSecondChanceBusy(false);
      elements.card.classList.remove('fly-left', 'fly-right');
      elements.card.style.setProperty('--card-dx', '0px');
      elements.card.style.setProperty('--card-rotation', '0deg');
      elements.deleteStamp.style.opacity = '0';
      showToast(t('removeError'));
      return;
    }
    session.deletedCount += 1;
  }

  session.busy = false;
  if (secondChanceSession === session && !session.closed) advanceSecondChance(session);
}

function bindSecondChanceCard() {
  const elements = secondChanceElements();
  const card = elements.card;
  if (!card) return;
  let gesture = null;
  card.addEventListener('pointerdown', (event) => {
    if (!secondChanceSession || secondChanceSession.busy || event.target.closest('button')) return;
    gesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, dx: 0, horizontal: false };
    card.setPointerCapture(event.pointerId);
  });
  card.addEventListener('pointermove', (event) => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.horizontal) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { gesture = null; return; }
      gesture.horizontal = true;
      card.classList.add('dragging');
    }
    event.preventDefault();
    gesture.dx = dx;
    const limit = Math.max(1, card.getBoundingClientRect().width * 0.45);
    card.style.setProperty('--card-dx', `${dx}px`);
    card.style.setProperty('--card-rotation', `${Math.max(-15, Math.min(15, dx / 22))}deg`);
    elements.keepStamp.style.opacity = String(Math.min(1, Math.max(0, dx / limit)));
    elements.deleteStamp.style.opacity = String(Math.min(1, Math.max(0, -dx / limit)));
  });
  const finish = (event) => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = gesture.dx;
    const horizontal = gesture.horizontal;
    gesture = null;
    card.classList.remove('dragging');
    if (horizontal) {
      const threshold = Math.min(112, Math.max(76, card.getBoundingClientRect().width * 0.26));
      const decision = listeningStatsApi.resolveSwipe(dx, threshold);
      if (decision) {
        void decideSecondChance(decision, { swipe: true });
        return;
      }
    }
    card.style.setProperty('--card-dx', '0px');
    card.style.setProperty('--card-rotation', '0deg');
    elements.keepStamp.style.opacity = '0';
    elements.deleteStamp.style.opacity = '0';
  };
  card.addEventListener('pointerup', finish);
  const cancelGesture = (event) => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gesture = null;
    card.classList.remove('dragging');
    card.style.setProperty('--card-dx', '0px');
    card.style.setProperty('--card-rotation', '0deg');
    elements.keepStamp.style.opacity = '0';
    elements.deleteStamp.style.opacity = '0';
  };
  card.addEventListener('pointercancel', cancelGesture);
  card.addEventListener('lostpointercapture', cancelGesture);
}

/* ================= Рекомендации на главной ================= */

const homeTabEl = document.getElementById('homeTab');
const homePageEl = document.getElementById('homePage');
const homeFeedEl = document.getElementById('homeFeed');
const homeStateEl = document.getElementById('homeState');
const homeNoticeEl = document.getElementById('homeNotice');
const homeRefreshBtnEl = document.getElementById('homeRefreshBtn');

const homeRecommendationsState = {
  feed: null,
  loading: false,
  requestId: 0,
  controller: null,
  addingIds: new Set(),
  playingIds: new Set(),
  renderedTracks: [],
};

function getHomeRecommendationsApi() {
  return globalThis.NoipaRecommendations || null;
}

function getHomeCacheStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

function isHomeTabActive() {
  return Boolean(homeTabEl && homePageEl && !homeTabEl.hidden);
}

function isFreshHomeFeed(feed, api) {
  if (!feed || !api) return false;
  const timestamp = Number(feed.generatedAt);
  if (!Number.isFinite(timestamp)) return false;
  const now = Date.now();
  const ttl = Number(api.CACHE_TTL_MS) || 24 * 60 * 60 * 1000;
  return timestamp <= now + 5 * 60 * 1000 && now - timestamp <= ttl;
}

function setHomeRefreshBusy(busy) {
  const active = Boolean(busy);
  if (homeRefreshBtnEl) {
    homeRefreshBtnEl.disabled = active;
    homeRefreshBtnEl.classList.toggle('loading', active);
    homeRefreshBtnEl.setAttribute('aria-busy', active ? 'true' : 'false');
  }
  if (homePageEl) homePageEl.setAttribute('aria-busy', active ? 'true' : 'false');
}

function setHomeNotice(message, isError = false) {
  if (!homeNoticeEl) return;
  homeNoticeEl.hidden = !message;
  homeNoticeEl.classList.toggle('error', Boolean(isError));
  homeNoticeEl.textContent = message || '';
}

function renderHomeState({ title, text, actionLabel, onAction }) {
  if (!homeFeedEl || !homeStateEl) return;
  homeRecommendationsState.renderedTracks = [];
  homeFeedEl.replaceChildren();
  homeFeedEl.hidden = true;
  homeStateEl.replaceChildren();
  homeStateEl.hidden = false;

  const heading = document.createElement('h3');
  heading.textContent = title;
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  homeStateEl.append(heading, paragraph);

  if (actionLabel && typeof onAction === 'function') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'primary-btn home-state-btn';
    button.textContent = actionLabel;
    button.addEventListener('click', onAction);
    homeStateEl.appendChild(button);
  }
}

function renderHomeLoadingSkeleton() {
  if (!homeFeedEl || !homeStateEl) return;
  homeRecommendationsState.renderedTracks = [];
  setHomeNotice('');
  homeStateEl.replaceChildren();
  homeStateEl.hidden = true;
  homeFeedEl.hidden = false;
  homeFeedEl.setAttribute('aria-busy', 'true');

  const fragment = document.createDocumentFragment();
  for (let shelfIndex = 0; shelfIndex < 2; shelfIndex += 1) {
    const section = document.createElement('section');
    section.className = 'home-shelf home-skeleton';
    section.setAttribute('aria-hidden', 'true');

    const heading = document.createElement('div');
    heading.className = 'home-skeleton-block home-skeleton-heading';

    const trackRow = document.createElement('div');
    trackRow.className = 'home-shelf-track';
    for (let cardIndex = 0; cardIndex < 3; cardIndex += 1) {
      const card = document.createElement('div');
      card.className = 'home-card';
      const art = document.createElement('div');
      art.className = 'home-card-art home-skeleton-block';
      const lineOne = document.createElement('div');
      lineOne.className = 'home-skeleton-block home-skeleton-line';
      const lineTwo = document.createElement('div');
      lineTwo.className = 'home-skeleton-block home-skeleton-line short';
      card.append(art, lineOne, lineTwo);
      trackRow.appendChild(card);
    }
    section.append(heading, trackRow);
    fragment.appendChild(section);
  }
  homeFeedEl.replaceChildren(fragment);
  setHomeRefreshBusy(true);
}

function renderHomeRefreshInPlace() {
  if (!homeFeedEl || !homeStateEl) return false;
  if (homeFeedEl.hidden || homeStateEl.hidden === false || !homeFeedEl.childNodes.length) return false;
  setHomeNotice(IS_RU ? 'Обновляем подборку…' : 'Refreshing your selection…');
  homeFeedEl.setAttribute('aria-busy', 'true');
  setHomeRefreshBusy(true);
  return true;
}

function createHomeRecommendationCard(track, trackIndex) {
  const api = getHomeRecommendationsApi();
  const card = document.createElement('article');
  card.className = 'home-card';
  card.setAttribute('role', 'listitem');

  const art = document.createElement('div');
  art.className = 'home-card-art';
  if (api && typeof api.safeImageUrl === 'function') {
    const imageUrl = api.safeImageUrl(track.image || track.thumbnail);
    if (imageUrl) {
      const image = document.createElement('img');
      image.loading = 'lazy';
      image.decoding = 'async';
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      image.src = imageUrl;
      image.addEventListener('error', () => image.remove(), { once: true });
      art.appendChild(image);
    }
  } else if (track.image) {
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.src = track.image;
    image.addEventListener('error', () => image.remove(), { once: true });
    art.appendChild(image);
  }

  const title = document.createElement('div');
  title.className = 'home-card-title';
  title.textContent = track.title;
  title.title = track.title;

  const artist = document.createElement('div');
  artist.className = 'home-card-artist';
  artist.textContent = track.artist;
  artist.title = track.artist;

  const metaParts = [];
  if (track.version) metaParts.push(track.version);
  const quality = Number(track.qualityKbps) || Number(track.bitrate) || 0;
  if (quality > 0) metaParts.push(`${quality} kbps`);
  const duration = Number(track.duration) || 0;
  if (duration > 0) metaParts.push(formatTime(duration));

  const actions = document.createElement('div');
  actions.className = 'home-card-actions';

  const playButton = document.createElement('button');
  playButton.type = 'button';
  playButton.className = 'home-card-btn primary';
  playButton.textContent = IS_RU ? 'Слушать' : 'Play';
  playButton.setAttribute('aria-label', IS_RU ? `Слушать ${track.title}` : `Play ${track.title}`);
  playButton.dataset.homeAction = 'play';
  playButton.dataset.trackIndex = String(trackIndex);

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'home-card-btn secondary';
  if (homeRecommendationsState.addingIds.has(track.id)) {
    addButton.disabled = true;
    addButton.textContent = '…';
  } else {
    addButton.textContent = IS_RU ? 'В медиатеку' : 'Add';
  }
  addButton.setAttribute('aria-label', IS_RU ? `Добавить ${track.title} в медиатеку` : `Add ${track.title} to library`);
  addButton.dataset.homeAction = 'add';
  addButton.dataset.trackIndex = String(trackIndex);
  actions.append(playButton, addButton);

  card.append(art, title, artist);
  if (metaParts.length) {
    const meta = document.createElement('div');
    meta.className = 'home-card-meta';
    meta.textContent = metaParts.join(' · ');
    card.appendChild(meta);
  }
  card.appendChild(actions);
  return card;
}

function renderHomeRecommendationsFeed(feed, options = {}) {
  if (!feed || !Array.isArray(feed.shelves) || !feed.shelves.length) {
    renderHomeNoResults(false);
    return;
  }
  if (!homeFeedEl || !homeStateEl) return;

  homeStateEl.replaceChildren();
  homeStateEl.hidden = true;
  homeFeedEl.hidden = false;
  homeFeedEl.removeAttribute('aria-busy');

  const fragment = document.createDocumentFragment();
  const renderedTracks = [];
  const seenShelfSignatures = new Set();
  for (const shelf of feed.shelves) {
    if (!shelf || !Array.isArray(shelf.tracks) || !shelf.tracks.length) continue;
    const signature = shelf.tracks.map((track) => `${track.id || ''}:::${track.artist || ''}:::${track.title || ''}`).join('|');
    if (seenShelfSignatures.has(signature)) continue;
    seenShelfSignatures.add(signature);
    const section = document.createElement('section');
    section.className = 'home-shelf';
    section.dataset.shelfKind = shelf.kind;
    section.dataset.shelfId = shelf.id;

    const header = document.createElement('div');
    header.className = 'home-shelf-head';
    const heading = document.createElement('h3');
    heading.textContent = IS_RU ? shelf.title : (shelf.titleEn || shelf.title);
    const sub = document.createElement('span');
    sub.className = 'home-shelf-sub';
    sub.textContent = IS_RU
      ? `${shelf.tracks.length} · HitmoX`
      : `${shelf.tracks.length} · HitmoX`;
    header.append(heading, sub);

    const trackRow = document.createElement('div');
    trackRow.className = 'home-shelf-track';
    trackRow.setAttribute('role', 'list');
    trackRow.setAttribute('aria-label', heading.textContent);
    for (const track of shelf.tracks) {
      const trackIndex = renderedTracks.push(track) - 1;
      trackRow.appendChild(createHomeRecommendationCard(track, trackIndex));
    }
    section.append(header, trackRow);
    fragment.appendChild(section);
  }

  if (!fragment.childNodes.length) {
    renderHomeNoResults(false);
    return;
  }
  homeFeedEl.replaceChildren(fragment);
  homeRecommendationsState.renderedTracks = renderedTracks;
  if (typeof options.warning === 'string' && options.warning) {
    setHomeNotice(options.warning, true);
  } else if (feed.partial) {
    setHomeNotice('Не все запросы HitmoX ответили — показана доступная часть рекомендаций.', false);
  } else {
    setHomeNotice('');
  }
  setHomeRefreshBusy(false);
}

function renderHomeEmptyLibrary() {
  setHomeRefreshBusy(false);
  setHomeNotice('');
  renderHomeState({
    title: IS_RU ? 'Пока нет треков для подбора' : 'No tracks to build recommendations yet',
    text: IS_RU
      ? 'Добавьте музыку в медиатеку — и здесь появятся рекомендации треков HitmoX.'
      : 'Add music to your library and HitmoX recommendations will appear here.',
    actionLabel: IS_RU ? 'Перейти в медиатеку' : 'Open library',
    onAction: () => setActiveTab('library'),
  });
}

function renderHomeNoSeeds() {
  setHomeRefreshBusy(false);
  setHomeNotice('');
  renderHomeState({
    title: IS_RU ? 'Недостаточно названий для подбора' : 'Not enough track info to recommend',
    text: IS_RU
      ? 'Добавьте в медиатеку треки с названием и исполнителем — по ним мы соберём подборку HitmoX.'
      : 'Add tracks with a title and artist so we can build a HitmoX selection.',
    actionLabel: IS_RU ? 'Открыть медиатеку' : 'Open library',
    onAction: () => setActiveTab('library'),
  });
}

function retryHomeRecommendations() {
  void refreshRecommendationFeed({ force: true });
}

function renderHomeError() {
  setHomeRefreshBusy(false);
  setHomeNotice('');
  renderHomeState({
    title: IS_RU ? 'Не удалось загрузить рекомендации' : 'Could not load recommendations',
    text: IS_RU
      ? 'Проверьте подключение к интернету и попробуйте ещё раз. HitmoX мог временно не ответить.'
      : 'Check your internet connection and try again. HitmoX may be temporarily unavailable.',
    actionLabel: IS_RU ? 'Повторить' : 'Retry',
    onAction: retryHomeRecommendations,
  });
}

function renderHomeNoResults(failed, allSaved = false) {
  setHomeRefreshBusy(false);
  setHomeNotice('');
  if (allSaved) {
    renderHomeState({
      title: IS_RU ? 'Все рекомендации уже в медиатеке' : 'All recommendations are in your library',
      text: IS_RU
        ? 'Обновите подборку, чтобы найти новые треки HitmoX.'
        : 'Refresh the selection to find new HitmoX tracks.',
      actionLabel: IS_RU ? 'Обновить' : 'Refresh',
      onAction: retryHomeRecommendations,
    });
    return;
  }
  renderHomeState({
    title: IS_RU ? (failed ? 'Не удалось загрузить рекомендации' : 'Пока ничего не нашли') : (failed ? 'Could not load recommendations' : 'Nothing found yet'),
    text: IS_RU
      ? (failed
        ? 'HitmoX не вернул подходящих треков. Попробуйте повторить запрос позже.'
        : 'HitmoX не вернул новых подходящих треков. Попробуйте обновить подборку.')
      : (failed
        ? 'HitmoX did not return suitable tracks. Try again a bit later.'
        : 'HitmoX returned no new matching tracks. Try refreshing the selection.'),
    actionLabel: IS_RU ? 'Повторить' : 'Retry',
    onAction: retryHomeRecommendations,
  });
}

async function playHomeRecommendation(track, button) {
  if (!track || homeRecommendationsState.playingIds.has(track.id)) return;
  homeRecommendationsState.playingIds.add(track.id);
  const originalLabel = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = '…';
  try {
    const ok = await playUniTrack(track, { silent: true });
    if (!ok) showToast(IS_RU ? 'Не удалось включить трек' : 'Could not play track', 3500);
  } catch (error) {
    console.warn('Не удалось включить рекомендованный трек', error);
    showToast(IS_RU ? 'Не удалось включить трек' : 'Could not play track', 3500);
  } finally {
    homeRecommendationsState.playingIds.delete(track.id);
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = originalLabel;
    }
  }
}

async function addHomeRecommendation(track, button) {
  if (!track || homeRecommendationsState.addingIds.has(track.id)) return;
  homeRecommendationsState.addingIds.add(track.id);
  const originalLabel = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = '…';
  let status = 'error';
  try {
    status = await downloadUniTrack(track, button, { silent: true });
    if (status === 'saved') {
      showToast(IS_RU ? 'Добавлено в медиатеку' : 'Added to library');
      syncHomeRecommendationsWithLibrary();
    } else if (status === 'direct') {
      showToast(IS_RU ? 'Скачивание началось в браузере' : 'Download started in your browser', 3000);
    } else if (status === 'unavailable') {
      showToast(IS_RU ? 'Этот трек сейчас недоступен для скачивания' : 'This track is currently unavailable for download', 3500);
    } else if (status === 'busy') {
      showToast(IS_RU ? 'Этот трек уже скачивается' : 'This track is already downloading', 2800);
    } else if (status === 'error') {
      showToast(IS_RU ? 'Не удалось скачать трек' : 'Could not download track', 3500);
    }
  } catch (error) {
    console.warn('Не удалось добавить рекомендованный трек', error);
    showToast(IS_RU ? 'Не удалось скачать трек' : 'Could not download track', 3500);
  } finally {
    homeRecommendationsState.addingIds.delete(track.id);
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = originalLabel;
    }
  }
}

/* ---- Multi-source recommendation orchestrator (feature 030) ---- */

const REC_FEED_CACHE_KEY = 'noipa.recommendationsCache.v1';
const REC_FEED_TTL_MS = 24 * 60 * 60 * 1000;
const REC_SOURCE_TIMEOUT_MS = 30000;

function getRecSources() {
  const registry = globalThis.NoipaRecSourceRegistry;
  return registry ? registry.loadSources() : [];
}

function buildRecSeeds() {
  const tracks = Array.isArray(state.tracks) ? state.tracks : [];
  // Top 5 artists by listening stats weight
  const artistCounts = new Map();
  for (const track of tracks) {
    const name = String(track.artist || '').trim();
    if (!name) continue;
    const key = normalizeUniKey('', name);
    const plays = (globalThis.NoipaListeningStats ? listeningStats[track.id] : 0) || 0;
    artistCounts.set(name, (artistCounts.get(name) || 0) + Math.max(1, plays));
  }
  const sortedArtists = [...artistCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n]) => n);
  // Keywords from track titles (top 3 distinct meaningful words)
  const wordCounts = new Map();
  for (const track of tracks.slice(0, 50)) {
    const title = String(track.title || '').toLowerCase();
    for (const word of title.split(/\s+/)) {
      if (word.length > 3 && !['the','and','for','that','this','with'].includes(word)) {
        wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
      }
    }
  }
  const keywords = [...wordCounts.entries()].sort((a,b) => b[1]-a[1]).slice(0,3).map(([w]) => w);
  return { artists: sortedArtists, keywords, limit: 12 };
}

function fetchSourceWithTimeout(source, seeds, { timeoutMs = REC_SOURCE_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const workerBase = typeof resolveUniWorkerBase === 'function' ? resolveUniWorkerBase() : Promise.resolve('');
  return workerBase.then((base) => {
    // Bind fetch to worker base for HitmoX source; Jamendo uses direct fetch
    const boundFetch = (url, opts) => {
      // For HitmoX source URLs starting with /, prepend worker base
      const resolvedUrl = url.startsWith('/') ? `${base}${url}` : url;
      return globalThis.fetch(resolvedUrl, opts);
    };
    return source.fetchRecommendations(seeds, { fetch: boundFetch, signal: controller.signal, timeoutMs });
  }).then((result) => {
    clearTimeout(timeoutId);
    return result || { items: [], meta: { ok: false, error: 'no_response' } };
  }).catch((error) => {
    clearTimeout(timeoutId);
    if (error?.name === 'AbortError') return { items: [], meta: { ok: false, error: 'timeout' } };
    return { items: [], meta: { ok: false, error: error?.message || 'error' } };
  });
}

function dedupRecommendationItems(items) {
  // items: Array<{...RecommendationItem, _sourcePriority: number}>
  const seen = new Map();
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const key = normalizeUniKey(item.artist, item.title);
    if (!key || key === ':::') continue;
    const existing = seen.get(key);
    if (!existing) { seen.set(key, item); continue; }
    // Prefer higher quality → canDownload → source priority
    const newBetter = (Number(item.quality) > Number(existing.quality))
      || (Number(item.quality) === Number(existing.quality) && item.canDownload && !existing.canDownload);
    if (newBetter || (item._sourcePriority !== undefined && existing._sourcePriority !== undefined && item._sourcePriority < existing._sourcePriority)) {
      seen.set(key, item);
    }
  }
  return [...seen.values()];
}

function mergeSourceResults(results) {
  // results: Array<{ source, items, ok, error }>
  const allItems = [];
  const failedSources = [];
  results.forEach((result, index) => {
    if (!result.ok || !Array.isArray(result.items)) {
      if (result.source?.id) failedSources.push(result.source.id);
      return;
    }
    for (const item of result.items) {
      allItems.push({ ...item, _sourcePriority: index });
    }
  });
  const deduped = dedupRecommendationItems(allItems);
  return { items: deduped, failedSources };
}

function readRecFeedCache() {
  try {
    const raw = localStorage.getItem(REC_FEED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return null;
    const age = Date.now() - (parsed.fetchedAt || 0);
    if (age > REC_FEED_TTL_MS) return null;
    return parsed;
  } catch (_) { return null; }
}

function writeRecFeedCache(feed) {
  try {
    const toStore = {
      version: 1,
      fetchedAt: Date.now(),
      items: (feed.items || []).map((item) => ({
        ...item,
        _sourcePriority: undefined,
      })),
      partial: Boolean(feed.partial),
      failedSources: feed.failedSources || [],
    };
    localStorage.setItem(REC_FEED_CACHE_KEY, JSON.stringify(toStore));
  } catch (_) {}
}

async function refreshRecommendationFeed(options = {}) {
  const force = Boolean(options.force);
  if (!isHomeTabActive()) return;
  const sources = getRecSources();
  if (!sources.length) {
    // Fall back to existing single-source HitmoX path
    void loadHomeRecommendations({ force });
    return;
  }

  if (homeRecommendationsState.loading && !force) return;
  if (homeRecommendationsState.controller) homeRecommendationsState.controller.abort();
  const requestId = ++homeRecommendationsState.requestId;
  const controller = new AbortController();
  homeRecommendationsState.controller = controller;
  homeRecommendationsState.loading = true;

  const seeds = buildRecSeeds();

  // Progressive: run all sources in parallel, merge as each resolves
  const results = await Promise.allSettled(
    sources.map((source) => fetchSourceWithTimeout(source, seeds, { timeoutMs: REC_SOURCE_TIMEOUT_MS }))
  );

  if (requestId !== homeRecommendationsState.requestId || controller.signal.aborted || !isHomeTabActive()) return;

  // Merge results in source-priority order
  const orderedResults = results.map((result, index) => ({
    source: sources[index],
    ok: result.status === 'fulfilled' ? result.value?.meta?.ok !== false : false,
    items: result.status === 'fulfilled' ? result.value?.items || [] : [],
    error: result.status === 'fulfilled' ? (result.value?.meta?.error || '') : (result.reason?.message || 'error'),
  }));

  const { items, failedSources } = mergeSourceResults(orderedResults);

  if (requestId !== homeRecommendationsState.requestId || !isHomeTabActive()) return;

  if (!items.length) {
    homeRecommendationsState.loading = false;
    if (homeRecommendationsState.controller === controller) homeRecommendationsState.controller = null;
    if (failedSources.length && failedSources.length === sources.length) {
      renderHomeError();
    } else {
      renderHomeNoResults(true);
    }
    return;
  }

  const feed = {
    version: 1,
    items,
    partial: failedSources.length > 0,
    failedSources,
    fetchedAt: Date.now(),
  };

  writeRecFeedCache(feed);
  homeRecommendationsState.loading = false;
  if (homeRecommendationsState.controller === controller) homeRecommendationsState.controller = null;

  // Render items as shelves (reuse existing rendering)
  renderRecommendationItems(items, { partial: failedSources.length > 0 });
}

function renderRecommendationItems(items, options = {}) {
  if (!homeFeedEl || !homeStateEl) return;
  if (!items.length) {
    renderHomeNoResults(options.failedSources?.length > 0 || false);
    return;
  }
  // Group: artist items into "Because you listen to X" sections, rest into "Discover"
  const artistSections = new Map();
  const discoverItems = [];
  for (const item of items) {
    const artist = String(item.artist || '').trim();
    const key = normalizeUniKey('', artist);
    if (key && key !== '::: ' && artist.toLowerCase() !== 'hitmox' && artist.toLowerCase() !== 'hitmo') {
      if (!artistSections.has(artist)) artistSections.set(artist, []);
      artistSections.get(artist).push(item);
    } else {
      discoverItems.push(item);
    }
  }

  homeStateEl.replaceChildren();
  homeStateEl.hidden = true;
  homeFeedEl.hidden = false;
  homeFeedEl.removeAttribute('aria-busy');

  const fragment = document.createDocumentFragment();
  const renderedItems = [];

  // Top 2 artist sections
  let artistSectionCount = 0;
  for (const [artist, items] of artistSections) {
    if (artistSectionCount >= 2) break;
    const section = document.createElement('section');
    section.className = 'home-shelf';
    section.dataset.shelfKind = 'artist';

    const header = document.createElement('div');
    header.className = 'home-shelf-head';
    const heading = document.createElement('h3');
    heading.textContent = IS_RU ? `Потому что вы слушаете ${artist}` : `Because you listen to ${artist}`;
    const sub = document.createElement('span');
    sub.className = 'home-shelf-sub';
    sub.textContent = `${items.length} · ${artist}`;
    header.append(heading, sub);

    const trackRow = document.createElement('div');
    trackRow.className = 'home-shelf-track';
    trackRow.setAttribute('role', 'list');
    for (const item of items.slice(0, 12)) {
      const itemIndex = renderedItems.push(item) - 1;
      trackRow.appendChild(createRecommendationItemCard(item, itemIndex));
    }
    section.append(header, trackRow);
    fragment.appendChild(section);
    artistSectionCount += 1;
  }

  // Discover section
  if (discoverItems.length) {
    const section = document.createElement('section');
    section.className = 'home-shelf';
    section.dataset.shelfKind = 'discover';

    const header = document.createElement('div');
    header.className = 'home-shelf-head';
    const heading = document.createElement('h3');
    heading.textContent = IS_RU ? 'Открытия' : 'Discover';
    const sub = document.createElement('span');
    sub.className = 'home-shelf-sub';
    sub.textContent = `${discoverItems.length}`;
    header.append(heading, sub);

    const trackRow = document.createElement('div');
    trackRow.className = 'home-shelf-track';
    trackRow.setAttribute('role', 'list');
    for (const item of discoverItems.slice(0, 12)) {
      const itemIndex = renderedItems.push(item) - 1;
      trackRow.appendChild(createRecommendationItemCard(item, itemIndex));
    }
    section.append(header, trackRow);
    fragment.appendChild(section);
  }

  homeFeedEl.replaceChildren(fragment);
  homeRecommendationsState.renderedTracks = renderedItems;

  if (options.partial) {
    setHomeNotice(IS_RU ? 'Не все источники ответили — показана доступная часть.' : 'Not all sources responded — showing available results.', true);
  } else {
    setHomeNotice('');
  }
  setHomeRefreshBusy(false);
}

function createRecommendationItemCard(item, itemIndex) {
  const card = document.createElement('article');
  card.className = 'home-card';
  card.setAttribute('role', 'listitem');
  card.dataset.recItemId = item.id || '';

  const art = document.createElement('div');
  art.className = 'home-card-art';
  if (item.imageUrl) {
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.src = item.imageUrl;
    image.addEventListener('error', () => image.remove(), { once: true });
    art.appendChild(image);
  }

  const title = document.createElement('div');
  title.className = 'home-card-title';
  title.textContent = item.title || '';
  title.title = item.title || '';

  const artist = document.createElement('div');
  artist.className = 'home-card-artist';
  artist.textContent = item.artist || '';
  artist.title = item.artist || '';

  const metaParts = [];
  if (item.sourceLabel) metaParts.push(item.sourceLabel);
  const quality = Number(item.quality) || 0;
  if (quality > 0) metaParts.push(`${quality} kbps`);
  const duration = Number(item.durationSec) || 0;
  if (duration > 0) metaParts.push(formatTime(duration));

  const actions = document.createElement('div');
  actions.className = 'home-card-actions';

  const playButton = document.createElement('button');
  playButton.type = 'button';
  playButton.className = 'home-card-btn primary';
  playButton.id = `recPlay${item.id || itemIndex}`;
  playButton.textContent = IS_RU ? 'Слушать' : 'Play';
  playButton.setAttribute('aria-label', IS_RU ? `Слушать ${item.title}` : `Play ${item.title}`);
  playButton.dataset.recItemId = item.id || '';

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'home-card-btn secondary';
  addButton.id = `recAdd${item.id || itemIndex}`;
  if (homeRecommendationsState.addingIds.has(item.id)) {
    addButton.disabled = true;
    addButton.textContent = '…';
  } else {
    addButton.textContent = IS_RU ? 'В медиатеку' : 'Add';
  }
  addButton.setAttribute('aria-label', IS_RU ? `Добавить ${item.title} в медиатеку` : `Add ${item.title} to library`);
  addButton.dataset.recItemId = item.id || '';

  actions.append(playButton, addButton);
  card.append(art, title, artist);
  if (metaParts.length) {
    const meta = document.createElement('div');
    meta.className = 'home-card-meta';
    meta.textContent = metaParts.join(' · ');
    card.appendChild(meta);
  }
  card.appendChild(actions);
  return card;
}

async function playRecommendationItem(item) {
  if (!item || !item.audioUrl) return;
  const key = item.id || `${item.artist}-${item.title}`;
  if (homeRecommendationsState.playingIds.has(key)) return;
  homeRecommendationsState.playingIds.add(key);
  try {
    const trackRecord = {
      id: `rec-${key}`,
      title: item.title,
      artist: item.artist,
      source: item.sourceLabel || item.sourceId,
      sourceName: item.sourceLabel || item.sourceId,
      sourceId: item.sourceId,
      playUrl: item.audioUrl,
      downloadUrl: item.downloadUrl || item.audioUrl || '',
      duration: item.durationSec || 0,
      image: item.imageUrl || '',
      qualityKbps: Number(item.quality) || 0,
      downloadAvailable: Boolean(item.downloadUrl),
      recItem: true,
    };
    await playUniTrack(trackRecord, { silent: true });
  } finally {
    homeRecommendationsState.playingIds.delete(key);
  }
}

async function downloadRecommendationItem(item) {
  if (!item || homeRecommendationsState.addingIds.has(item.id)) return;
  const key = item.id;
  homeRecommendationsState.addingIds.add(key);
  try {
    const downloadUrl = item.downloadUrl || item.audioUrl;
    if (!downloadUrl) {
      showToast(IS_RU ? 'Недоступно для скачивания' : 'Not available for download', 3000);
      return;
    }
    // Check duplicate
    const dupKey = normalizeUniKey(item.artist, item.title);
    const existing = (Array.isArray(state.tracks) ? state.tracks : []).find(
      (track) => normalizeUniKey(track.artist, track.title) === dupKey
    );
    if (existing) {
      showToast(IS_RU ? 'Уже в медиатеке' : 'Already in library', 2500);
      // Mark button as "in library"
      const button = document.getElementById(`recAdd${item.id}`);
      if (button) { button.textContent = IS_RU ? 'В медиатеке' : 'In library'; button.disabled = true; }
      return;
    }

    // Fetch the audio blob
    const res = await fetch(downloadUrl, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob.size) throw new Error('empty audio');

    // Save to IndexedDB
    const id = `rec-dl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record = {
      id,
      name: `${item.artist || ''} - ${item.title || ''}.mp3`,
      title: item.title,
      artist: item.artist,
      size: blob.size,
      type: blob.type || 'audio/mpeg',
      duration: item.durationSec || 0,
      addedAt: Date.now(),
      uni: true,
      source: item.sourceLabel || 'Recommendation',
      sourceName: item.sourceLabel || 'Recommendation',
      sourceUrl: downloadUrl,
      image: item.imageUrl || '',
      qualityKbps: Number(item.quality) || 0,
      recItem: true,
    };
    await db.put(STORE_TRACKS, record);
    await db.put(STORE_BLOBS, blob, id);

    state.tracks.unshift(record);
    state.queue = [id, ...(state.queue || [])];
    renderLibrary();
    syncHomeRecommendationsWithLibrary();

    showToast(IS_RU ? 'Добавлено в медиатеку' : 'Added to library');
    const button = document.getElementById(`recAdd${item.id}`);
    if (button) { button.textContent = IS_RU ? 'В медиатеке' : 'In library'; button.disabled = true; }
  } catch (error) {
    console.warn('Не удалось скачать рекомендацию', error);
    showToast(IS_RU ? 'Не удалось скачать трек' : 'Could not download track', 3500);
  } finally {
    homeRecommendationsState.addingIds.delete(key);
  }
}

function enterHomeRecommendations() {
  if (!isHomeTabActive()) return;
  const api = getHomeRecommendationsApi();
  if (!api) {
    renderHomeError();
    return;
  }
  if (!Array.isArray(state.tracks) || !state.tracks.length) {
    homeRecommendationsState.feed = null;
    renderHomeEmptyLibrary();
    return;
  }

  const sources = getRecSources();
  if (sources.length) {
    void refreshRecommendationFeed();
    return;
  }

  if (homeRecommendationsState.loading) return;

  const storage = getHomeCacheStorage();
  const cached = api.readCache(storage, state.tracks, Date.now());
  if (cached && api.filterFeed(cached, state.tracks)) {
    homeRecommendationsState.feed = cached;
    renderHomeRecommendationsFeed(api.filterFeed(cached, state.tracks));
    return;
  }

  if (homeRecommendationsState.feed && isFreshHomeFeed(homeRecommendationsState.feed, api)) {
    const filtered = api.filterFeed(homeRecommendationsState.feed, state.tracks);
    if (filtered) {
      renderHomeRecommendationsFeed(filtered);
      return;
    }
  }
  void loadHomeRecommendations();
}

function leaveHomeRecommendations() {
  if (homeRecommendationsState.controller) {
    homeRecommendationsState.requestId += 1;
    homeRecommendationsState.controller.abort();
    homeRecommendationsState.controller = null;
  }
  homeRecommendationsState.loading = false;
  setHomeRefreshBusy(false);
}

async function loadHomeRecommendations(options = {}) {
  const force = Boolean(options && options.force);
  if (!isHomeTabActive()) return;
  const api = getHomeRecommendationsApi();
  if (!api) {
    renderHomeError();
    return;
  }
  if (!Array.isArray(state.tracks) || !state.tracks.length) {
    homeRecommendationsState.feed = null;
    renderHomeEmptyLibrary();
    return;
  }
  if (homeRecommendationsState.loading && !force) return;

  if (homeRecommendationsState.controller) homeRecommendationsState.controller.abort();
  const requestId = ++homeRecommendationsState.requestId;
  const controller = new AbortController();
  homeRecommendationsState.controller = controller;
  homeRecommendationsState.loading = true;

  const tracksSnapshot = state.tracks.slice();
  const profile = api.buildLibraryProfile(tracksSnapshot, { now: Date.now() });
  const seeds = api.buildSeedQueries(profile, api.MAX_SEED_QUERIES);
  if (!seeds.length) {
    if (requestId === homeRecommendationsState.requestId) {
      homeRecommendationsState.loading = false;
      homeRecommendationsState.controller = null;
      renderHomeNoSeeds();
    }
    return;
  }

  if (!(force && renderHomeRefreshInPlace())) renderHomeLoadingSkeleton();
  const storage = getHomeCacheStorage();

  try {
    const batches = await api.runSeedQueries(
      seeds,
      (query, _seed, signal) => searchHitmoX(query, 1, signal),
      { concurrency: api.MAX_CONCURRENCY, signal: controller.signal },
    );
    if (requestId !== homeRecommendationsState.requestId || controller.signal.aborted || !isHomeTabActive()) return;

    const feed = api.buildFeed(tracksSnapshot, batches, { now: Date.now() });
    if (!feed.shelves.length) {
      const previous = feed.failedQueries > 0 && homeRecommendationsState.feed
        ? api.filterFeed(homeRecommendationsState.feed, state.tracks)
        : null;
      if (previous && isFreshHomeFeed(homeRecommendationsState.feed, api)) {
        renderHomeRecommendationsFeed(previous, {
          warning: 'Не удалось обновить рекомендации — показана прошлая подборка.',
        });
        if (force) showToast(IS_RU ? 'Не удалось обновить рекомендации' : 'Could not refresh recommendations', 3200);
        return;
      }
      homeRecommendationsState.feed = null;
      if (feed.failedQueries === 0) api.clearCache(storage);
      renderHomeNoResults(feed.failedQueries > 0);
      return;
    }

    homeRecommendationsState.feed = feed;
    api.writeCache(storage, feed);
    const displayed = api.filterFeed(feed, state.tracks);
    if (displayed) renderHomeRecommendationsFeed(displayed);
    else renderHomeNoResults(false, true);
  } catch (error) {
    if (controller.signal.aborted || requestId !== homeRecommendationsState.requestId) return;
    if (!isHomeTabActive()) return;
    const previous = homeRecommendationsState.feed
      ? api.filterFeed(homeRecommendationsState.feed, state.tracks)
      : null;
    if (previous && isFreshHomeFeed(homeRecommendationsState.feed, api)) {
      renderHomeRecommendationsFeed(previous, {
        warning: 'Не удалось обновить рекомендации — показана прошлая подборка.',
      });
      if (force) showToast(IS_RU ? 'Не удалось обновить рекомендации' : 'Could not refresh recommendations', 3200);
    } else {
      renderHomeError();
    }
  } finally {
    if (requestId === homeRecommendationsState.requestId) {
      homeRecommendationsState.loading = false;
      if (homeRecommendationsState.controller === controller) homeRecommendationsState.controller = null;
      setHomeRefreshBusy(false);
    }
  }
}

function syncHomeRecommendationsWithLibrary() {
  const api = getHomeRecommendationsApi();
  if (!api || !homePageEl) return;
  const tracks = Array.isArray(state.tracks) ? state.tracks : [];

  if (!tracks.length) {
    if (homeRecommendationsState.controller) {
      homeRecommendationsState.requestId += 1;
      homeRecommendationsState.controller.abort();
      homeRecommendationsState.controller = null;
    }
    homeRecommendationsState.loading = false;
    homeRecommendationsState.feed = null;
    if (isHomeTabActive()) renderHomeEmptyLibrary();
    return;
  }

  if (!homeRecommendationsState.feed || homeRecommendationsState.loading || !isHomeTabActive()) return;
  const filtered = api.filterFeed(homeRecommendationsState.feed, tracks);
  if (filtered) renderHomeRecommendationsFeed(filtered);
  else renderHomeNoResults(false, true);
}

/* ================= Запуск ================= */

function restoreModes() {
  state.shuffle = localStorage.getItem(SHUFFLE_KEY) === '1';
  const repeat = localStorage.getItem(REPEAT_KEY);
  state.repeat = repeat === 'all' || repeat === 'one' ? repeat : 'off';
  updateModeButtons();
}

async function init() {
  bindEvents();
  registerMediaSessionHandlers();
  restoreModes();

  await loadLibrary();
  await initSettings();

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
        setLocalPlaybackIdentity(lastTrack.id);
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
