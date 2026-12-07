import { MediaStreamType } from '@jellyfin/sdk/lib/generated-client/models/media-stream-type';
import { describe, expect, it } from 'vitest';

import { getResolutionBadgeText, getStreamBadges, type StreamBadgeItem } from './streamBadges';

type TestStream = NonNullable<StreamBadgeItem['MediaStreams']>[number];

function makeVideoItem(
    videoRangeType?: string,
    videoRange?: string,
    extendedVideoType?: string
): StreamBadgeItem {
    return {
        MediaStreams: [
            {
                Type: MediaStreamType.Video,
                Width: 3840,
                Height: 2160,
                VideoRangeType: videoRangeType,
                VideoRange: videoRange,
                ExtendedVideoType: extendedVideoType
            }
        ]
    };
}

function getAudioBadgeText(stream: TestStream): string | undefined {
    return getStreamBadges({
        MediaStreams: [{ Type: MediaStreamType.Audio, ...stream }]
    })[0]?.text;
}

describe('getResolutionBadgeText()', () => {
    it('should return 8K and 4K labels for ultra-HD streams', () => {
        expect(getResolutionBadgeText({ Width: 7680, Height: 4320 })).toBe('8K');
        expect(getResolutionBadgeText({ Width: 7680, Height: 3200 })).toBe('8K');
        expect(getResolutionBadgeText({ Width: 3840, Height: 2160 })).toBe('4K');
        expect(getResolutionBadgeText({ Width: 3840, Height: 1600 })).toBe('4K');
        expect(getResolutionBadgeText({ Width: 4096, Height: 2160 })).toBe('4K');
    });

    it('should return progressive and interlaced labels for HD and SD streams', () => {
        expect(getResolutionBadgeText({ Width: 2560, Height: 1440 })).toBe('1440p');
        expect(getResolutionBadgeText({ Width: 2560, Height: 1440, IsInterlaced: true })).toBe('1440i');
        expect(getResolutionBadgeText({ Width: 1920, Height: 1080 })).toBe('1080p');
        expect(getResolutionBadgeText({ Width: 1920, Height: 1080, IsInterlaced: true })).toBe('1080i');
        expect(getResolutionBadgeText({ Width: 1280, Height: 720 })).toBe('720p');
        expect(getResolutionBadgeText({ Width: 1280, Height: 720, IsInterlaced: true })).toBe('720i');
        expect(getResolutionBadgeText({ Width: 720, Height: 576 })).toBe('576p');
        expect(getResolutionBadgeText({ Width: 720, Height: 576, IsInterlaced: true })).toBe('576i');
        expect(getResolutionBadgeText({ Width: 720, Height: 480 })).toBe('480p');
        expect(getResolutionBadgeText({ Width: 720, Height: 480, IsInterlaced: true })).toBe('480i');
    });

    it('should return null when dimensions are missing or below SD threshold', () => {
        expect(getResolutionBadgeText({})).toBeNull();
        expect(getResolutionBadgeText({ Width: 1920 })).toBeNull();
        expect(getResolutionBadgeText({ Height: 1080 })).toBeNull();
        expect(getResolutionBadgeText({ Width: 320, Height: 240 })).toBeNull();
    });
});

