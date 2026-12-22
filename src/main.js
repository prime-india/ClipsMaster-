
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

const ffmpeg = new FFmpeg();

let engineReady = false;
let loadingPromise = null;
let progressCallback = () => {};

ffmpeg.on('progress', ({ progress }) => {
  progressCallback(Math.max(0, Math.min(100, Math.round(progress * 100))));
});

async function loadEngine() {
  if (engineReady) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const baseURL =
      'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd';

    const coreURL = await toBlobURL(
      `${baseURL}/ffmpeg-core.js`,
      'text/javascript'
    );

    const wasmURL = await toBlobURL(
      `${baseURL}/ffmpeg-core.wasm`,
      'application/wasm'
    );

    await ffmpeg.load({
      coreURL,
      wasmURL
    });

    engineReady = true;
  })();

  try {
    await loadingPromise;
  } catch (error) {
    loadingPromise = null;
    throw new Error(
      'FFmpeg लोड नहीं हुआ। इंटरनेट कनेक्शन जाँचें। ' +
      (error.message || '')
    );
  }
}

async function trimVideo(file, start, end, quality, onProgress) {
  if (!engineReady) {
    throw new Error('पहले FFmpeg इंजन लोड करें।');
  }

  if (!file) {
    throw new Error('वीडियो फाइल नहीं मिली।');
  }

  start = Number(start);
  end = Number(end);

  if (!Number.isFinite(start) || !Number.isFinite(end) ||
      start < 0 || end <= start) {
    throw new Error('Start और End Time सही नहीं हैं।');
  }

  const allowed = ['360', '480', '720', '1080'];
  const height = allowed.includes(String(quality))
    ? String(quality)
    : '720';

  const inputName = 'clipmaster_input.mp4';
  const outputName = 'clipmaster_output.mp4';

  progressCallback = typeof onProgress === 'function'
    ? onProgress
    : () => {};

  try {
    try {
      await ffmpeg.deleteFile(inputName);
    } catch {}

    try {
      await ffmpeg.deleteFile(outputName);
    } catch {}

    await ffmpeg.writeFile(inputName, await fetchFile(file));

    await ffmpeg.exec([
      '-i', inputName,
      '-ss', String(start),
      '-t', String(end - start),
      '-vf', `scale=-2:${height}`,
      '-map', '0:v:0',
      '-map', '0:a?',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '23',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      outputName
    ]);

    const data = await ffmpeg.readFile(outputName);

    const blob = new Blob([data], {
      type: 'video/mp4'
    });

    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: outputName
    };

  } catch (error) {
    throw new Error(
      'वीडियो प्रोसेस नहीं हुआ: ' + (error.message || error)
    );
  }
}

window.clipMasterEngine = {
  load: loadEngine,
  trim: trimVideo
};

console.log('ClipMaster FFmpeg module ready');
