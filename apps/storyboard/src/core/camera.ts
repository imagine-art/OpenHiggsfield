// A 2D simulation of camera moves over a still frame, used for previews.
import type { Shot } from "./model.ts";

export interface Pose {
  scale: number;
  /** Offsets as a fraction of the frame width and height. */
  x: number;
  y: number;
  rotate: number;
}

export function cameraPose(shot: Pick<Shot, "move" | "speed">, progress: number): Pose {
  const t = Math.min(1, Math.max(0, progress));
  const eased = t * t * (3 - 2 * t);
  const speed = shot.speed;
  const sweep = 0.045 * speed * (2 * eased - 1); // from one side to the other
  const pose: Pose = { scale: 1.2, x: 0, y: 0, rotate: 0 };
  switch (shot.move) {
    case "push-in": pose.scale += 0.2 * speed * eased; break;
    case "pull-out": pose.scale += 0.2 * speed * (1 - eased); break;
    case "pan-left": pose.x = sweep; break;
    case "pan-right": pose.x = -sweep; break;
    case "tilt-up": pose.y = sweep; break;
    case "tilt-down": pose.y = -sweep; break;
    case "tracking": pose.x = -sweep; pose.scale += 0.06 * speed * eased; break;
    case "orbit": pose.x = sweep; pose.rotate = 0.025 * speed * (2 * eased - 1); break;
    case "handheld":
      pose.x = 0.008 * speed * Math.sin(t * 23);
      pose.y = 0.008 * speed * Math.sin(t * 31 + 1);
      pose.rotate = 0.004 * speed * Math.sin(t * 17);
      break;
  }
  return pose;
}

/** Draws one instant of a shot. Without a reference image it draws a stand-in scene. */
export function drawShot(context: CanvasRenderingContext2D, image: HTMLImageElement | HTMLVideoElement | null, shot: Pick<Shot, "move" | "speed">, progress: number) {
  const { width, height } = context.canvas;
  const pose = cameraPose(shot, progress);
  context.save();
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.translate(width * (0.5 + pose.x), height * (0.5 + pose.y));
  context.rotate(pose.rotate);
  context.scale(pose.scale, pose.scale);
  context.translate(-width / 2, -height / 2);
  const sourceWidth = image instanceof HTMLImageElement ? image.naturalWidth : (image?.videoWidth ?? 0);
  const sourceHeight = image instanceof HTMLImageElement ? image.naturalHeight : (image?.videoHeight ?? 0);
  if (image && sourceWidth && sourceHeight) {
    const fit = Math.max(width / sourceWidth, height / sourceHeight);
    context.drawImage(image, (width - sourceWidth * fit) / 2, (height - sourceHeight * fit) / 2, sourceWidth * fit, sourceHeight * fit);
  } else {
    context.fillStyle = "#2b3a55";
    context.fillRect(0, 0, width, height * 0.62);
    context.fillStyle = "#15151a";
    context.fillRect(0, height * 0.62, width, height * 0.38);
    context.strokeStyle = "#8ea0bf";
    context.lineWidth = width / 160;
    context.beginPath();
    context.arc(width * 0.72, height * 0.42, width * 0.08, 0.2, Math.PI - 0.2);
    context.moveTo(width * 0.72, height * 0.5);
    context.lineTo(width * 0.72, height * 0.62);
    context.stroke();
    context.fillStyle = "#e8772e";
    context.fillRect(width * 0.31, height * 0.52, width * 0.04, height * 0.2);
    context.beginPath();
    context.arc(width * 0.33, height * 0.48, width * 0.022, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}
