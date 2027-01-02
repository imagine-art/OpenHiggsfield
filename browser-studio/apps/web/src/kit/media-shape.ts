import { picture, type Media } from './media.ts';

export async function videoSize(blob: Blob) {
  const video = document.createElement('video');
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('timeout')), 15_000);
      video.onloadedmetadata = () => { clearTimeout(timer); resolve({ width: video.videoWidth, height: video.videoHeight }); };
      video.onerror = () => { clearTimeout(timer); reject(Error('unreadable')); };
      video.preload = 'metadata';
      video.src = url;
    });
  } finally { video.removeAttribute('src'); URL.revokeObjectURL(url); }
}

/** The size of a picture or a video in its own pixels. */
export async function mediaShape(file: Pick<Media, 'kind' | 'blob' | 'name'>) {
  try {
    const size = file.kind === 'video' ? await videoSize(file.blob) : await picture(file.blob).then(bitmap => {
      const { width, height } = bitmap;
      bitmap.close();
      return { width, height };
    });
    if (size.width && size.height) return size;
  } catch { /* The message below covers every reason. */ }
  throw Error(`Could not read ${file.name}. Choose another file.`);
}
