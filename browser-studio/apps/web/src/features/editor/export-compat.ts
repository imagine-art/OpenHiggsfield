/**
 * Browser-aware export format compatibility helpers for the Editing Room.
 *
 * Keeps container, video codec, audio codec, preset, and action-gating
 * decisions aligned with the renderer's actual audio/video pipeline
 * (`audio/planning.ts`, `audio/nested-composition.ts`, `audio/linked-media.ts`,
 * and `canvas-render-orchestrator.ts`) without crossing module boundaries.
 */

export type ExportVideoContainer = 'mp4' | 'mov' | 'webm' | 'mkv';
export type ExportAudioContainer = 'mp3' | 'aac' | 'wav';
export type ExportVideoCodec = 'h264' | 'h265' | 'vp8' | 'vp9' | 'av1' | 'prores';
export type ExportClientVideoCodec = 'avc' | 'hevc' | 'vp8' | 'vp9' | 'av1';
export type ExportAudioCodec = 'aac' | 'opus' | 'mp3' | 'pcm-s16';
export type ExportQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface AudioEqLike {
  outputGainDb?: number;
  midGainDb?: number;
  band1Enabled?: boolean;
  lowCutEnabled?: boolean;
  lowEnabled?: boolean;
  lowMidEnabled?: boolean;
  highMidEnabled?: boolean;
  highEnabled?: boolean;
  band6Enabled?: boolean;
  highCutEnabled?: boolean;
}

export interface TimelineItemLike {
  id: string;
  trackId: string;
  type: string;
  from: number;
  durationInFrames: number;
  src?: string;
  mediaId?: string;
  compositionId?: string;
  linkedGroupId?: string;
  originId?: string;
  sourceStart?: number;
  trimStart?: number;
  sourceEnd?: number;
  offset?: number;
  sourceFps?: number;
  speed?: number;
  isReversed?: boolean;
  volume?: number;
  embeddedAudioMuted?: boolean;
  audioFadeIn?: number;
  audioFadeOut?: number;
  audioPitchSemitones?: number;
  audioPitchCents?: number;
  audioEqOutputGainDb?: number;
  audioEqLowGainDb?: number;
  audioEqLowMidGainDb?: number;
  audioEqMidGainDb?: number;
  audioEqHighMidGainDb?: number;
  audioEqHighGainDb?: number;
  audioEqBand1Enabled?: boolean;
  audioEqLowCutEnabled?: boolean;
  audioEqLowEnabled?: boolean;
  audioEqLowMidEnabled?: boolean;
  audioEqHighMidEnabled?: boolean;
  audioEqHighEnabled?: boolean;
  audioEqBand6Enabled?: boolean;
  audioEqHighCutEnabled?: boolean;
}

export interface TimelineTrackLike {
  id: string;
  muted?: boolean;
  visible?: boolean;
  volume?: number;
  audioEq?: AudioEqLike;
  items?: TimelineItemLike[];
}

export interface SubCompositionLike {
  tracks: TimelineTrackLike[];
  items: TimelineItemLike[];
}

export interface CompositionKeyframeLike {
  itemId: string;
  properties: ReadonlyArray<{ property: string; keyframes: readonly unknown[] }>;
}

export interface CompositionAudioLike {
  fps: number;
  durationInFrames?: number;
  tracks: readonly TimelineTrackLike[];
  transitions?: ReadonlyArray<{ leftClipId: string; rightClipId: string }>;
  keyframes?: readonly CompositionKeyframeLike[];
  busAudioEq?: AudioEqLike;
  masterBusDb?: number;
}

export interface ExportAudioAnalysisOptions {
  getComposition?: (compositionId: string) => SubCompositionLike | undefined;
  brokenMediaIds?: readonly string[];
}

export interface AudioPassthroughCandidate {
  itemId: string;
  mediaId?: string;
  src?: string;
}

export interface ProbedAudioTrackInfo {
  codec: string | null | undefined;
  firstTimestamp: number;
}

