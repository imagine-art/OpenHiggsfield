/*
 * Adapted from ReyBits playable-ads src/engine/{core,input,scene,renderer}.ts
 * https://github.com/reybits/playable-ads/tree/65fae7fdd235fc7ab5e835c0090efec9a49572e8
 * MIT © 2026 ReyBits, see reybits-LICENSE.txt. Standalone classic script,
 * fixed-size recording surface, pointer queue and pauseable scene clock.
 */
function createEngine(canvas) {
  const ctx = canvas.getContext('2d');
  const scenes = new Map();
  let current, lastTime, frame;
  const presses = [];
  let running = false;
  function go(name) {
    const next = scenes.get(name);
    if (!next) return;
    current?.exit?.();
    current = next;
    current.enter?.();
  }
  function loop(time) {
    if (!running) return;
    const dt = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    current?.update(dt, presses.shift());
    current?.draw(ctx);
    frame = requestAnimationFrame(loop);
  }
  function play(on) {
    if (running === on) return;
    running = on;
    if (on) {
      lastTime = performance.now();
      frame = requestAnimationFrame(loop);
    } else {
      presses.length = 0;
      cancelAnimationFrame(frame);
    }
  }
  canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    if (!running) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * canvas.width / rect.width;
    const y = (event.clientY - rect.top) * canvas.height / rect.height;
    presses.push({x, y, inside: (a,b,w,h) => x >= a && x < a+w && y >= b && y < b+h});
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  function text(value, x, y, opts = {}) {
    ctx.font = opts.font ?? '24px sans-serif';
    ctx.fillStyle = opts.color ?? '#fff';
    ctx.textAlign = opts.align ?? 'center';
    ctx.textBaseline = opts.baseline ?? 'middle';
    ctx.fillText(value, x, y, opts.maxWidth);
  }
  function box(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.lineTo(x+w-r,y);
    ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r);
    ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h);
    ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r);
    ctx.quadraticCurveTo(x,y,x+r,y);
    ctx.closePath();
    ctx.fill();
  }
  function circle(x,y,r,color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
  }
  function clear(color) {
    ctx.fillStyle = color;
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
  return {ctx, text, box, circle, clear, play, go, add: (name,scene) => scenes.set(name,scene)};
}
