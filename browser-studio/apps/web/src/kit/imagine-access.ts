export const appDownload = 'https://github.com/imagine-art/OpenHiggsfield/releases/latest';
export function localImagine() {
  return typeof location !== 'undefined' && location.protocol === 'http:' &&
    ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
}
