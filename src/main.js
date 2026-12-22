
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import workerURL from '@ffmpeg/ffmpeg/dist/esm/worker.js?url';

const ffmpeg = new FFmpeg();

let engineReady = false;
let loadingPromise = null;
let progressCallback = () => {};

ffmpeg.on('progress', ({ progress }) => {
  progressCallback(Math.round(progress * 100));
});

async function loadEngine() {
  if (engineReady) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const baseURL =
      'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';

    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(
        `${baseURL}/ffmpeg-core.js`,
        'text/javascript'
      ),
      toBlobURL(
        `${baseURL}/ffmpeg-core.wasm`,
        'application/wasm'
      )
    ]);

    await ffmpeg.load({
      coreURL,
      wasmURL,
      classWorkerURL: workerURL
    });

    engineReady = true;
  })();

  try {
    await loadingPromise;
  } catch (error) {
    loadingPromise = null;
    throw error;
  }
}

async function trimVideo(file, start, end, quality = '720', onProgress) {
  if (!engineReady) {
    throw new Error('पहले FFmpeg इंजन लोड करें।');
  }

  progressCallback = typeof onProgress === 'function'
    ? onProgress
    : () => {};

  start = Number(start);
  end = Number(end);

  if (!file || start < 0 || end <= start) {
    throw new Error('वीडियो या टाइम सही नहीं है।');
  }

  const height = ['360','480','720','1080'].includes(String(quality))
    ? String(quality)
    : '720';

  const inputName = 'input_video';
  const outputName = 'clipmaster_output.mp4';

  try {
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    await ffmpeg.exec([
      '-i', inputName,
      '-ss', String(start),
      '-t', String(end - start),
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

    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: outputName
    };

  } catch (error) {
    throw new Error('वीडियो कटिंग में समस्या: ' + error.message);
  }
}

window.clipMasterEngine = {
  load: loadEngine,
  trim: trimVideo
};

console.log('ClipMaster Engine Ready');
