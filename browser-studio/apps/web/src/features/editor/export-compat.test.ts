import { describe, expect, test, vi } from 'vitest';
import { ending, fileName } from '../../kit/media.ts';
import {
  analyzeExportAudio,
  attachTimelineItemsToTracks,
  canContainerPassthroughAudio,
  confirmAudioPassthroughCodec,
  findCompatibleActivePresetId,
  hasAudibleExportContent,
  isAudioContainerSupported,
  probeSupportedAudioCodecs,
  requiredAudioOnlyCodec,
  requiredMuxedAudioCodec,
  resolveAudioContainerFallback,
  resolveExportAudioBitrate,
  resolveExportPresetTarget,
  resolveVideoContainerOptionsWithAudio,
  shouldDisableExportActions,
  type ExportPresetLike,
  type SubCompositionLike,
  type TimelineItemLike,
  type VideoContainerOptionLike,
} from './export-compat.ts';

const PRESETS: ExportPresetLike[] = [
  { id: 'max', labelKey: 'max', container: 'mp4', codec: 'h264', quality: 'ultra', scale: 1 },
  { id: 'recommended', labelKey: 'recommended', container: 'mp4', codec: 'h264', quality: 'medium', scale: 1 },
  { id: 'balanced', labelKey: 'balanced', container: 'mp4', codec: 'h264', quality: 'medium', scale: 0.666 },
  { id: 'small', labelKey: 'small', container: 'mp4', codec: 'h264', quality: 'low', scale: 0.5 },
];

function containerOptions(supported: Record<'mp4' | 'mov' | 'webm' | 'mkv', boolean>): VideoContainerOptionLike[] {
  return (['mp4', 'mov', 'webm', 'mkv'] as const).map((value) => ({
    value,
    label: value.toUpperCase(),
    description: value,
    supported: supported[value],
  }));
}

function item(overrides: Partial<TimelineItemLike> & Pick<TimelineItemLike, 'id' | 'trackId' | 'type'>): TimelineItemLike {
  return {
    from: 0,
    durationInFrames: 120,
    ...overrides,
  };
}