/** Maximum initial audio timestamp accepted by renderer `prepareAudioPacketCopy`. */
export const AUDIO_PASSTHROUGH_MAX_FIRST_TIMESTAMP_SECONDS = 0.001;

export interface ExportAudioAnalysis {
  hasAudibleAudio: boolean;
  /**
   * Single untouched direct segment that may qualify for audio packet-copy
   * passthrough once confirmed by actual demux (`confirmAudioPassthroughCodec`).
   */
  passthroughCandidate: AudioPassthroughCandidate | null;
}

export interface VideoContainerOptionLike {
  value: ExportVideoContainer;
  label: string;
  description: string;
  supported: boolean;
}

export interface ExportPresetLike {
  id: 'max' | 'recommended' | 'balanced' | 'small';
  labelKey: string;
  container: ExportVideoContainer;
  codec: ExportVideoCodec;
  quality: ExportQuality;
  scale: number;
}

export interface ExportSettingsLike {
  codec: ExportVideoCodec;
  quality: ExportQuality;
  resolution: { width: number; height: number };
  rateControl?: 'auto' | 'variable' | 'constant';
}

export interface ExportActionGateState {
  exportMode: 'video' | 'audio';
  smartCopyWillRun: boolean;
  hasSupportedVideoPath: boolean;
  isVideoProbePending: boolean;
  isAudioProbePending: boolean;
  isFallbackPending: boolean;
  isPreflightPending: boolean;
  preflightBlocksExport: boolean;
}

const CONTAINER_VIDEO_CODECS: Record<ExportVideoContainer, readonly ExportVideoCodec[]> = {
  mp4: ['h264', 'h265'],
  mov: ['h264', 'h265'],
  webm: ['vp9', 'vp8', 'av1'],
  mkv: ['h264', 'h265', 'vp9', 'vp8', 'av1'],
};

const CODEC_TO_CLIENT: Record<ExportVideoCodec, ExportClientVideoCodec> = {
  h264: 'avc',
  h265: 'hevc',
  vp8: 'vp8',
  vp9: 'vp9',
  av1: 'av1',
  prores: 'avc',
};

const AUDIO_BITRATE_BY_QUALITY: Record<ExportQuality, number> = {
  low: 96_000,
  medium: 192_000,
  high: 256_000,
  ultra: 320_000,
};

/** Mediabunny `OutputFormat.getSupportedAudioCodecs()` per video container. */
const CONTAINER_PASSTHROUGH_AUDIO_CODECS: Record<ExportVideoContainer, readonly string[]> = {
  mp4: [
    'aac', 'opus', 'mp3', 'vorbis', 'flac', 'ac3', 'eac3',
    'pcm-s16', 'pcm-s16be', 'pcm-s24', 'pcm-s24be', 'pcm-s32', 'pcm-s32be',
    'pcm-f32', 'pcm-f32be', 'pcm-f64', 'pcm-f64be',
  ],
  mov: [
    'aac', 'opus', 'mp3', 'vorbis', 'flac', 'ac3', 'eac3',
    'pcm-s16', 'pcm-s16be', 'pcm-s24', 'pcm-s24be', 'pcm-s32', 'pcm-s32be',
    'pcm-f32', 'pcm-f32be', 'pcm-f64', 'pcm-f64be', 'pcm-u8', 'pcm-s8', 'ulaw', 'alaw',
  ],
  webm: ['opus', 'vorbis'],
  mkv: [
    'aac', 'opus', 'mp3', 'vorbis', 'flac', 'ac3', 'eac3',
    'pcm-s16', 'pcm-s16be', 'pcm-s24', 'pcm-s24be', 'pcm-s32', 'pcm-s32be',
    'pcm-f32', 'pcm-f32be', 'pcm-f64', 'pcm-u8',
  ],
};

export function requiredMuxedAudioCodec(container: ExportVideoContainer): 'aac' | 'opus' {
  return container === 'mp4' || container === 'mov' ? 'aac' : 'opus';
}

export function requiredAudioOnlyCodec(container: ExportAudioContainer): ExportAudioCodec {
  if (container === 'mp3') return 'mp3';
  if (container === 'aac') return 'aac';
  return 'pcm-s16';
}

