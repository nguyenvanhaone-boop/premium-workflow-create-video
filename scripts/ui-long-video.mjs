import {mkdir, readFile, writeFile, rename} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';

export function partIndex(index) {
  if (!Number.isInteger(index) || index < 0 || index >= 1000) throw new Error('Invalid audio part index');
  return String(index).padStart(4, '0');
}

/**
 * How far past the end of its audio a transcript timestamp may fall. Whisper often places the
 * last word a few tenths of a second after the audio ends (27.32 s on a 27.00 s part was seen in
 * production); such stamps are clamped to the part's end. Further off, the transcript does not
 * belong to this audio and the merge fails.
 */
export const STAMP_OVERSHOOT = 1.5;

export function mergeTimelines(parts) {
  let offset = 0;
  const words = [], segments = [];
  for (const part of parts) {
    if (!Number.isFinite(part.duration) || part.duration <= 0 || !part.words?.length) throw new Error('Invalid audio part duration or timestamps');
    const shift = (item) => {
      if (!Number.isFinite(item.start) || !Number.isFinite(item.end) || item.start < 0 || item.end < item.start || item.start > part.duration + STAMP_OVERSHOOT || item.end > part.duration + STAMP_OVERSHOOT) throw new Error('Invalid part timestamp');
      return {...item, start: offset + Math.min(item.start, part.duration), end: offset + Math.min(item.end, part.duration)};
    };
    words.push(...part.words.map(shift));
    segments.push(...(part.segments || []).map(shift));
    offset += part.duration;
  }
  return {duration: offset, words, segments};
}

function command(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {stdio: ['ignore', 'pipe', 'pipe']});
    let out = '', err = '';
    child.stdout.on('data', c => out += c);
    child.stderr.on('data', c => err = (err + c).slice(-2000));
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(out.trim()) : reject(new Error(`${bin}: ${err}`)));
  });
}

export async function audioDuration(file) {
  return Number(await command('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file]));
}

export async function finalizeAudio(root, slug, count) {
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error('Invalid audio part count');
  const folder = path.join(root, 'public', slug);
  const parts = [];
  const pcmFiles = [];
  for (let i = 0; i < count; i++) {
    const part = path.join(folder, 'parts', partIndex(i));
    const transcript = JSON.parse(await readFile(path.join(part, 'timeline.json'), 'utf8'));
    // Decode each MP3 separately to remove encoder padding before concatenation.
    const wav = path.join(part, 'voice.wav');
    await command('ffmpeg', ['-v', 'error', '-y', '-i', path.join(part, 'voice.mp3'), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
    parts.push({...transcript, duration: await audioDuration(wav)});
    pcmFiles.push(`file 'parts/${partIndex(i)}/voice.wav'`);
  }
  const timeline = mergeTimelines(parts);
  await mkdir(folder, {recursive: true});
  const list = path.join(folder, 'audio-parts.txt');
  await writeFile(list, pcmFiles.join('\n'));
  const output = path.join(folder, 'voice.pending.mp3');
  await command('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '1', '-i', list, '-c:a', 'libmp3lame', '-b:a', '128k', output]);
  await rename(output, path.join(folder, 'voice.mp3'));
  await writeFile(path.join(folder, 'timeline.json'), JSON.stringify(timeline));
  return timeline;
}
