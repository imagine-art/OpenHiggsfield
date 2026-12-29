import { moveId, poseAt } from '@openhiggsfield/catalog';
import type { ModelSpec, Project, Shot } from '@openhiggsfield/contracts';
import { sceneFor, scenePicture } from '@openhiggsfield/scenes';
import { asset, newShot } from '@openhiggsfield/studio-core';
import { ratioOf } from '../../kit/local.ts';
import { input, toMedia, type Media } from '../../kit/media.ts';
import { run } from '../../kit/studio.ts';

/** A fast blocking sketch reuses the local scene renderer. It has no identity conditioning. */
export async function sketch(shot: Shot, look: string, aspect: string, variation = true) {
  const scene = sceneFor(shot.action, look);
  const ratio = ratioOf(aspect);
  const seed = variation ? Math.random() : scene.seed;
  const pose = poseAt(moveId(shot.move), .5, shot.speed);
  const zoom = { wide: 1.1, medium: 1, 'close-up': .68, insert: .5 }[shot.framing];
  return scenePicture({ ...scene, seed }, Math.round(1280 * Math.min(1, ratio)), Math.round(1280 / Math.max(1, ratio)),
    { ...pose, orbit: pose.orbit + (seed - .5) * 32, zoom: pose.zoom * zoom });
}

export async function renderStill(shot: Shot, look: string, aspect: string, model: ModelSpec, guide: Media | undefined, signal: AbortSignal) {
  const prompt = [shot.framing + ' shot', shot.action.trim(), look.trim()].filter(Boolean).join('. ');
  const result = await run({ model, prompt, aspect, resolution: 'draft', ...(guide && { references: [input(guide)!] }) }, 'storyboard', { signal });
  signal.throwIfAborted();
  if (!result || result.status !== 'done' || !result.assetId) throw Error(result?.error || 'No picture was returned. Check local setup and retry this shot.');
  const blob = await asset(result.assetId);
  if (!blob) throw Error('This picture is no longer in your Library.');
  return toMedia(blob, shot.title, result.assetId);
}

/** Copy only planning fields. A storyboard draft cannot change the original film's shots or casts. */
export async function copyBoard(project: Project) {
  const shots: Shot[] = [];
  const images: Record<string, Media> = {};
  const refs: Media[] = [];
  const load = async (id: string, name: string) => {
    const blob = await asset(id);
    if (!blob || !blob.type.startsWith('image/')) throw Error('One of the pictures is missing. Your current draft is unchanged.');
    return toMedia(blob, name, id);
  };
  try {
    for (const old of project.shots) {
      const { title, action, framing, move, speed, durationSec } = old;
      const shot = newShot({ title, action, framing, move, speed, durationSec: Math.min(12, Math.max(1, Math.round(durationSec))) });
      shots.push(shot);
      if (old.imageId) images[shot.id] = await load(old.imageId, title);
    }
    for (const person of project.characters) if (person.imageId) refs.push(await load(person.imageId, person.name));
    return { shots, images, refs };
  } catch (e) {
    for (const m of [...Object.values(images), ...refs]) URL.revokeObjectURL(m.url);
    throw e;
  }
}
