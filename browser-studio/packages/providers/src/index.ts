import { device } from './adapters/device.ts';
import { launcherImage } from './adapters/launcher-image.ts';
export { launcherImage, preferredImage } from './adapters/launcher-image.ts';
export { deviceModels, inspectDevice, installModel, isTurbo, turbo, turboSize, isWan, wan, startDesktop, editSelection, type Device, type DeviceChoice, type VideoChoice } from './adapters/device.ts';
/** Every place a picture, clip, voice or answer can come from. To add one: write a module in adapters/ and list it here. */
import type { Provider } from '@openhiggsfield/contracts';
import { browserVoice } from './adapters/browser-voice.ts';
import { browserImage } from './adapters/browser-image.ts';
import { chatServer } from './adapters/chat-server.ts';
import { comfyui } from './adapters/comfyui.ts';
import { elevenlabs } from './adapters/elevenlabs.ts';
import { fal } from './adapters/fal.ts';
import { computerVoice, replicate } from './adapters/helper.ts';
export { imagineModels, connectImagine } from './adapters/imagineart.ts';
import { imagineart } from './adapters/imagineart.ts';
import { openrouter } from './adapters/openrouter.ts';

export const PROVIDERS: Provider[] = [device, browserVoice, imagineart, comfyui, browserImage, openrouter, fal, replicate, elevenlabs, computerVoice, chatServer, launcherImage];
export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id);
export { browserSpeech } from './adapters/browser-voice.ts';
export { pixelArt } from './adapters/browser-image.ts';
export { inputFor, mediaConflict, missing, specFrom, type Field } from './spec.ts';
export { trainingOptions, train } from './adapters/training.ts';
export { LOCAL_MODELS, inspectComputer, inspectWorkflow } from './adapters/comfyui.ts';
export { dub } from './adapters/dubbing.ts';
export { voiceTake, voiceSetup, type VoiceTake } from './adapters/voice-take.ts';
export { trainIdentity, resumeIdentity, portrait, collectPortrait, turboBase, type TrainedIdentity, type IdentitySettings } from './adapters/identity.ts';
