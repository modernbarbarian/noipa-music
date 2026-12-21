/*
 * player-motion.js — чистые расчёты визуализации прогресса и жеста свайпа.
 * Без DOM и сети: используется и в браузере (globalThis.NoipaPlayerMotion),
 * и в Node-тестах (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NoipaPlayerMotion = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.0';

  function clamp01(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return Math.min(1, Math.max(0, numeric));
  }

  const FULL_BARS = 96;
  const MINI_BARS = 48;
  const QUIET_FLOOR = 0.06;
  const CONTRAST_EXPONENT = 1.75;
  const ACTIVE_BASE = 0.1;
  const ACTIVE_RANGE = 0.9;
  const STATIC_BASE = 0.12;
  const STATIC_RANGE = 0.88;
  const STATIC_CONTRAST = 1.6;
  const ATTACK = 0.62;
  const RELEASE = 0.42;

  const SWIPE_MIDPOINT_RATIO = 0.5;
  const FLICK_MIN_DISTANCE = 48;
  const FLICK_VELOCITY = 0.55;
  const SWIPE_VELOCITY_SMOOTHING = 0.65;
  const SWIPE_VELOCITY_WINDOW_MS = 120;

  function shapeWaveformTarget(rawLevel) {
    const raw = clamp01(rawLevel);
    if (raw <= QUIET_FLOOR) return 0;
    const normalized = (raw - QUIET_FLOOR) / (1 - QUIET_FLOOR);
    return Math.pow(clamp01(normalized), CONTRAST_EXPONENT);
  }

  function visualizerBarScale(level) {
    return ACTIVE_BASE + clamp01(level) * ACTIVE_RANGE;
  }

  function staticWaveformScale(seed, index) {
    const safeSeed = Number.isFinite(Number(seed)) ? Number(seed) : 0;
    const safeIndex = Number.isFinite(Number(index)) ? Number(index) : 0;
    const wave = 0.5 + 0.5 * Math.sin((safeIndex + 1) * 0.83 + safeSeed * 9.7);
    const detail = Math.abs(Math.sin((safeIndex + 1) * 12.9898 + safeSeed * 78.233) * 43758.5453) % 1;
    const normalized = clamp01(wave * 0.7 + detail * 0.3);
    return STATIC_BASE + Math.pow(normalized, STATIC_CONTRAST) * STATIC_RANGE;
  }

  function sampleSwipeVelocity(session, sampleY, sampleTime) {
    if (!session || typeof session !== 'object') return session;
    const y = Number(sampleY);
    const time = Number(sampleTime);
    if (!Number.isFinite(y) || !Number.isFinite(time)) return session;

    if (!Number.isFinite(Number(session.lastY)) || !Number.isFinite(Number(session.lastAt))) {
      session.lastY = y;
      session.lastAt = time;
      session.velocityY = 0;
      return session;
    }

    const dt = time - Number(session.lastAt);
    if (dt <= 0) return session;

    const previousY = Number(session.lastY);
    const previousVelocity = Number(session.velocityY);
    session.lastY = y;
    session.lastAt = time;

    if (dt > SWIPE_VELOCITY_WINDOW_MS) {
      session.velocityY = 0;
      return session;
    }

    const instantaneous = (y - previousY) / dt;
    session.velocityY = Number.isFinite(previousVelocity) && previousVelocity !== 0
      ? previousVelocity * (1 - SWIPE_VELOCITY_SMOOTHING) + instantaneous * SWIPE_VELOCITY_SMOOTHING
      : instantaneous;
    return session;
  }

  function shouldCollapseSwipe(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const offsetRaw = Number(opts.offsetY);
    const offsetY = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;
    const viewportRaw = Number(opts.viewportHeight);
    const viewportHeight = Number.isFinite(viewportRaw) && viewportRaw > 0 ? viewportRaw : 0;
    const velocityRaw = Number(opts.velocityY);
    const velocityY = Number.isFinite(velocityRaw) ? velocityRaw : 0;
    const thresholdReached = Boolean(opts.thresholdReached);

    const pastMidpoint = viewportHeight > 0 && offsetY >= viewportHeight * SWIPE_MIDPOINT_RATIO;
    const fastFlick = offsetY >= FLICK_MIN_DISTANCE && velocityY >= FLICK_VELOCITY;

    return {
      collapse: thresholdReached || pastMidpoint || fastFlick,
      pastMidpoint,
      fastFlick,
    };
  }

  const api = {
    VERSION,
    FULL_BARS,
    MINI_BARS,
    QUIET_FLOOR,
    CONTRAST_EXPONENT,
    ACTIVE_BASE,
    ACTIVE_RANGE,
    STATIC_BASE,
    STATIC_RANGE,
    STATIC_CONTRAST,
    ATTACK,
    RELEASE,
    SWIPE_MIDPOINT_RATIO,
    FLICK_MIN_DISTANCE,
    FLICK_VELOCITY,
    SWIPE_VELOCITY_SMOOTHING,
    SWIPE_VELOCITY_WINDOW_MS,
    clamp01,
    shapeWaveformTarget,
    visualizerBarScale,
    staticWaveformScale,
    sampleSwipeVelocity,
    shouldCollapseSwipe,
  };

  return api;
});