/**
 * Resolve the exact audio bitrate that the export pipeline will pass to the
 * audio encoder (`getAudioBitrateForQuality` in audio-only mode; muxed track
 * bitrate in video mode).
 */
export function resolveExportAudioBitrate(
  exportMode: 'video' | 'audio',
  quality: ExportQuality,
  videoAudioBitrate = 192_000,
): number {
  return exportMode === 'audio' ? AUDIO_BITRATE_BY_QUALITY[quality] : videoAudioBitrate;
}

export function normalizePassthroughAudioCodec(codec: string | undefined): string | null {
  if (!codec) return null;
  const value = codec.trim().toLowerCase();
  if (!value) return null;
  if (/^(aac|mp4a)/.test(value)) return 'aac';
  if (/^opus$/.test(value)) return 'opus';
  if (/^(mp3|mpeg)/.test(value)) return 'mp3';
  if (/^vorbis$/.test(value)) return 'vorbis';
  if (/^flac$/.test(value)) return 'flac';
  if (/^ec-?3$|^eac3$/.test(value)) return 'eac3';
  if (/^ac-?3$/.test(value)) return 'ac3';
  if (/^(pcm-|ulaw$|alaw$)/.test(value)) return value;
  return null;
}

/**
 * Confirm whether a passthrough candidate actually passes renderer
 * `prepareAudioPacketCopy` checks (real primary audio track, known codec, and
 * `Math.abs(firstTimestamp) <= 0.001`). Any missing track, non-zero initial
 * timestamp, or demux failure conservatively returns `null` so audio encoder
 * support is required.
 */
export async function confirmAudioPassthroughCodec(
  candidate: AudioPassthroughCandidate | null,
  inspectTrack: (candidate: AudioPassthroughCandidate) => Promise<ProbedAudioTrackInfo | null>,
): Promise<string | null> {
  if (!candidate) return null;
  try {
    const info = await inspectTrack(candidate);
    if (!info) return null;
    if (!Number.isFinite(info.firstTimestamp)) return null;
    if (Math.abs(info.firstTimestamp) > AUDIO_PASSTHROUGH_MAX_FIRST_TIMESTAMP_SECONDS) return null;
    return normalizePassthroughAudioCodec(info.codec ?? undefined);
  } catch {
    return null;
  }
}

export function canContainerPassthroughAudio(
  container: ExportVideoContainer,
  passthroughAudioCodec: string | null | undefined,
): boolean {
  if (!passthroughAudioCodec) return false;
  return CONTAINER_PASSTHROUGH_AUDIO_CODECS[container].includes(passthroughAudioCodec);
}

/**
 * Attach flat store items onto their tracks (useful when callers do not run
 * `convertTimelineToComposition` first).
 */
export function attachTimelineItemsToTracks<
  TTrack extends TimelineTrackLike,
  TItem extends TimelineItemLike,
>(tracks: readonly TTrack[], items: readonly TItem[]): Array<TTrack & { items: TItem[] }> {
  const byTrack = new Map<string, TItem[]>();
  for (const item of items) {
    const bucket = byTrack.get(item.trackId);
    if (bucket) bucket.push(item);
    else byTrack.set(item.trackId, [item]);
  }
  return tracks.map((track) => ({
    ...track,
    items: byTrack.get(track.id) ?? ((track.items as TItem[] | undefined) ?? []),
  }));
}

function isCompositionAudioItem(item: TimelineItemLike): boolean {
  return item.type === 'audio' && typeof item.compositionId === 'string' && item.compositionId.length > 0;
}

function isMediaPair(left: TimelineItemLike, right: TimelineItemLike): boolean {
  return (
    (left.type === 'video' && right.type === 'audio') ||
    (left.type === 'audio' && right.type === 'video')
  );
}

function heuristicTrimStart(item: TimelineItemLike): number | null {
  return item.sourceStart ?? item.trimStart ?? item.offset ?? null;
}

