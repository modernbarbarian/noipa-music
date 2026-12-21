const test = require('node:test');
const assert = require('node:assert/strict');
const motion = require('../player-motion.js');

test('waveform bar counts match the finer layout', () => {
  assert.equal(motion.FULL_BARS, 96);
  assert.equal(motion.MINI_BARS, 48);
});

test('shapeWaveformTarget clamps and applies quiet floor plus contrast', () => {
  assert.equal(motion.shapeWaveformTarget(-0.5), 0);
  assert.equal(motion.shapeWaveformTarget(0), 0);
  assert.equal(motion.shapeWaveformTarget(0.06), 0);
  assert.equal(motion.shapeWaveformTarget(1), 1);
  assert.equal(motion.shapeWaveformTarget(5), 1);
  assert.ok(motion.shapeWaveformTarget(0.6) > motion.shapeWaveformTarget(0.35));
});

test('strong reactive peaks are at least 35% taller than medium rises', () => {
  const medium = motion.visualizerBarScale(motion.shapeWaveformTarget(0.55));
  const strong = motion.visualizerBarScale(motion.shapeWaveformTarget(0.85));
  const quiet = motion.visualizerBarScale(motion.shapeWaveformTarget(0.15));
  assert.ok(strong >= medium * 1.35, `expected strong ${strong} >= medium ${medium} * 1.35`);
  assert.ok(medium > quiet);
  assert.ok(quiet <= 0.2);
});

test('visualizerBarScale stays within active base/range bounds', () => {
  assert.equal(motion.visualizerBarScale(0), 0.1);
  assert.equal(motion.visualizerBarScale(1), 1);
  assert.equal(motion.visualizerBarScale(-1), 0.1);
  assert.equal(motion.visualizerBarScale(2), 1);
  assert.ok(motion.visualizerBarScale(0.5) > 0.5);
});

test('static waveform is deterministic, bounded, and visibly contrasting', () => {
  const values = Array.from({ length: motion.FULL_BARS }, (_, index) => motion.staticWaveformScale(0.17, index));
  for (const value of values) {
    assert.ok(value >= 0.12 && value <= 1, `static scale ${value} out of bounds`);
  }
  assert.equal(motion.staticWaveformScale(0.17, 12), values[12]);
  const sorted = [...values].sort((a, b) => a - b);
  const max = sorted[sorted.length - 1];
  const min = sorted[0];
  const median = sorted[Math.floor(sorted.length / 2)];
  assert.ok(max >= 0.75, `expected a tall peak, got max ${max}`);
  assert.ok(min <= 0.35, `expected a low segment, got min ${min}`);
  assert.ok(max >= median * 1.35, `expected peak contrast, max ${max}, median ${median}`);
});
