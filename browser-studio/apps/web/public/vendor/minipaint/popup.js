// Delegate the original popup callbacks so the frame can forbid inline JavaScript.
for (const event of ['click', 'change']) {
  document.addEventListener(event, ({ target }) => {
    if (target.hasAttribute('data-pop-' + event)) window.POP.onChangeEvent();
  });
}
document.addEventListener('input', ({ target }) => {
  if (!target.dataset.popRange) return;
  document.getElementById(target.dataset.popRange).textContent = Math.round(target.value * 100) / 100;
  window.POP.preview_handler();
});

// The iframe uses its own status region for cancellable editor notices.
function notice(tone) {
  return (content, seconds = 5) => {
    let tray = document.getElementById('studio-notices');
    if (!tray) {
      tray = document.createElement('div');
      tray.id = 'studio-notices';
      document.body.append(tray);
    }
    const note = document.createElement('div');
    note.className = tone;
    note.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    function setContent(value) {
      if (value instanceof Node) note.replaceChildren(value);
      else {
        const template = document.createElement('template');
        template.innerHTML = String(value);
        note.textContent = template.content.textContent;
      }
    }
    const dismiss = () => note.remove();
    setContent(content);
    tray.append(note);
    note.addEventListener('click', dismiss);
    if (seconds > 0) setTimeout(dismiss, seconds * 1000);
    return { dismiss, setContent };
  };
}
window.studioNotices = {
  error: notice('error'), success: notice('success'), message: notice('message'), warning: notice('warning'),
};