function isLegacyLinkedPair(anchor: TimelineItemLike, candidate: TimelineItemLike): boolean {
  if (!isMediaPair(anchor, candidate)) return false;
  if (!anchor.originId || anchor.originId !== candidate.originId) return false;
  if (!anchor.mediaId || anchor.mediaId !== candidate.mediaId) return false;
  return anchor.from === candidate.from && anchor.durationInFrames === candidate.durationInFrames;
}

function isImportedLegacyLinkedPair(anchor: TimelineItemLike, candidate: TimelineItemLike): boolean {
  if (!isMediaPair(anchor, candidate)) return false;
  if (anchor.linkedGroupId || candidate.linkedGroupId) return false;
  if (anchor.originId || candidate.originId) return false;
  if (!anchor.mediaId || anchor.mediaId !== candidate.mediaId) return false;
  if (anchor.from !== candidate.from || anchor.durationInFrames !== candidate.durationInFrames) return false;
  if (heuristicTrimStart(anchor) !== heuristicTrimStart(candidate)) return false;
  if ((anchor.sourceEnd ?? null) !== (candidate.sourceEnd ?? null)) return false;
  return (anchor.speed ?? 1) === (candidate.speed ?? 1);
}

function hasLinkedCompositionAudioCompanion(
  items: readonly TimelineItemLike[],
  anchor: TimelineItemLike,
): boolean {
  if (!anchor.linkedGroupId || !anchor.compositionId) return false;
  return items.some(
    (candidate) =>
      candidate.id !== anchor.id &&
      isCompositionAudioItem(candidate) &&
      candidate.linkedGroupId === anchor.linkedGroupId &&
      candidate.compositionId === anchor.compositionId,
  );
}

function getLinkedVideoIdsWithAudio(
  items: readonly TimelineItemLike[],
  includeImportedLegacy: boolean,
): Set<string> {
  const linked = new Set<string>();
  for (const item of items) {
    if (item.type !== 'video') continue;
    const hasCompanion = items.some((candidate) => {
      if (candidate.id === item.id || candidate.type !== 'audio') return false;
      if (item.linkedGroupId && candidate.linkedGroupId) {
        return item.linkedGroupId === candidate.linkedGroupId;
      }
      if (isLegacyLinkedPair(item, candidate)) return true;
      return includeImportedLegacy && isImportedLegacyLinkedPair(item, candidate);
    });
    if (hasCompanion) linked.add(item.id);
  }
  return linked;
}

function hasResolvableMediaSource(
  item: TimelineItemLike,
  brokenMediaIds: ReadonlySet<string>,
): boolean {
  if (typeof item.src === 'string' && item.src.length > 0) return true;
  if (typeof item.mediaId === 'string' && item.mediaId.length > 0) {
    return !brokenMediaIds.has(item.mediaId);
  }
  return false;
}

function timelineToSourceFrames(
  timelineFrames: number,
  speed: number,
  timelineFps: number,
  sourceFps: number,
): number {
  if (timelineFps <= 0 || sourceFps <= 0) return timelineFrames;
  return Math.round((timelineFrames * speed * sourceFps) / timelineFps);
}

function sourceToTimelineFrames(
  sourceFrames: number,
  speed: number,
  sourceFps: number,
  timelineFps: number,
): number {
  if (speed <= 0 || sourceFps <= 0 || timelineFps <= 0) return sourceFrames;
  return Math.round((sourceFrames * timelineFps) / (speed * sourceFps));
}

interface WrapperWindow {
  compFrom: number;
  speed: number;
  sourceFps: number;
  sourceOffset: number;
  sourceEnd: number;
}

function resolveWrapperWindow(item: TimelineItemLike, fps: number): WrapperWindow {
  const speed = item.speed ?? 1;
  const sourceFps = item.sourceFps ?? fps;
  const sourceOffset = item.sourceStart ?? item.trimStart ?? 0;
  const sourceEnd =
    item.sourceEnd ??
    sourceOffset + timelineToSourceFrames(item.durationInFrames, speed, fps, sourceFps);
  return { compFrom: item.from, speed, sourceFps, sourceOffset, sourceEnd };
}

