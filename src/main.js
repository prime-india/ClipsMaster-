
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

const ffmpeg = new FFmpeg();

let engineReady = false;
let loadingPromise = null;
let progressCallback = () => {};

ffmpeg.on('progress', ({ progress }) => {
  const percent = Math.round(progress * 100);
  progressCallback(Math.max(0, Math.min(100, percent)));
});

ffmpeg.on('log', ({ message }) => {
  console.log('[FFmpeg]', message);
});

async function loadEngine() {
  if (engineReady) return true;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const baseURL =
      'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';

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
      wasmURL
    });

    engineReady = true;
    console.log('FFmpeg Engine Loaded Successfully');

    return true;
  })();

  try {
    return await loadingPromise;
  } catch (error) {
    loadingPromise = null;
    engineReady = false;

    throw new Error(
      'FFmpeg Engine Load Failed: ' +
      (error.message || String(error))
    );
  }
}

async function trimVideo(
  file,
  start,
  end,
  quality = '720',
  onProgress = () => {}
) {
  if (!engineReady) {
    throw new Error('FFmpeg इंजन पहले लोड करें।');
  }

  if (!file) {
    throw new Error('वीडियो फाइल नहीं मिली।');
  }

  start = Number(start);
  end = Number(end);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start
  ) {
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

    progressCallback(0);

    await ffmpeg.writeFile(
      inputName,
      await fetchFile(file)
    );

    const exitCode = await ffmpeg.exec([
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

    if (exitCode !== 0) {
      throw new Error('FFmpeg वीडियो प्रोसेस नहीं कर पाया।');
    }

    const data = await ffmpeg.readFile(outputName);

    if (!data || data.length === 0) {
      throw new Error('आउटपुट वीडियो खाली है।');
    }

    const blob = new Blob([data], {
      type: 'video/mp4'
    });

    progressCallback(100);

    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: outputName
    };

  } catch (error) {
    throw new Error(
      'Video Processing Failed: ' +
      (error.message || String(error))
    );
  } finally {
    try {
      await ffmpeg.deleteFile(inputName);
    } catch {}
  }
}

window.clipMasterEngine = {
  load: loadEngine,
  trim: trimVideo
};

console.log('ClipMaster Ready');