describe('Editing Room export-format compatibility', () => {
  test('attaches flat store items onto tracks', () => {
    const tracks = [
      { id: 't-video', muted: false },
      { id: 't-audio', muted: false },
      { id: 't-empty', muted: false },
    ];
    const items = [
      item({ id: 'v1', trackId: 't-video', type: 'video', mediaId: 'm1' }),
      item({ id: 'a1', trackId: 't-audio', type: 'audio', mediaId: 'm2' }),
    ];

    const populated = attachTimelineItemsToTracks(tracks, items);
    expect(populated[0]?.items.map((x) => x.id)).toEqual(['v1']);
    expect(populated[1]?.items.map((x) => x.id)).toEqual(['a1']);
    expect(populated[2]?.items).toEqual([]);
  });

  test('matches renderer audio planning for hidden/muted tracks, linked companions, missing sources, and image-only projects', () => {
    // Image/text-only project is silent.
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'i1', trackId: 't1', type: 'image', mediaId: 'img' })] }],
      }),
    ).toBe(false);

    // Hidden track (visible: false) is skipped by audio/planning.ts even if unmuted.
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [{ id: 't1', visible: false, muted: false, items: [item({ id: 'a1', trackId: 't1', type: 'audio', mediaId: 's1' })] }],
      }),
    ).toBe(false);

    // Muted track or embeddedAudioMuted video produces no audible segments.
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [{ id: 't1', visible: true, muted: true, items: [item({ id: 'v1', trackId: 't1', type: 'video', mediaId: 'm1' })] }],
      }),
    ).toBe(false);
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'v1', trackId: 't1', type: 'video', mediaId: 'm1', embeddedAudioMuted: true })] }],
      }),
    ).toBe(false);

    // Missing src + missing/broken mediaId produces no audible segment.
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'v1', trackId: 't1', type: 'video', src: '' })] }],
      }),
    ).toBe(false);
    expect(
      hasAudibleExportContent(
        {
          fps: 30,
          durationInFrames: 120,
          tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'a1', trackId: 't1', type: 'audio', mediaId: 'broken-1' })] }],
        },
        { brokenMediaIds: ['broken-1'] },
      ),
    ).toBe(false);

    // Linked video->audio companion: video embedded audio is delegated to its linked audio item.
    // If the audio track is muted/hidden, the pair is silent even when the video track is visible & unmuted.
    const linkedVideo = item({ id: 'v1', trackId: 'tv', type: 'video', mediaId: 'm1', linkedGroupId: 'g1' });
    const linkedAudio = item({ id: 'a1', trackId: 'ta', type: 'audio', mediaId: 'm1', linkedGroupId: 'g1' });
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [
          { id: 'tv', visible: true, muted: false, items: [linkedVideo] },
          { id: 'ta', visible: true, muted: true, items: [linkedAudio] },
        ],
      }),
    ).toBe(false);
    // Conversely, if the video track is hidden but the linked audio track is visible & unmuted, it IS audible.
    expect(
      hasAudibleExportContent({
        fps: 30,
        durationInFrames: 120,
        tracks: [
          { id: 'tv', visible: false, muted: false, items: [linkedVideo] },
          { id: 'ta', visible: true, muted: false, items: [linkedAudio] },
        ],
      }),
    ).toBe(true);
  });

  test('detects nested composition audio (including linked companions, window clipping, inherited mute, and cycle safety)', () => {
    const subComps = new Map<string, SubCompositionLike>([
      [
        'sub-audible',
        {
          tracks: [{ id: 'st1', muted: false }],
          items: [item({ id: 'sa1', trackId: 'st1', type: 'audio', mediaId: 'm-sub', from: 30, durationInFrames: 60 })],
        },
      ],
      [
        'sub-muted',
        {
          tracks: [{ id: 'st1', muted: true }],
          items: [item({ id: 'sa1', trackId: 'st1', type: 'audio', mediaId: 'm-sub' })],
        },
      ],
      [
        'sub-cycle',
        {
          tracks: [{ id: 'st1', muted: false }],
          items: [item({ id: 'sc1', trackId: 'st1', type: 'composition', compositionId: 'sub-cycle' })],
        },
      ],
    ]);
    const getComposition = (id: string) => subComps.get(id);

    // Top-level composition wrapper containing audible audio inside visible window.
    expect(
      hasAudibleExportContent(
        {
          fps: 30,
          durationInFrames: 120,
          tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'c1', trackId: 't1', type: 'composition', compositionId: 'sub-audible' })] }],
        },
        { getComposition },
      ),
    ).toBe(true);

    // Trimmed wrapper window [0..20) misses nested audio [30..90) -> silent!
    expect(
      hasAudibleExportContent(
        {
          fps: 30,
          durationInFrames: 20,
          tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'c1', trackId: 't1', type: 'composition', compositionId: 'sub-audible', durationInFrames: 20, sourceStart: 0 })] }],
        },
        { getComposition },
      ),
    ).toBe(false);

    // Linked composition visual + muted composition audio companion -> silent!
    expect(
      hasAudibleExportContent(
        {
          fps: 30,
          durationInFrames: 120,
          tracks: [
            { id: 'tv', visible: true, muted: false, items: [item({ id: 'c1', trackId: 'tv', type: 'composition', compositionId: 'sub-audible', linkedGroupId: 'cg1' })] },
            { id: 'ta', visible: true, muted: true, items: [item({ id: 'ca1', trackId: 'ta', type: 'audio', compositionId: 'sub-audible', linkedGroupId: 'cg1' })] },
          ],
        },
        { getComposition },
      ),
    ).toBe(false);

    // Nested muted track and cyclic sub-compositions stay silent and terminate cleanly.
    expect(
      hasAudibleExportContent(
        {
          fps: 30,
          durationInFrames: 120,
          tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'c2', trackId: 't1', type: 'composition', compositionId: 'sub-muted' })] }],
        },
        { getComposition },
      ),
    ).toBe(false);
    expect(
      hasAudibleExportContent(
        {
          fps: 30,
          durationInFrames: 120,
          tracks: [{ id: 't1', visible: true, muted: false, items: [item({ id: 'c3', trackId: 't1', type: 'composition', compositionId: 'sub-cycle' })] }],
        },
        { getComposition },
      ),
    ).toBe(false);
  });

  test('requires confirmed demux (codec + |firstTimestamp| <= 1ms) for audio packet passthrough and rejects non-zero timestamps or failed demux', async () => {
    const untouchedClip = item({ id: 'v1', trackId: 't1', type: 'video', mediaId: 'clip-aac', from: 0, durationInFrames: 120 });
    const analysis = analyzeExportAudio({
      fps: 30,
      durationInFrames: 120,
      masterBusDb: 0,
      tracks: [{ id: 't1', visible: true, muted: false, items: [untouchedClip] }],
    });
    expect(analysis).toEqual({
      hasAudibleAudio: true,
      passthroughCandidate: { itemId: 'v1', mediaId: 'clip-aac' },
    });

    const allVideo = containerOptions({ mp4: true, mov: true, webm: true, mkv: true });

    // 1. Confirmed valid passthrough (real AAC track with firstTimestamp <= 0.001s) preserves MP4/MOV without an AAC encoder.
    const confirmedAac = await confirmAudioPassthroughCodec(analysis.passthroughCandidate, async () => ({
      codec: 'aac',
      firstTimestamp: 0.0005,
    }));
    expect(confirmedAac).toBe('aac');
    expect(canContainerPassthroughAudio('mp4', confirmedAac)).toBe(true);
    expect(canContainerPassthroughAudio('webm', confirmedAac)).toBe(false);
    expect(
      resolveVideoContainerOptionsWithAudio(allVideo, ['opus', 'pcm-s16'], true, confirmedAac).map((o) => [o.value, o.supported]),
    ).toEqual([
      ['mp4', true],
      ['mov', true],
      ['webm', true],
      ['mkv', true],
    ]);

    // 2. Non-zero initial audio timestamp (> 1ms) is rejected by prepareAudioPacketCopy -> must require encoder support.
    const shiftedTimestamp = await confirmAudioPassthroughCodec(analysis.passthroughCandidate, async () => ({
      codec: 'aac',
      firstTimestamp: 0.021,
    }));
    expect(shiftedTimestamp).toBeNull();
    const negativeShifted = await confirmAudioPassthroughCodec(analysis.passthroughCandidate, async () => ({
      codec: 'aac',
      firstTimestamp: -0.002,
    }));
    expect(negativeShifted).toBeNull();
    expect(
      resolveVideoContainerOptionsWithAudio(allVideo, ['opus', 'pcm-s16'], true, shiftedTimestamp).map((o) => [o.value, o.supported]),
    ).toEqual([
      ['mp4', false],
      ['mov', false],
      ['webm', true],
      ['mkv', true],
    ]);

    // 3. Failed demux or missing primary audio track (e.g. silent video) conservatively falls back to encoder gating.
    const demuxFailed = await confirmAudioPassthroughCodec(analysis.passthroughCandidate, async () => {
      throw new Error('corrupt or unreadable container');
    });
    expect(demuxFailed).toBeNull();
    const noAudioTrack = await confirmAudioPassthroughCodec(analysis.passthroughCandidate, async () => null);
    expect(noAudioTrack).toBeNull();

    // 4. Edited audio (e.g. gain change) disqualifies passthrough candidate before demux is ever attempted.
    const gained = analyzeExportAudio({
      fps: 30,
      durationInFrames: 120,
      masterBusDb: 0,
      tracks: [{ id: 't1', visible: true, muted: false, items: [{ ...untouchedClip, volume: -3 }] }],
    });
    expect(gained).toEqual({ hasAudibleAudio: true, passthroughCandidate: null });
    const spy = vi.fn();
    expect(await confirmAudioPassthroughCodec(gained.passthroughCandidate, spy)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  test('probes audio support at the resolved quality bitrate and falls back when a quality tier is unsupported', async () => {
    expect(resolveExportAudioBitrate('audio', 'low')).toBe(96_000);
    expect(resolveExportAudioBitrate('audio', 'medium')).toBe(192_000);
    expect(resolveExportAudioBitrate('audio', 'high')).toBe(256_000);
    expect(resolveExportAudioBitrate('audio', 'ultra')).toBe(320_000);
    expect(resolveExportAudioBitrate('video', 'ultra', 192_000)).toBe(192_000);

    // Simulate a browser that supports AAC at 192k (medium) but rejects 320k (ultra).
    const check = vi.fn(async (codec: string, opts?: { bitrate?: number }) => {
      if (codec === 'aac') return (opts?.bitrate ?? 192_000) <= 256_000;
      return codec === 'opus';
    });

    const mediumCodecs = await probeSupportedAudioCodecs(check, resolveExportAudioBitrate('audio', 'medium'));
    expect(mediumCodecs).toEqual(['aac', 'opus', 'pcm-s16']);
    expect(isAudioContainerSupported('aac', mediumCodecs)).toBe(true);
    expect(resolveAudioContainerFallback('aac', mediumCodecs)).toBeNull();

    const ultraCodecs = await probeSupportedAudioCodecs(check, resolveExportAudioBitrate('audio', 'ultra'));
    expect(ultraCodecs).toEqual(['opus', 'pcm-s16']);
    expect(isAudioContainerSupported('aac', ultraCodecs)).toBe(false);
    expect(isAudioContainerSupported('wav', ultraCodecs)).toBe(true);
    expect(resolveAudioContainerFallback('aac', ultraCodecs)).toBe('wav');
    expect(check).toHaveBeenCalledWith('aac', { bitrate: 320_000, numberOfChannels: 2, sampleRate: 48_000 });
  });

  test('keeps Export and Add to queue disabled through pending probes/fallbacks while preserving video smart copy', () => {
    const readyVideo = {
      exportMode: 'video' as const,
      smartCopyWillRun: false,
      hasSupportedVideoPath: true,
      isVideoProbePending: false,
      isAudioProbePending: false,
      isFallbackPending: false,
      isPreflightPending: false,
      preflightBlocksExport: false,
    };

    expect(shouldDisableExportActions(readyVideo)).toBe(false);
    // Delayed video/audio probe or pending fallback/preflight blocks BOTH Export and Add to queue.
    expect(shouldDisableExportActions({ ...readyVideo, isVideoProbePending: true })).toBe(true);
    expect(shouldDisableExportActions({ ...readyVideo, isAudioProbePending: true })).toBe(true);
    expect(shouldDisableExportActions({ ...readyVideo, isFallbackPending: true })).toBe(true);
    expect(shouldDisableExportActions({ ...readyVideo, isPreflightPending: true })).toBe(true);
    expect(shouldDisableExportActions({ ...readyVideo, preflightBlocksExport: true })).toBe(true);

    // Whole-source smart copy allows video export even when no encoder path exists (once preflight confirms it).
    expect(
      shouldDisableExportActions({
        ...readyVideo,
        smartCopyWillRun: true,
        hasSupportedVideoPath: false,
        isVideoProbePending: true,
      }),
    ).toBe(false);

    // Audio-only mode stays gated by audio probe and preflight even if video had no supported path.
    expect(
      shouldDisableExportActions({
        exportMode: 'audio',
        smartCopyWillRun: false,
        hasSupportedVideoPath: false,
        isVideoProbePending: true,
        isAudioProbePending: true,
        isFallbackPending: false,
        isPreflightPending: false,
        preflightBlocksExport: false,
      }),
    ).toBe(true);
    expect(
      shouldDisableExportActions({
        exportMode: 'audio',
        smartCopyWillRun: false,
        hasSupportedVideoPath: false,
        isVideoProbePending: true,
        isAudioProbePending: false,
        isFallbackPending: false,
        isPreflightPending: false,
        preflightBlocksExport: false,
      }),
    ).toBe(false);
  });

  test('quick presets target supported container/codec pairs and audio/MIME helpers map cleanly', () => {
    const vp9Containers = containerOptions({ mp4: false, mov: false, webm: true, mkv: true });
    expect(resolveExportPresetTarget(PRESETS[1]!, vp9Containers, ['vp9', 'vp8'])).toEqual({
      container: 'webm',
      codec: 'vp9',
    });
    expect(
      findCompatibleActivePresetId(
        PRESETS,
        'webm',
        { codec: 'vp9', quality: 'medium', resolution: { width: 1920, height: 1080 }, rateControl: 'auto' },
        1920,
        1080,
        vp9Containers,
        ['vp9', 'vp8'],
      ),
    ).toBe('recommended');

    const mkvOnly = containerOptions({ mp4: false, mov: false, webm: false, mkv: true });
    expect(resolveExportPresetTarget(PRESETS[1]!, mkvOnly, ['avc'])).toEqual({
      container: 'mkv',
      codec: 'h264',
    });

    expect(requiredMuxedAudioCodec('mp4')).toBe('aac');
    expect(requiredMuxedAudioCodec('mov')).toBe('aac');
    expect(requiredMuxedAudioCodec('webm')).toBe('opus');
    expect(requiredMuxedAudioCodec('mkv')).toBe('opus');
    expect(requiredAudioOnlyCodec('aac')).toBe('aac');
    expect(requiredAudioOnlyCodec('wav')).toBe('pcm-s16');

    expect(ending('video/x-matroska; codecs="avc1.42E01E"')).toBe('mkv');
    expect(ending('video/quicktime; codecs="avc1.42E01E"')).toBe('mov');
    expect(ending('video/mov; codecs="avc1.42E01E"')).toBe('mov');
    expect(ending('audio/aac')).toBe('aac');
    expect(fileName('Night drive · Example', 'video/x-matroska; codecs="vp09.00.10.08"')).toBe('night-drive-example.mkv');
    expect(fileName('Night drive · Example', 'video/quicktime; codecs="avc1.42E01E"')).toBe('night-drive-example.mov');
    expect(fileName('Night drive · Example', 'audio/aac')).toBe('night-drive-example.aac');
  });
});