function collectNestedAudibleCount(params: {
  wrapperItem: TimelineItemLike;
  parentMuted: boolean;
  fps: number;
  getComposition: (id: string) => SubCompositionLike | undefined;
  brokenMediaIds: ReadonlySet<string>;
  visited: Set<string>;
}): number {
  const { wrapperItem, parentMuted, fps, getComposition, brokenMediaIds, visited } = params;
  const compId = wrapperItem.compositionId;
  if (!compId || visited.has(compId)) return 0;

  const subComp = getComposition(compId);
  if (!subComp) return 0;

  const nextVisited = new Set(visited);
  nextVisited.add(compId);
  const wrapper = resolveWrapperWindow(wrapperItem, fps);
  const linkedSubCompVideoIds = getLinkedVideoIdsWithAudio(subComp.items, false);
  let count = 0;

  for (const subItem of subComp.items) {
    const subTrack = subComp.tracks.find((candidate) => candidate.id === subItem.trackId);
    const overlapStart = Math.max(subItem.from, wrapper.sourceOffset);
    const overlapEnd = Math.min(subItem.from + subItem.durationInFrames, wrapper.sourceEnd);
    if (overlapEnd <= overlapStart) continue;

    const effectiveMuted = parentMuted || (subTrack?.muted ?? false);
    if (subItem.type === 'composition' || isCompositionAudioItem(subItem)) {
      if (subItem.type === 'composition' && hasLinkedCompositionAudioCompanion(subComp.items, subItem)) {
        continue;
      }
      const effectiveStart =
        wrapper.compFrom +
        sourceToTimelineFrames(overlapStart - wrapper.sourceOffset, wrapper.speed, wrapper.sourceFps, fps);
      const effectiveEnd =
        wrapper.compFrom +
        sourceToTimelineFrames(overlapEnd - wrapper.sourceOffset, wrapper.speed, wrapper.sourceFps, fps);
      const baseSourceStart = subItem.sourceStart ?? subItem.trimStart ?? 0;
      const effectiveSourceStart =
        baseSourceStart +
        timelineToSourceFrames(
          overlapStart - subItem.from,
          subItem.speed ?? 1,
          wrapper.sourceFps,
          subItem.sourceFps ?? wrapper.sourceFps,
        );
      const nestedWrapper: TimelineItemLike = {
        ...subItem,
        from: effectiveStart,
        durationInFrames: Math.max(1, effectiveEnd - effectiveStart),
        speed: (subItem.speed ?? 1) * wrapper.speed,
        sourceStart: effectiveSourceStart,
        sourceFps: subItem.sourceFps ?? wrapper.sourceFps,
        ...(subItem.sourceEnd !== undefined && {
          sourceEnd: Math.max(
            effectiveSourceStart + 1,
            subItem.sourceEnd -
              timelineToSourceFrames(
                subItem.from + subItem.durationInFrames - overlapEnd,
                subItem.speed ?? 1,
                wrapper.sourceFps,
                subItem.sourceFps ?? wrapper.sourceFps,
              ),
          ),
        }),
      };
      count += collectNestedAudibleCount({
        wrapperItem: nestedWrapper,
        parentMuted: effectiveMuted,
        fps,
        getComposition,
        brokenMediaIds,
        visited: nextVisited,
      });
      continue;
    }

    if (subItem.type !== 'video' && subItem.type !== 'audio') continue;
    if (subItem.type === 'video' && linkedSubCompVideoIds.has(subItem.id)) continue;
    if (!hasResolvableMediaSource(subItem, brokenMediaIds)) continue;
    if (!effectiveMuted) count++;
  }

  return count;
}

function hasActiveEq(eq: AudioEqLike | undefined): boolean {
  if (!eq) return false;
  return (
    (typeof eq.outputGainDb === 'number' && eq.outputGainDb !== 0) ||
    (typeof eq.midGainDb === 'number' && eq.midGainDb !== 0) ||
    eq.band1Enabled === true ||
    eq.lowCutEnabled === true ||
    eq.lowEnabled === true ||
    eq.lowMidEnabled === true ||
    eq.highMidEnabled === true ||
    eq.highEnabled === true ||
    eq.band6Enabled === true ||
    eq.highCutEnabled === true
  );
}