describe('getStreamBadges()', () => {
    it('should return resolution, DV, and Atmos badges for a 4K Dolby Vision Atmos movie', () => {
        const item: StreamBadgeItem = {
            MediaSources: [
                {
                    Id: 'source-4k',
                    DefaultAudioStreamIndex: 1,
                    MediaStreams: [
                        {
                            Type: MediaStreamType.Video,
                            Index: 0,
                            Width: 3840,
                            Height: 2160,
                            VideoRange: 'HDR',
                            VideoRangeType: 'DOVIWithHDR10'
                        },
                        {
                            Type: MediaStreamType.Audio,
                            Index: 1,
                            Codec: 'truehd',
                            AudioSpatialFormat: 'DolbyAtmos',
                            Channels: 8
                        }
                    ]
                }
            ]
        };

        expect(getStreamBadges(item)).toEqual([
            { text: '4K', cssClass: 'mediaInfoText mediaInfoResolutionBadge' },
            { text: 'DV', cssClass: 'mediaInfoText mediaInfoHdrBadge mediaInfoDvBadge' },
            { text: 'ATMOS 7.1', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);
    });

    it('should map dynamic range badges for DV, HDR10+, HDR10, HLG, generic HDR, and omit SDR', () => {
        expect(getStreamBadges(makeVideoItem('DOVI'))[1]).toEqual({
            text: 'DV',
            cssClass: 'mediaInfoText mediaInfoHdrBadge mediaInfoDvBadge'
        });
        expect(getStreamBadges(makeVideoItem('DOVIWithHDR10Plus'))[1]).toEqual({
            text: 'DV',
            cssClass: 'mediaInfoText mediaInfoHdrBadge mediaInfoDvBadge'
        });
        expect(getStreamBadges(makeVideoItem(undefined, 'SDR', 'DolbyVision'))[1]).toEqual({
            text: 'DV',
            cssClass: 'mediaInfoText mediaInfoHdrBadge mediaInfoDvBadge'
        });
        expect(getStreamBadges(makeVideoItem('HDR10Plus'))[1]).toEqual({
            text: 'HDR10+',
            cssClass: 'mediaInfoText mediaInfoHdrBadge'
        });
        expect(getStreamBadges(makeVideoItem('HDR10+'))[1]).toEqual({
            text: 'HDR10+',
            cssClass: 'mediaInfoText mediaInfoHdrBadge'
        });
        expect(getStreamBadges(makeVideoItem('HDR10'))[1]).toEqual({
            text: 'HDR10',
            cssClass: 'mediaInfoText mediaInfoHdrBadge'
        });
        expect(getStreamBadges(makeVideoItem('HLG'))[1]).toEqual({
            text: 'HLG',
            cssClass: 'mediaInfoText mediaInfoHdrBadge'
        });
        expect(getStreamBadges(makeVideoItem('Unknown', 'HDR'))[1]).toEqual({
            text: 'HDR',
            cssClass: 'mediaInfoText mediaInfoHdrBadge'
        });
        expect(getStreamBadges(makeVideoItem('SDR', 'SDR'))).toEqual([
            { text: '4K', cssClass: 'mediaInfoText mediaInfoResolutionBadge' }
        ]);
        expect(getStreamBadges(makeVideoItem('DOVIInvalid', 'SDR'))).toEqual([
            { text: '4K', cssClass: 'mediaInfoText mediaInfoResolutionBadge' }
        ]);
    });

    it('should map audio codecs, spatial formats, and channel layouts accurately', () => {
        expect(getAudioBadgeText({ Codec: 'eac3', AudioSpatialFormat: 'DolbyAtmos', Channels: 6 })).toBe('ATMOS 5.1');
        expect(getAudioBadgeText({ Codec: 'truehd', Profile: 'Dolby TrueHD + Dolby Atmos', Channels: 8 })).toBe('ATMOS 7.1');
        expect(getAudioBadgeText({ Codec: 'eac3', Title: 'English Atmos', Channels: 6 })).toBe('ATMOS 5.1');
        expect(getAudioBadgeText({ Codec: 'dts', AudioSpatialFormat: 'DTSX', Channels: 8 })).toBe('DTS:X 7.1');
        expect(getAudioBadgeText({ Codec: 'dca', Profile: 'DTS-HD MA + DTS:X', Channels: 8 })).toBe('DTS:X 7.1');
        expect(getAudioBadgeText({ Codec: 'dts', Title: 'English DTS-X', Channels: 8 })).toBe('DTS:X 7.1');
        expect(getAudioBadgeText({ Codec: 'truehd', Channels: 8 })).toBe('TrueHD 7.1');
        expect(getAudioBadgeText({ Codec: 'dts', Profile: 'DTS-HD MA', Channels: 6 })).toBe('DTS-HD MA 5.1');
        expect(getAudioBadgeText({ Codec: 'dca', Profile: 'DTS-HD HRA', Channels: 7 })).toBe('DTS-HD HRA 6.1');
        expect(getAudioBadgeText({ Codec: 'dts', Profile: 'DTS', Channels: 6 })).toBe('DTS 5.1');
        expect(getAudioBadgeText({ Codec: 'eac3', Channels: 6 })).toBe('DD+ 5.1');
        expect(getAudioBadgeText({ Codec: 'ac3', Channels: 6 })).toBe('DD 5.1');
        expect(getAudioBadgeText({ Codec: 'flac', Channels: 2 })).toBe('FLAC 2.0');
        expect(getAudioBadgeText({ Codec: 'opus', Channels: 2 })).toBe('OPUS 2.0');
        expect(getAudioBadgeText({ Codec: 'aac', Channels: 2 })).toBe('AAC 2.0');
        expect(getAudioBadgeText({ Codec: 'alac', Channels: 2 })).toBe('ALAC 2.0');
        expect(getAudioBadgeText({ Codec: 'mp3', Channels: 2 })).toBe('MP3 2.0');
        expect(getAudioBadgeText({ Codec: 'pcm_s24le', Channels: 3 })).toBe('PCM 2.1');
        expect(getAudioBadgeText({ Codec: 'aac', Channels: 1 })).toBe('AAC 1.0');
        expect(getAudioBadgeText({ Codec: 'vorbis', Channels: 2 })).toBe('VORBIS 2.0');
    });

    it('should fall back to ChannelLayout when Channels is omitted', () => {
        expect(getAudioBadgeText({ Codec: 'aac', ChannelLayout: '7.1' })).toBe('AAC 7.1');
        expect(getAudioBadgeText({ Codec: 'aac', ChannelLayout: '5.1(side)' })).toBe('AAC 5.1');
        expect(getAudioBadgeText({ Codec: 'aac', ChannelLayout: 'stereo' })).toBe('AAC 2.0');
        expect(getAudioBadgeText({ Codec: 'aac', ChannelLayout: 'mono' })).toBe('AAC 1.0');
    });

    it('should reflect selected mediaSourceId and audioStreamIndex with clean fallbacks', () => {
        const item: StreamBadgeItem = {
            MediaSources: [
                {
                    Id: 'version-4k',
                    DefaultAudioStreamIndex: 1,
                    MediaStreams: [
                        { Type: MediaStreamType.Video, Index: 0, Width: 3840, Height: 2160, VideoRangeType: 'HDR10' },
                        { Type: MediaStreamType.Audio, Index: 1, Codec: 'truehd', AudioSpatialFormat: 'DolbyAtmos', Channels: 8 },
                        { Type: MediaStreamType.Audio, Index: 2, Codec: 'ac3', Channels: 2 }
                    ]
                },
                {
                    Id: 'version-1080p',
                    DefaultAudioStreamIndex: 0,
                    MediaStreams: [
                        { Type: MediaStreamType.Audio, Index: 0, Codec: 'eac3', Channels: 6 },
                        { Type: MediaStreamType.Video, Index: 1, Width: 1920, Height: 1080, VideoRangeType: 'SDR' },
                        { Type: MediaStreamType.Audio, Index: 2, Codec: 'aac', Channels: 2 }
                    ]
                }
            ]
        };

        // Explicit audio track override on default source
        expect(getStreamBadges(item, { mediaSourceId: 'version-4k', audioStreamIndex: 2 })).toEqual([
            { text: '4K', cssClass: 'mediaInfoText mediaInfoResolutionBadge' },
            { text: 'HDR10', cssClass: 'mediaInfoText mediaInfoHdrBadge' },
            { text: 'DD 2.0', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);

        // Alternate version with audio stream at index 0
        expect(getStreamBadges(item, { mediaSourceId: 'version-1080p', audioStreamIndex: 0 })).toEqual([
            { text: '1080p', cssClass: 'mediaInfoText mediaInfoResolutionBadge' },
            { text: 'DD+ 5.1', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);

        // Alternate version with explicit non-default audio stream
        expect(getStreamBadges(item, { mediaSourceId: 'version-1080p', audioStreamIndex: 2 })).toEqual([
            { text: '1080p', cssClass: 'mediaInfoText mediaInfoResolutionBadge' },
            { text: 'AAC 2.0', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);

        // Unknown mediaSourceId falls back to MediaSources[0] and DefaultAudioStreamIndex
        expect(getStreamBadges(item, { mediaSourceId: 'missing-id' })).toEqual([
            { text: '4K', cssClass: 'mediaInfoText mediaInfoResolutionBadge' },
            { text: 'HDR10', cssClass: 'mediaInfoText mediaInfoHdrBadge' },
            { text: 'ATMOS 7.1', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);
    });

    it('should fall back to first audio stream when DefaultAudioStreamIndex is null or missing', () => {
        const item: StreamBadgeItem = {
            MediaSources: [
                {
                    Id: 'source-no-default',
                    DefaultAudioStreamIndex: null,
                    MediaStreams: [
                        { Type: MediaStreamType.Audio, Index: 3, Codec: 'flac', Channels: 2 },
                        { Type: MediaStreamType.Audio, Index: 4, Codec: 'aac', Channels: 2 }
                    ]
                }
            ]
        };

        expect(getStreamBadges(item)).toEqual([
            { text: 'FLAC 2.0', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);
    });

    it('should fall back to item.MediaStreams when MediaSources is missing or empty', () => {
        const item: StreamBadgeItem = {
            MediaSources: [],
            MediaStreams: [
                { Type: MediaStreamType.Video, Width: 1920, Height: 1080, IsInterlaced: true },
                { Type: MediaStreamType.Audio, Codec: 'ac3', Channels: 6 }
            ]
        };

        expect(getStreamBadges(item)).toEqual([
            { text: '1080i', cssClass: 'mediaInfoText mediaInfoResolutionBadge' },
            { text: 'DD 5.1', cssClass: 'mediaInfoText mediaInfoAudioBadge' }
        ]);
    });

    it('should return an empty array for null, undefined, or streamless items', () => {
        expect(getStreamBadges(null)).toEqual([]);
        expect(getStreamBadges(undefined)).toEqual([]);
        expect(getStreamBadges({})).toEqual([]);
        expect(getStreamBadges({ MediaSources: [], MediaStreams: [] })).toEqual([]);
        expect(getStreamBadges({
            MediaStreams: [{ Type: MediaStreamType.Subtitle, Codec: 'subrip' }]
        })).toEqual([]);
    });
});
