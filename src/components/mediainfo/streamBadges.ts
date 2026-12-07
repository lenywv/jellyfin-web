import type { MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client/models/media-source-info';
import type { MediaStream } from '@jellyfin/sdk/lib/generated-client/models/media-stream';
import { MediaStreamType } from '@jellyfin/sdk/lib/generated-client/models/media-stream-type';

export interface StreamBadge {
    text: string;
    cssClass: string;
}

export interface StreamBadgeOptions {
    mediaSourceId?: string | null;
    audioStreamIndex?: number | null;
}

type ExtendedMediaStream = Omit<MediaStream, 'AudioSpatialFormat' | 'VideoRange' | 'VideoRangeType'> & {
    AudioSpatialFormat?: string | null;
    VideoRange?: string | null;
    VideoRangeType?: string | null;
    ExtendedVideoType?: string | null;
};

type ExtendedMediaSource = Omit<MediaSourceInfo, 'MediaStreams'> & {
    MediaStreams?: ReadonlyArray<ExtendedMediaStream> | null;
};

export interface StreamBadgeItem {
    MediaSources?: ReadonlyArray<ExtendedMediaSource> | null;
    MediaStreams?: ReadonlyArray<ExtendedMediaStream> | null;
}

interface ResolutionTier {
    minWidth: number;
    minHeight: number;
    label: string;
    supportsInterlaced: boolean;
}

const RESOLUTION_TIERS: ReadonlyArray<ResolutionTier> = [
    { minWidth: 7600, minHeight: 4000, label: '8K', supportsInterlaced: false },
    { minWidth: 3800, minHeight: 2000, label: '4K', supportsInterlaced: false },
    { minWidth: 2500, minHeight: 1400, label: '1440', supportsInterlaced: true },
    { minWidth: 1800, minHeight: 1000, label: '1080', supportsInterlaced: true },
    { minWidth: 1200, minHeight: 700, label: '720', supportsInterlaced: true },
    { minWidth: 1000, minHeight: 550, label: '576', supportsInterlaced: true },
    { minWidth: 700, minHeight: 400, label: '480', supportsInterlaced: true }
];

const AUDIO_CODEC_MAP = new Map<string, string>([
    ['truehd', 'TrueHD'],
    ['eac3', 'DD+'],
    ['ac3', 'DD'],
    ['flac', 'FLAC'],
    ['opus', 'OPUS'],
    ['aac', 'AAC'],
    ['alac', 'ALAC'],
    ['mp3', 'MP3']
]);

const CHANNEL_COUNT_MAP = new Map<number, string>([
    [8, '7.1'],
    [7, '6.1'],
    [6, '5.1'],
    [3, '2.1'],
    [2, '2.0'],
    [1, '1.0']
]);

const CHANNEL_LAYOUT_PATTERNS: ReadonlyArray<readonly [string, string]> = [
    ['7.1', '7.1'],
    ['6.1', '6.1'],
    ['5.1', '5.1'],
    ['2.1', '2.1'],
    ['2.0', '2.0'],
    ['stereo', '2.0'],
    ['1.0', '1.0'],
    ['mono', '1.0']
];

const RESOLUTION_BADGE_CLASS = 'mediaInfoText mediaInfoResolutionBadge';
const HDR_BADGE_CLASS = 'mediaInfoText mediaInfoHdrBadge';
const DV_BADGE_CLASS = 'mediaInfoText mediaInfoHdrBadge mediaInfoDvBadge';
const AUDIO_BADGE_CLASS = 'mediaInfoText mediaInfoAudioBadge';

interface ResolvedStreams {
    streams: ReadonlyArray<ExtendedMediaStream>;
    defaultAudioStreamIndex: number | null;
}

function resolveMediaStreams(
    item: StreamBadgeItem,
    mediaSourceId?: string | null
): ResolvedStreams | null {
    const mediaSources = item.MediaSources;

    if (mediaSources && mediaSources.length > 0) {
        let selectedSource = mediaSources[0];
        if (mediaSourceId) {
            selectedSource = mediaSources.find(source => source.Id === mediaSourceId) || selectedSource;
        }

        if (selectedSource?.MediaStreams && selectedSource.MediaStreams.length > 0) {
            return {
                streams: selectedSource.MediaStreams,
                defaultAudioStreamIndex: selectedSource.DefaultAudioStreamIndex ?? null
            };
        }
    }

    if (item.MediaStreams && item.MediaStreams.length > 0) {
        return {
            streams: item.MediaStreams,
            defaultAudioStreamIndex: null
        };
    }

    return null;
}

function selectAudioStream(
    streams: ReadonlyArray<ExtendedMediaStream>,
    requestedAudioIndex?: number | null,
    defaultAudioIndex?: number | null
): ExtendedMediaStream | null {
    const audioStreams = streams.filter(stream => stream.Type === MediaStreamType.Audio);

    if (!audioStreams.length) {
        return null;
    }

    if (requestedAudioIndex != null && !Number.isNaN(requestedAudioIndex)) {
        const requested = audioStreams.find(stream => stream.Index === requestedAudioIndex);
        if (requested) {
            return requested;
        }
    }

    if (defaultAudioIndex != null) {
        const defaultStream = audioStreams.find(stream => stream.Index === defaultAudioIndex);
        if (defaultStream) {
            return defaultStream;
        }
    }

    return audioStreams[0];
}

export function getResolutionBadgeText(stream: ExtendedMediaStream): string | null {
    const width = stream.Width;
    const height = stream.Height;

    if (!width || !height) {
        return null;
    }

    for (const tier of RESOLUTION_TIERS) {
        if (width >= tier.minWidth || height >= tier.minHeight) {
            if (!tier.supportsInterlaced) {
                return tier.label;
            }
            return `${tier.label}${stream.IsInterlaced ? 'i' : 'p'}`;
        }
    }

    return null;
}

function isDolbyVision(rangeType: string, range: string, extendedType: string): boolean {
    const hasValidRangeTypeDovi = rangeType.includes('DOVI') && rangeType !== 'DOVIINVALID';
    return hasValidRangeTypeDovi
        || range.includes('DOVI')
        || extendedType.includes('DOVI')
        || extendedType.includes('DOLBYVISION');
}

function matchesAny(values: ReadonlyArray<string>, token: string): boolean {
    return values.some(value => value.includes(token));
}

function getHdrBadge(videoStream: ExtendedMediaStream): StreamBadge | null {
    const rangeType = (videoStream.VideoRangeType || '').toUpperCase();
    const range = (videoStream.VideoRange || '').toUpperCase();
    const extendedType = (videoStream.ExtendedVideoType || '').toUpperCase();

    if (isDolbyVision(rangeType, range, extendedType)) {
        return {
            text: 'DV',
            cssClass: DV_BADGE_CLASS
        };
    }

    const fields = [rangeType, range, extendedType];

    if (matchesAny(fields, 'HDR10PLUS') || matchesAny(fields, 'HDR10+')) {
        return {
            text: 'HDR10+',
            cssClass: HDR_BADGE_CLASS
        };
    }

    if (matchesAny(fields, 'HDR10')) {
        return {
            text: 'HDR10',
            cssClass: HDR_BADGE_CLASS
        };
    }

    if (matchesAny(fields, 'HLG')) {
        return {
            text: 'HLG',
            cssClass: HDR_BADGE_CLASS
        };
    }

    if (range === 'HDR' || rangeType.includes('HDR') || extendedType.includes('HDR')) {
        return {
            text: 'HDR',
            cssClass: HDR_BADGE_CLASS
        };
    }

    return null;
}

function getDtsCodecLabel(profile: string): string {
    if (profile.includes('ma')) {
        return 'DTS-HD MA';
    }

    if (profile.includes('hra')) {
        return 'DTS-HD HRA';
    }

    return 'DTS';
}

function getAudioCodecText(audioStream: ExtendedMediaStream): string {
    const spatialFormat = (audioStream.AudioSpatialFormat || '').toLowerCase();
    const codec = (audioStream.Codec || '').toLowerCase();
    const profile = (audioStream.Profile || '').toLowerCase();
    const title = (audioStream.Title || '').toLowerCase();

    if (spatialFormat === 'dolbyatmos' || profile.includes('atmos') || title.includes('atmos')) {
        return 'ATMOS';
    }

    if (
        spatialFormat === 'dtsx'
        || profile.includes('dts:x')
        || profile.includes('dts-x')
        || title.includes('dts:x')
        || title.includes('dts-x')
    ) {
        return 'DTS:X';
    }

    if (codec === 'dts' || codec === 'dca' || codec === 'dts-hd') {
        return getDtsCodecLabel(profile);
    }

    if (codec.startsWith('pcm')) {
        return 'PCM';
    }

    const mappedCodec = AUDIO_CODEC_MAP.get(codec);
    if (mappedCodec) {
        return mappedCodec;
    }

    return codec ? codec.toUpperCase() : '';
}

function getAudioChannelText(audioStream: ExtendedMediaStream): string {
    const channels = audioStream.Channels;

    if (channels != null) {
        const mappedChannels = CHANNEL_COUNT_MAP.get(channels);
        if (mappedChannels) {
            return mappedChannels;
        }
    }

    const layout = (audioStream.ChannelLayout || '').toLowerCase();
    if (!layout) {
        return '';
    }

    for (const [pattern, label] of CHANNEL_LAYOUT_PATTERNS) {
        if (layout.includes(pattern)) {
            return label;
        }
    }

    return '';
}

function getAudioBadge(audioStream: ExtendedMediaStream): StreamBadge | null {
    const codecText = getAudioCodecText(audioStream);
    const channelText = getAudioChannelText(audioStream);
    const combined = [codecText, channelText].filter(Boolean).join(' ');

    if (!combined) {
        return null;
    }

    return {
        text: combined,
        cssClass: AUDIO_BADGE_CLASS
    };
}

export function getStreamBadges(
    item: StreamBadgeItem | null | undefined,
    options: StreamBadgeOptions = {}
): StreamBadge[] {
    if (!item) {
        return [];
    }

    const resolved = resolveMediaStreams(item, options.mediaSourceId);
    if (!resolved) {
        return [];
    }

    const badges: StreamBadge[] = [];
    const videoStream = resolved.streams.find(stream => stream.Type === MediaStreamType.Video);

    if (videoStream) {
        const resolutionText = getResolutionBadgeText(videoStream);
        if (resolutionText) {
            badges.push({
                text: resolutionText,
                cssClass: RESOLUTION_BADGE_CLASS
            });
        }

        const hdrBadge = getHdrBadge(videoStream);
        if (hdrBadge) {
            badges.push(hdrBadge);
        }
    }

    const audioStream = selectAudioStream(
        resolved.streams,
        options.audioStreamIndex,
        resolved.defaultAudioStreamIndex
    );

    if (audioStream) {
        const audioBadge = getAudioBadge(audioStream);
        if (audioBadge) {
            badges.push(audioBadge);
        }
    }

    return badges;
}