function hasItemAudioProcessing(item: TimelineItemLike): boolean {
  const numericFields: Array<number | undefined> = [
    item.audioFadeIn,
    item.audioFadeOut,
    item.audioPitchSemitones,
    item.audioPitchCents,
    item.audioEqOutputGainDb,
    item.audioEqLowGainDb,
    item.audioEqLowMidGainDb,
    item.audioEqMidGainDb,
    item.audioEqHighMidGainDb,
    item.audioEqHighGainDb,
  ];
  if (numericFields.some((v) => typeof v === 'number' && v !== 0)) return true;
  const boolFields: Array<boolean | undefined> = [
    item.audioEqBand1Enabled,
    item.audioEqLowCutEnabled,
    item.audioEqLowEnabled,
    item.audioEqLowMidEnabled,
    item.audioEqHighMidEnabled,
    item.audioEqHighEnabled,
    item.audioEqBand6Enabled,
    item.audioEqHighCutEnabled,
  ];
  return boolFields.some((v) => v === true);
}

function hasVolumeKeyframes(
  keyframes: readonly CompositionKeyframeLike[] | undefined,
  itemId: string,
): boolean {
  const entry = keyframes?.find((kf) => kf.itemId === itemId);
  if (!entry) return false;
  return entry.properties.some((prop) => prop.property === 'volume' && prop.keyframes.length > 0);
}

/**
 * Analyze whether a composition has audible segments matching the renderer's
 * `audio/planning.ts` + `audio/nested-composition.ts` semantics, and whether
 * those segments qualify for audio packet-copy passthrough (requiring no audio
 * encoder for compatible containers).
 */
export function analyzeExportAudio(
  composition: CompositionAudioLike,
  options: ExportAudioAnalysisOptions = {},
): ExportAudioAnalysis {
  const tracks = composition.tracks ?? [];
  const timelineItems = tracks.flatMap((track) => track.items ?? []);
  const linkedRootVideoIds = getLinkedVideoIdsWithAudio(timelineItems, true);
  const brokenMediaIds = new Set(options.brokenMediaIds ?? []);
  const getComposition = options.getComposition;

  let audibleSegmentCount = 0;
  let loneDirectCandidate: { item: TimelineItemLike; track: TimelineTrackLike } | null = null;
  let hasNestedAudible = false;

  for (const track of tracks) {
    if (track.visible === false) continue;
    const trackMuted = track.muted === true;

    for (const item of track.items ?? []) {
      if (item.type === 'video') {
        if (linkedRootVideoIds.has(item.id)) continue;
        if (item.embeddedAudioMuted === true) continue;
        if (!hasResolvableMediaSource(item, brokenMediaIds)) continue;
        if (!trackMuted) {
          audibleSegmentCount++;
          loneDirectCandidate = { item, track };
        }
      } else if (item.type === 'audio') {
        if (isCompositionAudioItem(item)) {
          if (getComposition) {
            const nestedCount = collectNestedAudibleCount({
              wrapperItem: item,
              parentMuted: trackMuted,
              fps: composition.fps,
              getComposition,
              brokenMediaIds,
              visited: new Set(),
            });
            if (nestedCount > 0) {
              audibleSegmentCount += nestedCount;
              hasNestedAudible = true;
            }
          }
          continue;
        }
        if (!hasResolvableMediaSource(item, brokenMediaIds)) continue;
        if (!trackMuted) {
          audibleSegmentCount++;
          loneDirectCandidate = { item, track };
        }
      } else if (item.type === 'composition') {
        if (hasLinkedCompositionAudioCompanion(timelineItems, item)) continue;
        if (getComposition) {
          const nestedCount = collectNestedAudibleCount({
            wrapperItem: item,
            parentMuted: trackMuted,
            fps: composition.fps,
            getComposition,
            brokenMediaIds,
            visited: new Set(),
          });
          if (nestedCount > 0) {
            audibleSegmentCount += nestedCount;
            hasNestedAudible = true;
          }
        }
      }
    }
  }

  const hasAudibleAudio = audibleSegmentCount > 0;
  let passthroughCandidate: AudioPassthroughCandidate | null = null;

  const durationInFrames = composition.durationInFrames ?? 0;
  if (
    audibleSegmentCount === 1 &&
    !hasNestedAudible &&
    loneDirectCandidate !== null &&
    durationInFrames > 0 &&
    composition.fps > 0 &&
    (composition.masterBusDb ?? 0) === 0 &&
    !hasActiveEq(composition.busAudioEq)
  ) {
    const { item, track } = loneDirectCandidate;
    const sourceStartFrame = item.sourceStart ?? item.trimStart ?? 0;
    const totalVolume = (item.volume ?? 0) + (track.volume ?? 0);
    const inTransition = Boolean(
      composition.transitions?.some((t) => t.leftClipId === item.id || t.rightClipId === item.id),
    );
    const untouched =
      item.from === 0 &&
      item.durationInFrames === durationInFrames &&
      sourceStartFrame === 0 &&
      Math.abs((item.speed ?? 1) - 1) <= 0.0001 &&
      item.isReversed !== true &&
      totalVolume === 0 &&
      !inTransition &&
      !hasActiveEq(track.audioEq) &&
      !hasItemAudioProcessing(item) &&
      !hasVolumeKeyframes(composition.keyframes, item.id);

    if (untouched) {
      passthroughCandidate = {
        itemId: item.id,
        ...(item.mediaId ? { mediaId: item.mediaId } : {}),
        ...(item.src ? { src: item.src } : {}),
      };
    }
  }

  return { hasAudibleAudio, passthroughCandidate };
}

