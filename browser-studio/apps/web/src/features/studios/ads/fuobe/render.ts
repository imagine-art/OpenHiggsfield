// Adapted from workingprototype/Fuobe bad7364c, MIT (licenses/fuobe.txt).
// From src/components/ads/render.ts. Use local fonts and caller-owned bitmaps.
import type { AdPlan, TextBox } from './layout.ts';
let measureCtx: CanvasRenderingContext2D | null = null;
export function measureText(text: string, font: string) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) throw Error('Open this project in a browser with drawing support.');
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawText(ctx: CanvasRenderingContext2D, t: TextBox) {
  ctx.font = t.font;
  ctx.fillStyle = t.color;
  ctx.textBaseline = "top";
  ctx.textAlign = t.align === "center" ? "center" : "left";
  t.lines.forEach((line, i) => ctx.fillText(line, t.x, t.y + i * t.lineHeight + (t.lineHeight - t.size) / 2));
}

export function drawPlan(ctx: CanvasRenderingContext2D, plan: AdPlan, image: CanvasImageSource | null, logo: CanvasImageSource | null) {
  ctx.save();
  ctx.fillStyle = plan.bg;
  ctx.fillRect(0, 0, plan.w, plan.h);
  if (plan.image && image) {
    ctx.save();
    if (plan.image.radius) {
      rounded(ctx, plan.image.x, plan.image.y, plan.image.w, plan.image.h, plan.image.radius);
      ctx.clip();
    }
    ctx.drawImage(image, plan.image.sx, plan.image.sy, plan.image.sw, plan.image.sh, plan.image.x, plan.image.y, plan.image.w, plan.image.h);
    ctx.restore();
  }
  if (plan.panel) {
    ctx.fillStyle = plan.panel.color;
    ctx.fillRect(plan.panel.x, plan.panel.y, plan.panel.w, plan.panel.h);
  }
  if (plan.scrim) {
    const g = ctx.createLinearGradient(0, plan.scrim.y, 0, plan.scrim.y + plan.scrim.h);
    g.addColorStop(0, plan.scrim.from);
    g.addColorStop(1, plan.scrim.to);
    ctx.fillStyle = g;
    ctx.fillRect(plan.scrim.x, plan.scrim.y, plan.scrim.w, plan.scrim.h);
  }
  if (plan.logo && logo) ctx.drawImage(logo, plan.logo.x, plan.logo.y, plan.logo.w, plan.logo.h);
  if (plan.brand) drawText(ctx, plan.brand);
  drawText(ctx, plan.headline);
  if (plan.body) drawText(ctx, plan.body);
  if (plan.cta) {
    ctx.fillStyle = plan.cta.color;
    rounded(ctx, plan.cta.x, plan.cta.y, plan.cta.w, plan.cta.h, plan.cta.radius);
    ctx.fill();
    drawText(ctx, plan.cta.text);
  }
  ctx.restore();
}
