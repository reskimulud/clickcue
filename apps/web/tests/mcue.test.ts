import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import {
  base64ToBytes,
  buildMcue,
  bytesToBase64,
  parseMcue,
  sha256Hex,
} from '../src/lib/mcue';
import type { CueAudio, Project } from '../src/lib/types';

function projectWithAudio(): { project: Project; audio: Record<string, CueAudio> } {
  const audio: Record<string, CueAudio> = {
    used: { mimeType: 'audio/mpeg', base64: bytesToBase64(new TextEncoder().encode('audio-1')) },
    unused: { mimeType: 'audio/mpeg', base64: bytesToBase64(new TextEncoder().encode('audio-2')) },
  };
  const project: Project = {
    format: 1,
    id: 'p1',
    updatedAt: '2026-01-01T00:00:00.000Z',
    audio: { used: { mimeType: 'audio/mpeg' }, unused: { mimeType: 'audio/mpeg' } },
    song: {
      title: 'Lagu',
      reference: { name: 'backing.mp3', size: 10, sha256: 'abc' },
      referenceGain: 1.25,
      clickGain: 1.1,
      cueGain: 0.8,
      referenceOffset: -1.25,
      sections: [
        { id: 's1', name: 'Verse', bpm: 100, beatsPerBar: 4, beatUnit: 4, bars: 4, subdivision: 1 },
      ],
      cues: [
        { id: 'c1', sectionId: 's1', bar: 2, beat: 1, text: 'Reff', languageCode: 'id-ID', voice: '', speakingRate: 1, gain: 1, pan: 0, audioKey: 'used' },
        { id: 'c2', sectionId: 's1', bar: 3, beat: 1, text: 'Belum render', languageCode: 'id-ID', voice: '', speakingRate: 1, gain: 1, pan: 0, audioKey: 'missing' },
      ],
    },
  };
  return { project, audio };
}

test('base64 and bytes roundtrip', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 255, 128]);
  assert.deepEqual(Array.from(base64ToBytes(bytesToBase64(bytes))), Array.from(bytes));
});

test('buildMcue -> parseMcue preserves project and used audio', () => {
  const { project, audio } = projectWithAudio();
  const bytes = buildMcue(project, audio);
  const bundle = parseMcue(bytes);

  assert.equal(bundle.project.song.title, 'Lagu');
  assert.deepEqual(bundle.project.song.reference, { name: 'backing.mp3', size: 10, sha256: 'abc' });
  assert.equal(bundle.project.song.referenceGain, 1.25);
  assert.equal(bundle.project.song.clickGain, 1.1);
  assert.equal(bundle.project.song.cueGain, 0.8);
  assert.equal(bundle.project.song.referenceOffset, -1.25);
  assert.deepEqual(Object.keys(bundle.audio), ['used']);
  assert.deepEqual(Array.from(base64ToBytes(bundle.audio.used!.base64)), Array.from(new TextEncoder().encode('audio-1')));
  assert.equal(bundle.project.song.cues[0]!.audioKey, 'used');
  // cue with missing audio is cleaned so the UI asks for a re-render
  assert.equal(bundle.project.song.cues[1]!.audioKey, undefined);
  assert.equal(Object.keys(bundle.project.audio).length, 1);
});

test('parseMcue rejects corrupt files, missing project.json, or foreign versions', () => {
  assert.throws(() => parseMcue(new Uint8Array([1, 4, 5, 6])), /valid/);
  const emptyZip = zipSync({ 'lain.txt': strToU8('x') });
  assert.throws(() => parseMcue(emptyZip), /project\.json/);
  const future = zipSync({
    'project.json': strToU8(JSON.stringify({ format: 2, id: 'x', song: { sections: [] } })),
  });
  assert.throws(() => parseMcue(future), /Unsupported project version/);
});

test('parseMcue cleans rogue fields and ignores unsafe audio entries', () => {
  const files: Record<string, Uint8Array> = {
    'project.json': strToU8(
      JSON.stringify({
        format: 1,
        id: 'x',
        song: {
          title: 42,
          sections: [{ id: 's1', bpm: 'cepat', bars: -5 }, { name: 'tanpa id' }],
          cues: [
            { id: 'c1', sectionId: 's1', text: 'ok', audioKey: 'aman', bar: 9999, languageCode: 'ID!!' },
            { id: 'c2', sectionId: 'hantu', text: 'buang' },
            { id: 'c3', sectionId: 's1', text: 'kunci jahat', audioKey: '../jahat' },
          ],
          reference: { name: 1 },
        },
        audio: { aman: { mimeType: 'audio/mpeg' }, '../jahat': { mimeType: 'audio/mpeg' } },
      }),
    ),
    'audio/aman.mp3': strToU8('a'),
    '../jahat.mp3': strToU8('b'),
  };
  const bundle = parseMcue(zipSync(files));
  const song = bundle.project.song;
  assert.equal(song.title, 'Song');
  assert.deepEqual(song.sections.map((s) => [s.id, s.bpm, s.bars]), [['s1', 120, 1]]);
  assert.deepEqual(song.cues.map((c) => [c.id, c.languageCode, c.bar, c.audioKey]), [
    ['c1', 'id-ID', 999, 'aman'],
    ['c3', 'id-ID', 1, undefined],
  ]);
  assert.equal(song.reference, null);
  assert.equal(song.referenceOffset, 0);
  // Legacy projects without gain fields use defaults.
  assert.equal(song.referenceGain, 0.7);
  assert.equal(song.clickGain, 1);
  assert.equal(song.cueGain, 1);
  assert.deepEqual(Object.keys(bundle.audio), ['aman']);
});

test('parseMcue clamps bus gains to 0..1.5', () => {
  const parseGains = (gains: Record<string, unknown>) => {
    const bytes = zipSync({
      'project.json': strToU8(
        JSON.stringify({
          format: 1,
          id: 'x',
          song: { sections: [], ...gains },
        }),
      ),
    });
    const song = parseMcue(bytes).project.song;
    return [song.clickGain, song.cueGain, song.referenceGain];
  };
  assert.deepEqual(parseGains({ clickGain: 99, cueGain: -5, referenceGain: 'x' }), [1.5, 0, 0.7]);
  assert.deepEqual(parseGains({ clickGain: 0.5, cueGain: 1.4, referenceGain: 3 }), [0.5, 1.4, 1.5]);
});

test('parseMcue clamps referenceOffset to ±3600 seconds', () => {
  const parseOffset = (referenceOffset: unknown) => {
    const bytes = zipSync({
      'project.json': strToU8(
        JSON.stringify({
          format: 1,
          id: 'x',
          song: { sections: [], referenceOffset },
        }),
      ),
    });
    return parseMcue(bytes).project.song.referenceOffset;
  };
  assert.equal(parseOffset(99999), 3600);
  assert.equal(parseOffset(-99999), -3600);
  assert.equal(parseOffset('bukan angka'), 0);
  assert.equal(parseOffset(2.5), 2.5);
});

test('sha256Hex is consistent and differs for different inputs', async () => {
  const a = await sha256Hex('halo');
  const b = await sha256Hex('halo');
  const c = await sha256Hex('halo ');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});
