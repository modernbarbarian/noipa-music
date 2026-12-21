/* Video → MP3 plugin: local video audio extraction with a bundled same-origin FFmpeg engine. */
(function () {
  'use strict';

  const API = window.NoipaMusicPluginApi;
  if (!API) {
    console.warn('Video → MP3: NoipaMusicPluginApi is unavailable; plugin disabled.');
    return;
  }

  const currentScript = document.currentScript;
  const PLUGIN_BASE = currentScript && currentScript.src
    ? new URL('.', currentScript.src)
    : new URL('./plugins/video-to-mp3/', document.baseURI);
  const ENGINE_MODULE_URL = new URL('vendor/ffmpeg/esm/index.js', PLUGIN_BASE).href;
  const ENGINE_CORE_URL = new URL('vendor/ffmpeg/core/ffmpeg-core.js', PLUGIN_BASE).href;
  const ENGINE_WASM_URL = new URL('vendor/ffmpeg/core/ffmpeg-core.wasm', PLUGIN_BASE).href;

  const MAX_FILE_SIZE = 300 * 1024 * 1024;
  const QUALITY_KEY = 'vmp.bitrate';
  const SUPPORTED_EXTENSIONS = new Set([
    'mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'mpeg', 'mpg', 'ts', 'm2ts',
    '3gp', '3g2', 'ogv', 'wmv', 'flv', 'asf', 'vob', 'mts',
  ]);

  const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const LANG = API.getLanguage();

  const STR = LANG === 'ru'
    ? {
      title: 'Видео → MP3',
      subtitle: 'Локально, без загрузки в интернет',
      ariaOpen: 'Видео в MP3',
      dropTitle: 'Выберите видеофайл',
      dropFormats: 'MP4, MOV, MKV, WebM, AVI, MPEG, TS, 3GP и другие',
      hint: 'Можно перетащить файл. До 300 МБ, обработка на устройстве.',
      pick: 'Выбрать видео',
      quality: 'Качество MP3',
      quality128: '128 кбит/с — меньше размер',
      quality192: '192 кбит/с — оптимально',
      quality320: '320 кбит/с — максимум',
      convert: 'Извлечь MP3',
      convertingButton: 'Извлекаем…',
      cancel: 'Отменить',
      download: 'Скачать MP3',
      another: 'Ещё видео',
      select: 'Файл выбран',
      empty: 'Файл пустой или недоступен.',
      tooLarge: 'Файл больше 300 МБ. Выберите видео поменьше.',
      unsupported: 'Этот формат не похож на видеофайл. Выберите MP4, MOV, MKV, WebM, AVI, MPEG, TS или 3GP.',
      loadingEngine: 'Загружаем локальный движок (около 31 МБ)…',
      loadingEngineShort: 'Загрузка движка…',
      converting: 'Извлекаем аудиодорожку…',
      preparing: 'Подготовка…',
      saving: 'Добавляем в медиатеку…',
      added: 'MP3 добавлен в медиатеку.',
      storageFailed: 'MP3 готов, но добавить в медиатеку не удалось. Файл можно скачать.',
      done: 'Готово',
      noAudio: 'В этом видео нет аудиодорожки или её кодек не поддерживается.',
      corrupt: 'Не удалось прочитать видеофайл: он повреждён или недоступен.',
      encrypted: 'Видео зашифровано или защищено DRM — извлечь аудио нельзя.',
      unsupportedCodec: 'Кодек аудиодорожки не поддерживается.',
      memory: 'Не хватило памяти для обработки. Попробуйте файл поменьше.',
      invalidOutput: 'Движок вернул файл без корректного MP3. Попробуйте другое видео.',
      generic: 'Не удалось извлечь аудио. Попробуйте другое видео.',
      cancelled: 'Извлечение отменено. Файл можно выбрать заново или повторить.',
      cancelConfirm: 'Отменить извлечение? Результат не будет добавлен.',
      closeConfirm: 'Идёт извлечение. Закрыть и отменить его?',
      durationUnknown: 'длительность неизвестна',
      duration: 'длительность',
      addedMeta: 'добавлено в медиатеку',
      notSavedMeta: 'не добавлено в медиатеку',
      downloadStarted: 'Скачивание MP3 началось.',
      shareHint: 'Готово. Нажмите «Скачать MP3», затем сохраните файл.',
      fileMeta: (ext, size, duration) => `${ext} · ${size} · ${duration}`,
    }
    : {
      title: 'Video → MP3',
      subtitle: 'Local only — nothing is uploaded',
      ariaOpen: 'Video to MP3',
      dropTitle: 'Choose a video file',
      dropFormats: 'MP4, MOV, MKV, WebM, AVI, MPEG, TS, 3GP and more',
      hint: 'You can drop a file here. Up to 300 MB, processed on your device.',
      pick: 'Choose video',
      quality: 'MP3 quality',
      quality128: '128 kbps — smaller file',
      quality192: '192 kbps — balanced',
      quality320: '320 kbps — maximum',
      convert: 'Extract MP3',
      convertingButton: 'Extracting…',
      cancel: 'Cancel',
      download: 'Download MP3',
      another: 'Another video',
      select: 'File selected',
      empty: 'The file is empty or unavailable.',
      tooLarge: 'The file is larger than 300 MB. Choose a smaller video.',
      unsupported: 'That does not look like a supported video. Choose MP4, MOV, MKV, WebM, AVI, MPEG, TS or 3GP.',
      loadingEngine: 'Loading the local engine (about 31 MB)…',
      loadingEngineShort: 'Loading engine…',
      converting: 'Extracting the audio track…',
      preparing: 'Preparing…',
      saving: 'Adding to the library…',
      added: 'MP3 added to the library.',
      storageFailed: 'The MP3 is ready, but it could not be added to the library. You can download it.',
      done: 'Done',
      noAudio: 'This video has no audio track, or its codec is not supported.',
      corrupt: 'The video could not be read: it is damaged or unavailable.',
      encrypted: 'The video is encrypted or DRM-protected; its audio cannot be extracted.',
      unsupportedCodec: 'The audio codec is not supported.',
      memory: 'Not enough memory to process this file. Try a smaller video.',
      invalidOutput: 'The engine returned a file without a valid MP3 header. Try another video.',
      generic: 'Could not extract audio. Try another video.',
      cancelled: 'Extraction cancelled. Choose the file again or retry.',
      cancelConfirm: 'Cancel extraction? The result will not be added.',
      closeConfirm: 'Extraction is running. Close and cancel it?',
      durationUnknown: 'unknown duration',
      duration: 'duration',
      addedMeta: 'added to the library',
      notSavedMeta: 'not added to the library',
      downloadStarted: 'MP3 download started.',
      shareHint: 'Ready. Tap “Download MP3”, then save the file.',
      fileMeta: (ext, size, duration) => `${ext} · ${size} · ${duration}`,
    };

  const $ = (id) => document.getElementById(id);
  const els = {
    button: $('vmpBtn'),
    sheet: $('vmpSheet'),
    close: $('vmpClose'),
    input: $('vmpFileInput'),
    drop: $('vmpDrop'),
    pick: $('vmpPick'),
    filePanel: $('vmpFilePanel'),
    fileName: $('vmpFileName'),
    fileMeta: $('vmpFileMeta'),
    bitrate: $('vmpBitrate'),
    convert: $('vmpConvert'),
    cancel: $('vmpCancel'),
    progress: $('vmpProgress'),
    progressBar: $('vmpProgressBar'),
    progressText: $('vmpProgressText'),
    state: $('vmpState'),
    result: $('vmpResult'),
    resultTitle: $('vmpResultTitle'),
    resultMeta: $('vmpResultMeta'),
    download: $('vmpDownload'),
    another: $('vmpAnother'),
    title: $('vmpTitle'),
    qualityLabel: document.querySelector('.vmp-quality label'),
    dropTitle: document.querySelector('.vmp-drop strong'),
    dropFormats: document.querySelector('.vmp-drop span:not(.vmp-hint)'),
    dropHint: document.querySelector('.vmp-hint'),
  };

  if (Object.values(els).some((element) => !element)) {
    console.warn('Video → MP3: required DOM is missing; plugin disabled.');
    return;
  }

  const state = {
    status: 'idle',
    file: null,
    duration: null,
    bitrate: 192,
    busy: false,
    token: 0,
    resultBlob: null,
    resultName: '',
    resultTitle: '',
    activeLogs: [],
    engine: null,
    enginePromise: null,
    lastFocus: null,
  };

  class JobError extends Error {
    constructor(code, message) {
      super(message || code);
      this.name = 'JobError';
      this.code = code;
    }
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return STR.durationUnknown;
    return API.formatTime(seconds);
  }

  function formatSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} ${LANG === 'ru' ? 'КБ' : 'KB'}`;
    }
    return API.formatSize(bytes);
  }

  function extensionOf(name) {
    const match = /\.([^.]+)$/.exec(String(name || ''));
    return match ? match[1].toLowerCase() : '';
  }

  function stripExtension(name) {
    return String(name || '').replace(/\.[^.]+$/, '').trim();
  }

  function safeFilename(title, artist) {
    const base = `${artist || ''} - ${title || ''}`
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return `${base || 'audio'}.mp3`;
  }

  function deriveNames(fileName) {
    const base = stripExtension(fileName)
      .replace(/_+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const withoutIndex = base.replace(/^\d{1,3}\s*[.\-)]\s*/, '');
    const parts = withoutIndex.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      return {
        artist: parts[0].trim(),
        title: parts.slice(1).join(' - ').trim() || withoutIndex,
      };
    }
    return {
      artist: LANG === 'ru' ? 'Видео' : 'Video',
      title: withoutIndex || (LANG === 'ru' ? 'Аудио' : 'Audio'),
    };
  }

  function setState(message, kind) {
    els.state.hidden = !message;
    els.state.className = kind ? `zaycev-state ${kind}` : 'zaycev-state';
    els.state.textContent = message || '';
  }

  function setProgress(ratio, label) {
    els.progress.hidden = false;
    const determinate = Number.isFinite(ratio);
    els.progress.classList.toggle('indeterminate', !determinate);
    els.progressBar.style.width = determinate ? `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%` : '';
    els.progressText.textContent = determinate
      ? `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`
      : (label || STR.preparing);
  }

  function hideProgress() {
    els.progress.hidden = true;
    els.progress.classList.remove('indeterminate');
    els.progressBar.style.width = '0%';
    els.progressText.textContent = '0%';
  }

  function hideResult() {
    els.result.hidden = true;
    state.resultBlob = null;
    state.resultName = '';
  }

  function showResult(blob, name, title, artist, inLibrary) {
    state.resultBlob = blob;
    state.resultName = name;
    state.resultTitle = title;
    els.resultTitle.textContent = title;
    const detail = [
      inLibrary ? STR.addedMeta : STR.notSavedMeta,
      `${state.bitrate} ${LANG === 'ru' ? 'кбит/с' : 'kbps'}`,
      formatSize(blob.size),
      formatDuration(state.duration),
    ];
    els.resultMeta.textContent = detail.join(' · ');
    els.result.hidden = false;
  }

  function updateControls() {
    const hasFile = Boolean(state.file);
    els.convert.disabled = state.busy || !hasFile || state.status === 'done';
    els.convert.textContent = state.busy ? STR.convertingButton : STR.convert;
    els.cancel.hidden = !state.busy;
    els.pick.disabled = state.busy;
    els.bitrate.disabled = state.busy;
    els.input.disabled = state.busy;
    els.drop.setAttribute('aria-busy', state.busy ? 'true' : 'false');
    els.sheet.setAttribute('aria-busy', state.busy ? 'true' : 'false');
    if (hasFile) {
      const ext = extensionOf(state.file.name).toUpperCase() || 'VIDEO';
      els.filePanel.hidden = false;
      els.fileName.textContent = state.file.name;
      els.fileMeta.textContent = STR.fileMeta(ext, formatSize(state.file.size), formatDuration(state.duration));
    } else {
      els.filePanel.hidden = true;
      els.fileName.textContent = '';
      els.fileMeta.textContent = '';
    }
  }

  function probeVideoDuration(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      let settled = false;
      let timer = null;

      const finish = (duration) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
      };

      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => finish(video.duration);
      video.onerror = () => finish(null);
      timer = setTimeout(() => finish(null), 10000);
      video.src = url;
    });
  }

  function validateFile(file) {
    if (!file || !file.size) return new JobError('empty', STR.empty);
    if (file.size > MAX_FILE_SIZE) return new JobError('too-large', STR.tooLarge);
    const extension = extensionOf(file.name);
    if (!SUPPORTED_EXTENSIONS.has(extension) && !String(file.type || '').startsWith('video/')) {
      return new JobError('unsupported', STR.unsupported);
    }
    return null;
  }

  async function selectFile(file) {
    if (state.busy) return;
    const invalid = validateFile(file);
    hideResult();
    hideProgress();
    state.resultBlob = null;
    state.duration = null;
    state.file = null;
    state.status = 'idle';

    if (invalid) {
      state.token += 1;
      setState(invalid.message, 'error');
      updateControls();
      els.input.value = '';
      return;
    }

    state.token += 1;
    const token = state.token;
    state.file = file;
    state.status = 'selected';
    setState('');
    updateControls();

    const duration = await probeVideoDuration(file);
    if (state.token !== token || state.file !== file) return;
    state.duration = duration;
    updateControls();
  }

  function resetForAnother() {
    if (state.busy) return;
    state.token += 1;
    state.file = null;
    state.duration = null;
    state.status = 'idle';
    hideResult();
    hideProgress();
    setState('');
    els.input.value = '';
    updateControls();
    els.input.click();
  }

  async function ensureEngine() {
    if (state.engine) return state.engine;
    if (!state.enginePromise) {
      state.enginePromise = (async () => {
        const module = await import(ENGINE_MODULE_URL);
        const ffmpeg = new module.FFmpeg();
        state.engine = ffmpeg;
        ffmpeg.on('log', ({ message }) => {
          if (!state.activeLogs) return;
          state.activeLogs.push(String(message || ''));
          if (state.activeLogs.length > 120) state.activeLogs.shift();
        });
        ffmpeg.on('progress', ({ progress }) => {
          if (state.status !== 'converting') return;
          const ratio = Number(progress);
          if (Number.isFinite(ratio)) setProgress(Math.max(0, Math.min(1, ratio)));
        });
        await ffmpeg.load({ coreURL: ENGINE_CORE_URL, wasmURL: ENGINE_WASM_URL });
        return ffmpeg;
      })().catch((error) => {
        state.engine = null;
        state.enginePromise = null;
        throw error;
      });
    }
    return state.enginePromise;
  }

  function classifyLogs(logs) {
    const text = logs.join('\n').toLowerCase();
    if (/matches no streams|does not contain any stream|no audio stream|output file is empty/.test(text)) {
      return 'no-audio';
    }
    if (/decrypt|encrypted|drm|protection system/.test(text)) return 'encrypted';
    // Повреждённый вход может уронить декодер с "memory access out of bounds".
    // Сначала распознаём явные признаки битого файла, иначе покажем неверную причину.
    if (/invalid data found|moov atom not found|error while decoding|partial file|corrupt/.test(text)) {
      return 'corrupt';
    }
    if (/cannot allocate memory|out of memory|memory access out of bounds|aborted\(\)|out of bounds/.test(text)) {
      return 'memory';
    }
    if (/decoder .* not found|unknown decoder|could not find codec parameters/.test(text)) {
      return 'unsupported-codec';
    }
    return 'generic';
  }

  function messageForCode(code) {
    switch (code) {
      case 'no-audio': return STR.noAudio;
      case 'encrypted': return STR.encrypted;
      case 'unsupported-codec': return STR.unsupportedCodec;
      case 'memory': return STR.memory;
      case 'corrupt': return STR.corrupt;
      case 'invalid-output': return STR.invalidOutput;
      case 'too-large': return STR.tooLarge;
      case 'unsupported': return STR.unsupported;
      case 'empty': return STR.empty;
      default: return STR.generic;
    }
  }

  function hasMp3Signature(bytes) {
    if (!bytes || bytes.length < 2) return false;
    if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
    return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  }

  async function removeVirtualFile(ffmpeg, name) {
    try { await ffmpeg.deleteFile(name); } catch { /* already gone or worker terminated */ }
  }

  async function convertBlobToMp3(blob, bitrate = 192, sourceName = 'video.mp4') {
    if (!(blob instanceof Blob) || blob.size === 0) throw new JobError('empty', STR.empty);
    if (state.busy) throw new JobError('busy', messageForCode('busy'));
    const selectedBitrate = [128, 192, 320].includes(Number(bitrate)) ? Number(bitrate) : 192;
    const sourceFile = typeof File === 'function'
      ? new File([blob], String(sourceName || 'source.video').split(/[\\/]/).pop() || 'source.video', { type: blob.type || 'video/mp4' })
      : blob;
    const token = ++state.token;
    state.busy = true;
    state.status = 'loading';
    try {
      return await convertToMp3(sourceFile, selectedBitrate, token);
    } finally {
      if (state.token === token) {
        state.busy = false;
        updateControls();
      }
    }
  }

  async function convertToMp3(file, bitrate, token) {
    const ffmpeg = await ensureEngine();
    if (state.token !== token) throw new JobError('cancelled', STR.cancelled);

    state.status = 'converting';
    state.activeLogs = [];
    const inputName = `input-${token}.video`;
    const outputName = `output-${token}.mp3`;
    setState(STR.converting, 'loading');
    setProgress(null, STR.preparing);

    try {
      await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
      if (state.token !== token) throw new JobError('cancelled', STR.cancelled);

      const code = await ffmpeg.exec([
        '-hide_banner',
        '-nostdin',
        '-i', inputName,
        '-map', '0:a:0',
        '-vn',
        '-c:a', 'libmp3lame',
        '-b:a', `${bitrate}k`,
        '-id3v2_version', '3',
        '-write_id3v1', '0',
        outputName,
      ]);
      if (state.token !== token) throw new JobError('cancelled', STR.cancelled);

      if (code !== 0) {
        throw new JobError(classifyLogs(state.activeLogs), messageForCode(classifyLogs(state.activeLogs)));
      }

      const data = await ffmpeg.readFile(outputName);
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
      if (!bytes || bytes.length === 0) throw new JobError('no-audio', STR.noAudio);
      if (!hasMp3Signature(bytes)) throw new JobError('invalid-output', STR.invalidOutput);

      return new Blob([bytes], { type: 'audio/mpeg' });
    } catch (error) {
      if (error instanceof JobError) throw error;
      const classified = classifyLogs(state.activeLogs);
      throw new JobError(classified, messageForCode(classified));
    } finally {
      state.activeLogs = [];
      await removeVirtualFile(ffmpeg, inputName);
      await removeVirtualFile(ffmpeg, outputName);
    }
  }

  function anchorDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function saveResultFile() {
    if (!state.resultBlob) return;
    const filename = state.resultName || 'audio.mp3';
    if (IS_IOS) {
      const file = new File([state.resultBlob], filename, { type: 'audio/mpeg' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: filename });
          setState(STR.added, 'success');
        } catch (error) {
          if (error && error.name === 'AbortError') return;
          setState(messageForCode('generic'), 'error');
        }
        return;
      }
      anchorDownload(state.resultBlob, filename);
      setState(STR.shareHint, '');
      return;
    }
    anchorDownload(state.resultBlob, filename);
    setState(STR.downloadStarted, 'success');
  }

  async function startConversion() {
    if (state.busy || !state.file || state.status === 'done') return;
    const file = state.file;
    const bitrate = Number(els.bitrate.value) || 192;
    state.bitrate = [128, 192, 320].includes(bitrate) ? bitrate : 192;
    const token = ++state.token;

    state.busy = true;
    state.status = 'loading';
    hideResult();
    setState(STR.loadingEngine, 'loading');
    setProgress(null, STR.loadingEngineShort);
    updateControls();

    try {
      const ffmpeg = await ensureEngine();
      if (state.token !== token) return;
      if (!ffmpeg) throw new JobError('generic', STR.generic);
      const blob = await convertToMp3(file, state.bitrate, token);
      if (state.token !== token) return;

      const names = deriveNames(file.name);
      const filename = safeFilename(names.title, names.artist);
      const metadata = {
        title: names.title,
        artist: names.artist,
        originalName: file.name,
        bitrate: state.bitrate,
        duration: state.duration,
      };

      state.status = 'saving';
      setState(STR.saving, 'loading');
      setProgress(1);
      let record = null;
      try {
        record = await API.addConvertedAudio(blob, metadata);
      } catch (storageError) {
        console.warn('Video → MP3: library save failed', storageError);
      }
      if (state.token !== token) return;

      state.status = 'done';
      const resultName = record && record.name ? record.name : filename;
      showResult(blob, resultName, names.title, names.artist, Boolean(record));
      hideProgress();
      setState(record ? STR.added : STR.storageFailed, record ? 'success' : 'error');
      if (record) {
        API.showToast(record.title || names.title, 2200);
      }
    } catch (error) {
      if (state.token !== token || (error && error.code === 'cancelled')) return;
      const code = error instanceof JobError ? error.code : 'generic';
      state.status = 'error';
      setState(messageForCode(code), 'error');
      hideProgress();
    } finally {
      if (state.token === token) {
        state.busy = false;
        updateControls();
      }
    }
  }

  function cancelConversion(arg = null) {
    if (arg !== true && typeof window.NoipaMusicPluginApi?.cancelRemoteConversion === 'function') {
      try { window.NoipaMusicPluginApi.cancelRemoteConversion(); } catch { /* remote already idle */ }
      if (!state.busy) return;
    }
    if (!state.busy) return;
    state.token += 1;
    const ffmpeg = state.engine;
    state.engine = null;
    state.enginePromise = null;
    if (ffmpeg) {
      try { ffmpeg.terminate(); } catch { /* worker already gone */ }
    }
    state.busy = false;
    state.status = 'cancelled';
    hideProgress();
    setState(STR.cancelled, '');
    updateControls();
  }

  function openSheet() {
    if (!els.sheet.hidden) return;
    state.lastFocus = document.activeElement;
    els.sheet.hidden = false;
    document.body.classList.add('vmp-open');
    if (typeof window.enterSubpage === 'function') window.enterSubpage(LANG === 'ru' ? 'Видео → MP3' : 'Video → MP3');
    els.button.setAttribute('aria-expanded', 'true');
    setState('');
    updateControls();
    requestAnimationFrame(() => {
      const target = state.file ? els.convert : els.pick;
      if (target && !target.disabled) target.focus();
    });
  }

  function closeSheet(force) {
    if (els.sheet.hidden) return;
    if (state.busy && !force) {
      if (!window.confirm(STR.closeConfirm)) return;
      cancelConversion();
    } else if (state.busy) {
      cancelConversion();
    }
    els.sheet.hidden = true;
    document.body.classList.remove('vmp-open');
    if (typeof window.exitSubpage === 'function') window.exitSubpage();
    els.button.setAttribute('aria-expanded', 'false');
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      state.lastFocus.focus();
    }
  }

  function focusableElements() {
    return Array.from(els.sheet.querySelectorAll('button, select, input, [tabindex]:not([tabindex="-1"])'))
      .filter((element) => !element.disabled && !element.hidden && element.offsetParent !== null);
  }

  function onSheetKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSheet(false);
      return;
    }
    if (event.key === 'Tab') {
      const focusable = focusableElements();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    // The host app toggles playback on Space; do not let a focused plugin
    // button leak the key event to that global shortcut.
    if (event.code === 'Space') event.stopPropagation();
  }

  function applyLanguage() {
    els.title.textContent = STR.title;
    document.querySelector('.vmp-subtitle').textContent = STR.subtitle;
    els.button.setAttribute('aria-label', STR.ariaOpen);
    els.button.setAttribute('title', STR.ariaOpen);
    els.close.setAttribute('aria-label', LANG === 'ru' ? 'Назад к настройкам' : 'Back to settings');
    els.dropTitle.textContent = STR.dropTitle;
    els.dropFormats.textContent = STR.dropFormats;
    els.dropHint.textContent = STR.hint;
    els.pick.textContent = STR.pick;
    els.qualityLabel.textContent = STR.quality;
    els.bitrate.options[0].textContent = STR.quality128;
    els.bitrate.options[1].textContent = STR.quality192;
    els.bitrate.options[2].textContent = STR.quality320;
    els.convert.textContent = STR.convert;
    els.cancel.textContent = STR.cancel;
    els.download.textContent = STR.download;
    els.another.textContent = STR.another;
  }

  function restoreBitrate() {
    let saved = '192';
    try { saved = localStorage.getItem(QUALITY_KEY) || '192'; } catch { /* private mode */ }
    const value = [128, 192, 320].includes(Number(saved)) ? Number(saved) : 192;
    state.bitrate = value;
    els.bitrate.value = String(value);
  }

  els.button.addEventListener('click', openSheet);
  els.close.addEventListener('click', () => closeSheet(false));
  els.sheet.addEventListener('keydown', onSheetKeydown);
  els.pick.addEventListener('click', () => els.input.click());
  els.drop.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    if (!state.busy) els.input.click();
  });
  els.input.addEventListener('change', () => {
    const file = els.input.files && els.input.files[0];
    if (file) selectFile(file);
  });
  els.bitrate.addEventListener('change', () => {
    const value = [128, 192, 320].includes(Number(els.bitrate.value)) ? Number(els.bitrate.value) : 192;
    state.bitrate = value;
    try { localStorage.setItem(QUALITY_KEY, String(value)); } catch { /* private mode */ }
    if (state.status === 'done') state.status = 'selected';
    updateControls();
  });
  els.convert.addEventListener('click', startConversion);
  els.cancel.addEventListener('click', cancelConversion);
  els.another.addEventListener('click', resetForAnother);
  els.download.addEventListener('click', saveResultFile);

  els.drop.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!state.busy) els.drop.classList.add('dragover');
  });
  els.drop.addEventListener('dragleave', (event) => {
    event.stopPropagation();
    if (!event.relatedTarget || !els.drop.contains(event.relatedTarget)) {
      els.drop.classList.remove('dragover');
    }
  });
  ['dragenter', 'dragleave', 'dragover', 'drop'].forEach((type) => {
    els.drop.addEventListener(type, (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
  });
  els.drop.addEventListener('drop', (event) => {
    els.drop.classList.remove('dragover');
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file && !state.busy) selectFile(file);
  });

  applyLanguage();
  restoreBitrate();
  updateControls();

  window.NoipaVideoToMp3Plugin = Object.freeze({
    version: '1.0.0',
    open: openSheet,
    close: () => closeSheet(true),
    selectFile,
    convertBlobToMp3,
    cancel: cancelConversion,
    cancelConversion,
    getState: () => ({
      status: state.status,
      busy: state.busy,
      hasFile: Boolean(state.file),
      duration: state.duration,
      bitrate: state.bitrate,
      hasResult: Boolean(state.resultBlob),
    }),
  });
})();
