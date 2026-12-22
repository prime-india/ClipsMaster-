
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

const ffmpeg = new FFmpeg();

let engineReady = false;

async function loadEngine(onProgress = () => {}) {
  if (engineReady) return;

  ffmpeg.on('progress', ({ progress }) => {
    onProgress(Math.round(progress * 100));
  });

  const baseURL =
    'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd';

  await ffmpeg.load({
    coreURL: await toBlobURL(
      `${baseURL}/ffmpeg-core.js`,
      'text/javascript'
    ),
    wasmURL: await toBlobURL(
      `${baseURL}/ffmpeg-core.wasm`,
      'application/wasm'
    )
  });

  engineReady = true;
}

async function trimVideo(file, start, end, quality = '720') {
  if (!engineReady) {
    throw new Error('पहले FFmpeg इंजन लोड करें।');
  }

  start = Number(start);
  end = Number(end);

  if (!file || !Number.isFinite(start) ||
      !Number.isFinite(end) || start < 0 || end <= start) {
    throw new Error('वीडियो या टाइम सही नहीं है।');
  }

  const duration = end - start;
  const inputName = 'input_video';
  const outputName = 'clipmaster_output.mp4';

  await ffmpeg.writeFile(inputName, await
    (await import('@ffmpeg/util')).fetchFile(file));

  const height = ['360', '480', '720', '1080'].includes(String(quality))
    ? String(quality)
    : '720';

  await ffmpeg.exec([
    '-i', inputName,
    '-ss', String(start),
    '-t', String(duration),
    '-vf', `scale=-2:${height}`,
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '23',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-movflags', '+faststart',
    outputName
  ]);

  const data = await ffmpeg.readFile(outputName);

  const blob = new Blob([data], { type: 'video/mp4' });
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    filename: outputName
  };
}

window.clipMasterEngine = {
  load: loadEngine,
  trim: trimVideo
};