export function hasAudibleExportContent(
  composition: CompositionAudioLike,
  options: ExportAudioAnalysisOptions = {},
): boolean {
  return analyzeExportAudio(composition, options).hasAudibleAudio;
}

/**
 * Probe which muxed / audio-only codecs the current browser can encode at the
 * resolved export audio bitrate. Uncompressed PCM (`pcm-s16` / WAV) is always
 * available.
 */
export async function probeSupportedAudioCodecs(
  checkSupport: (
    codec: ExportAudioCodec,
    options?: { bitrate?: number; numberOfChannels?: number; sampleRate?: number },
  ) => Promise<boolean>,
  bitrate = 192_000,
): Promise<ExportAudioCodec[]> {
  const config = { bitrate, numberOfChannels: 2, sampleRate: 48_000 };
  const [aac, opus] = await Promise.all([
    checkSupport('aac', config).catch(() => false),
    checkSupport('opus', config).catch(() => false),
  ]);
  const supported: ExportAudioCodec[] = [];
  if (aac) supported.push('aac');
  if (opus) supported.push('opus');
  supported.push('pcm-s16');
  return supported;
}

/**
 * Gate video containers by video codec support and, when the timeline has
 * audible content that requires audio encoding (neither smart-copy nor
 * compatible audio packet passthrough), by the container's muxed audio codec.
 */
export function resolveVideoContainerOptionsWithAudio<T extends VideoContainerOptionLike>(
  options: readonly T[],
  supportedAudioCodecs: readonly ExportAudioCodec[] | null,
  needsAudioEncoding: boolean,
  passthroughAudioCodec: string | null = null,
): T[] {
  if (!needsAudioEncoding || supportedAudioCodecs === null) {
    return options.map((option) => ({ ...option }));
  }
  return options.map((option) => ({
    ...option,
    supported:
      option.supported &&
      (canContainerPassthroughAudio(option.value, passthroughAudioCodec) ||
        supportedAudioCodecs.includes(requiredMuxedAudioCodec(option.value))),
  }));
}

export function isAudioContainerSupported(
  container: ExportAudioContainer,
  supportedAudioCodecs: readonly ExportAudioCodec[] | null,
): boolean {
  if (container === 'wav') return true;
  if (supportedAudioCodecs === null) return true;
  return supportedAudioCodecs.includes(requiredAudioOnlyCodec(container));
}

