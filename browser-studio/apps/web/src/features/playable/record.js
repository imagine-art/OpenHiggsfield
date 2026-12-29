// Loaded only inside the studio's opaque sandbox. No access to studio storage.
function previewMessage(event, extra) {
  parent.postMessage({playable:event,...extra}, '*');
}
function triggerCta() {
  previewMessage('destination');
}
function previewTools(canvas) {
  let recorder;
  window.addEventListener('message', event => {
    if (event.source !== parent) return;
    if (event.data === 'finish') {
      if (recorder?.state === 'recording') recorder.stop();
      return;
    }
    if (event.data !== 'record' || recorder) return;
    let stream;
    const stop = () => {
      stream?.getTracks().forEach(track => track.stop());
      recorder = null;
    };
    try {
      stream = canvas.captureStream(30);
      recorder = new MediaRecorder(stream);
      const parts = [];
      const timer = setTimeout(() => { if (recorder?.state === 'recording') recorder.stop(); },90000);
      recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      recorder.onerror = () => { clearTimeout(timer); stop(); previewMessage('failed'); };
      recorder.onstop = () => {
        clearTimeout(timer);
        if (!recorder) return;
        const type = recorder.mimeType || parts[0]?.type;
        if (parts.length && type?.startsWith('video/')) previewMessage('clip',{blob:new Blob(parts,{type})});
        else previewMessage('failed');
        stop();
      };
      recorder.start(1000);
      previewMessage('recording');
    } catch { stop(); previewMessage('failed'); }
  });
  previewMessage('ready',{recording:typeof MediaRecorder === 'function' && typeof canvas.captureStream === 'function'});
}
