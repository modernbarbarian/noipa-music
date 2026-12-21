'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const hitmo = require('../hitmo-audio.js');

const worker = 'https://noipa-audio-proxy.tuktarev99danil.workers.dev';

test('validates direct Hitmo and HitmoX hosts', () => {
  assert.equal(hitmo.isAllowedDirectAudioUrl('https://p123.hitmo.net/music/track.mp3'), true);
  assert.equal(hitmo.isAllowedDirectAudioUrl('https://d456.hitmo.net/file.mp3'), true);
  assert.equal(hitmo.isAllowedDirectAudioUrl('https://ru.hitmox.net/get/music/123/track.mp3'), true);
  assert.equal(hitmo.isAllowedDirectAudioUrl('https://cdn12.deliciousoranges.com/get/cuts/123.mp3'), true);
  assert.equal(hitmo.isAllowedDirectAudioUrl('http://p123.hitmo.net/file.mp3'), false);
  assert.equal(hitmo.isAllowedDirectAudioUrl('https://evil.example/file.mp3'), false);
  assert.equal(hitmo.isAllowedDirectAudioUrl('https://p123.hitmo.net/file.mp3#hash'), false);
});

test('builds direct-first playback candidates for Hitmo', () => {
  const track = {
    source: 'Hitmo',
    playUrl: 'https://p123.hitmo.net/music/track.mp3',
    downloadUrl: 'https://p123.hitmo.net/music/track.mp3',
  };
  const candidates = hitmo.buildAudioCandidates(track, { workerBase: worker, prefer: 'play' });
  assert.deepEqual(candidates.map((item) => item.kind), ['direct', 'proxy']);
  assert.equal(candidates[0].url, track.playUrl);
  assert.equal(candidates[1].url, `${worker}/hitmo-download?url=${encodeURIComponent(track.playUrl)}`);
});

test('builds direct-first playback and download candidates for HitmoX', () => {
  const track = {
    source: 'HitmoX',
    playUrl: 'https://ru.hitmox.net/get/music/123/track.mp3',
    downloadUrl: 'https://ru.hitmox.net/get/music/123/track.mp3',
  };
  assert.deepEqual(hitmo.buildAudioCandidates(track, { workerBase: worker }).map((item) => item.kind), ['direct', 'proxy']);
  assert.deepEqual(hitmo.buildDownloadCandidates(track, { workerBase: worker }).map((item) => item.kind), ['direct', 'proxy']);
});

test('rejects missing and unsupported URLs', () => {
  assert.equal(hitmo.directAudioUrl({ source: 'Hitmo', playUrl: '' }), '');
  assert.equal(hitmo.selectWorkerTarget({ source: 'Hitmo', playUrl: 'javascript:bad' }), 'javascript:bad');
  assert.deepEqual(hitmo.buildAudioCandidates({ source: 'Zaycev', downloadUrl: 'https://example.com/a.mp3' }, { workerBase: worker }), []);
});