export function resolveAudioContainerFallback(
  currentContainer: ExportAudioContainer,
  supportedAudioCodecs: readonly ExportAudioCodec[] | null,
): ExportAudioContainer | null {
  if (isAudioContainerSupported(currentContainer, supportedAudioCodecs)) return null;
  return 'wav';
}

/**
 * Keep both "Export" and "Add to queue" disabled while probes, fallback
 * transitions, or preflight checks are pending so no false-green transient
 * state can slip through.
 */
export function shouldDisableExportActions(state: ExportActionGateState): boolean {
  if (state.isPreflightPending || state.preflightBlocksExport) return true;
  if (state.isFallbackPending || state.isAudioProbePending) return true;
  if (state.exportMode !== 'video') return false;
  if (state.smartCopyWillRun) return false;
  return state.isVideoProbePending || !state.hasSupportedVideoPath;
}

function firstSupportedCodecForContainer(
  container: ExportVideoContainer,
  preferredCodec: ExportVideoCodec,
  supportedVideoCodecs: readonly ExportClientVideoCodec[] | null,
): ExportVideoCodec {
  const compatible = CONTAINER_VIDEO_CODECS[container];
  if (supportedVideoCodecs === null) {
    return compatible.includes(preferredCodec) ? preferredCodec : compatible[0]!;
  }
  if (
    compatible.includes(preferredCodec) &&
    supportedVideoCodecs.includes(CODEC_TO_CLIENT[preferredCodec])
  ) {
    return preferredCodec;
  }
  const match = compatible.find((codec) => supportedVideoCodecs.includes(CODEC_TO_CLIENT[codec]));
  return match ?? compatible[0]!;
}

/**
 * Pick the container and codec a quick preset should apply in the current
 * browser so presets stay usable when MP4/H.264 or AAC is unavailable.
 */
export function resolveExportPresetTarget(
  preset: Pick<ExportPresetLike, 'container' | 'codec'>,
  containerOptions: readonly VideoContainerOptionLike[],
  supportedVideoCodecs: readonly ExportClientVideoCodec[] | null,
): { container: ExportVideoContainer; codec: ExportVideoCodec } {
  const preferredSupported = containerOptions.some(
    (option) => option.value === preset.container && option.supported,
  );
  const container = preferredSupported
    ? preset.container
    : (containerOptions.find((option) => option.supported)?.value ?? preset.container);
  const codec = firstSupportedCodecForContainer(container, preset.codec, supportedVideoCodecs);
  return { container, codec };
}

function scaleDimension(value: number, scale: number): number {
  const scaled = Math.round(value * scale);
  return scaled % 2 === 0 ? scaled : scaled + 1;
}

/**
 * Match current export settings against presets using each preset's resolved
 * browser-compatible container and codec instead of hardcoded MP4/H.264.
 */
export function findCompatibleActivePresetId<TPreset extends ExportPresetLike>(
  presets: readonly TPreset[],
  videoContainer: ExportVideoContainer,
  settings: ExportSettingsLike,
  projectWidth: number,
  projectHeight: number,
  containerOptions: readonly VideoContainerOptionLike[],
  supportedVideoCodecs: readonly ExportClientVideoCodec[] | null,
): TPreset['id'] | null {
  const current = [
    videoContainer,
    settings.codec,
    settings.quality,
    settings.rateControl ?? 'auto',
    `${settings.resolution.width}x${settings.resolution.height}`,
  ].join('|');

  const match = presets.find((preset) => {
    const target = resolveExportPresetTarget(preset, containerOptions, supportedVideoCodecs);
    const width = scaleDimension(projectWidth, preset.scale);
    const height = scaleDimension(projectHeight, preset.scale);
    const signature = [
      target.container,
      target.codec,
      preset.quality,
      'auto',
      `${width}x${height}`,
    ].join('|');
    return signature === current;
  });

  return match ? match.id : null;
}
