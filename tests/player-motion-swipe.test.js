const test = require('node:test');
const assert = require('node:assert/strict');
const motion = require('../player-motion.js');

function approx(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} ~= ${expected}`);
}

test('sampleSwipeVelocity records first sample and smooths recent movement', () => {
  const session = { lastY: 0, lastAt: 0, velocityY: 0 };
  motion.sampleSwipeVelocity(session, 20, 100);
  approx(session.velocityY, 0.2);
  assert.equal(session.lastY, 20);
  assert.equal(session.lastAt, 100);

  motion.sampleSwipeVelocity(session, 40, 150);
  approx(session.velocityY, 0.33);
  assert.equal(session.lastY, 40);
  assert.equal(session.lastAt, 150);
});

test('sampleSwipeVelocity tracks upward movement as negative velocity', () => {
  const session = { lastY: 100, lastAt: 0, velocityY: 0 };
  motion.sampleSwipeVelocity(session, 60, 100);
  approx(session.velocityY, -0.4);
});

test('sampleSwipeVelocity drops stale velocity after a pause', () => {
  const session = { lastY: 0, lastAt: 1000, velocityY: 1.4 };
  motion.sampleSwipeVelocity(session, 120, 1200);
  assert.equal(session.velocityY, 0);
  assert.equal(session.lastY, 120);
  assert.equal(session.lastAt, 1200);
});

test('sampleSwipeVelocity ignores non-positive time deltas and invalid samples', () => {
  const session = { lastY: 10, lastAt: 100, velocityY: 0.5 };
  motion.sampleSwipeVelocity(session, 50, 100);
  assert.equal(session.velocityY, 0.5);
  assert.equal(session.lastY, 10);
  assert.equal(session.lastAt, 100);
  motion.sampleSwipeVelocity(session, NaN, 200);
  assert.equal(session.velocityY, 0.5);
  assert.equal(session.lastAt, 100);
});

test('shouldCollapseSwipe collapses at the midpoint of the viewport', () => {
  assert.deepEqual(
    motion.shouldCollapseSwipe({ offsetY: 400, viewportHeight: 800, velocityY: 0, thresholdReached: false }),
    { collapse: true, pastMidpoint: true, fastFlick: false }
  );
  assert.deepEqual(
    motion.shouldCollapseSwipe({ offsetY: 399, viewportHeight: 800, velocityY: 0, thresholdReached: false }),
    { collapse: false, pastMidpoint: false, fastFlick: false }
  );
});

test('shouldCollapseSwipe recognizes a fast downward flick below midpoint', () => {
  assert.deepEqual(
    motion.shouldCollapseSwipe({ offsetY: 80, viewportHeight: 800, velocityY: 0.6, thresholdReached: false }),
    { collapse: true, pastMidpoint: false, fastFlick: true }
  );
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: 48, viewportHeight: 800, velocityY: 0.55, thresholdReached: false }).collapse,
    true
  );
});

test('shouldCollapseSwipe rejects short diagonal-jitter flicks and slow drags', () => {
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: 47, viewportHeight: 800, velocityY: 1.2, thresholdReached: false }).collapse,
    false
  );
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: 80, viewportHeight: 800, velocityY: 0.54, thresholdReached: false }).collapse,
    false
  );
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: 150, viewportHeight: 800, velocityY: 0.2, thresholdReached: false }).collapse,
    false
  );
});

test('shouldCollapseSwipe honors a latched midpoint threshold and clamps invalid values', () => {
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: 50, viewportHeight: 800, velocityY: 0, thresholdReached: true }).collapse,
    true
  );
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: -40, viewportHeight: 800, velocityY: 2, thresholdReached: false }).collapse,
    false
  );
  assert.equal(
    motion.shouldCollapseSwipe({ offsetY: 20, viewportHeight: 0, velocityY: 0, thresholdReached: false }).collapse,
    false
  );
});
