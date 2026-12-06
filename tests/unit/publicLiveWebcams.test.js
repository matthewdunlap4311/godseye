import { describe, expect, it } from 'vitest';
import catalog from '../../src/data/publicLiveWebcams.json';
import { isForbiddenCameraSource } from '../../src/constants/cameraPolicy';
import { applyCameraEmbedPolicy, parseTxdotCatalog } from '../../src/services/agencyCameras';
import { parseCommand } from '../../src/services/commandParser';
import { executeParsedCommand } from '../../src/services/commandResolver';
import {
    DROPPED_LIVE_WEBCAM_CANDIDATES,
    buildLiveWebcamEmbedUrl,
    extractLiveWebcamCategory,
    getPublicLiveWebcams,
    isAgencyTrafficCameraQuery,
    isYouTubeSearchEnabled,
    matchLiveWebcams,
    normalizeLiveWebcam,
    queryMatchesLiveWebcamLandmark,
    scoreLiveWebcam,
} from '../../src/services/publicLiveWebcams';
import { isYoutubeEmbedUrl } from '../../src/services/cctvFeeds';
import { LAYER_DEFS } from '../../src/constants/dataSources';
import { inferLayerTypeFromEntityId } from '../../src/utils/entityMap';

describe('public live webcam catalog', () => {
    const cameras = getPublicLiveWebcams();

    it('ships 40+ curated worldwide cams with required fields', () => {
        expect(cameras.length).toBeGreaterThanOrEqual(40);
        expect(catalog.cameras.length).toBe(cameras.length);
        for (const cam of cameras) {
            expect(cam.id).toMatch(/^livecam-/);
            expect(cam.name).toBeTruthy();
            expect(Number.isFinite(cam.lat)).toBe(true);
            expect(Number.isFinite(cam.lng)).toBe(true);
            expect(cam.category).toBeTruthy();
            expect(cam.owner || cam.source).toBeTruthy();
            expect(cam.embedUrl).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\//);
            expect(cam.pageUrl).toMatch(/^https:\/\//);
            expect(cam.feedKind).toBe('live-webcam');
            expect(isForbiddenCameraSource(cam)).toBe(false);
        }
    });

    it('includes Texas / Houston-area public lives', () => {
        const texas = cameras.filter((cam) => /texas|houston|galveston/i.test(`${cam.region} ${cam.city} ${cam.tags.join(' ')}`));
        expect(texas.length).toBeGreaterThanOrEqual(3);
        expect(cameras.some((cam) => /houston/i.test(cam.name))).toBe(true);
        expect(cameras.some((cam) => /galveston/i.test(cam.name))).toBe(true);
    });

    it('covers requested categories', () => {
        const categories = new Set(cameras.map((cam) => cam.category));
        expect(categories.has('beach')).toBe(true);
        expect(categories.has('skyline')).toBe(true);
        expect(categories.has('volcano')).toBe(true);
        expect(categories.has('airport')).toBe(true);
        expect(['zoo', 'aquarium'].some((item) => categories.has(item))).toBe(true);
        expect(cameras.some((cam) => /times square/i.test(cam.name))).toBe(true);
        expect(cameras.some((cam) => /abbey road/i.test(cam.name))).toBe(true);
        expect(cameras.some((cam) => /shibuya/i.test(cam.name))).toBe(true);
    });

    it('prefers youtube-nocookie video embeds and records dropped candidates', () => {
        const timesSquare = cameras.find((cam) => cam.id === 'livecam-times-square');
        expect(buildLiveWebcamEmbedUrl(timesSquare)).toContain('youtube-nocookie.com/embed/rnXIjl_Rzy4');
        expect(buildLiveWebcamEmbedUrl({ embed: 'channel', channelId: 'UCtestchannelidxxxx' })).toContain(
            'embed/live_stream?channel=UCtestchannelidxxxx'
        );
        expect(DROPPED_LIVE_WEBCAM_CANDIDATES.length).toBeGreaterThan(3);
        expect(isYoutubeEmbedUrl(timesSquare.embedUrl)).toBe(true);
    });

    it('rejects Insecam-style sources and fake catalog rows', () => {
        expect(isForbiddenCameraSource({ provider: 'Insecam' })).toBe(true);
        expect(normalizeLiveWebcam({
            id: 'livecam-insecam',
            name: 'Open IP cam',
            lat: 1,
            lng: 2,
            videoId: 'abcdefghijk',
            provider: 'Insecam',
        })).toBeNull();
    });
});

describe('SHOW ME live webcam commands', () => {
    it('parses live cams in Tokyo as a camera query with a place', () => {
        const parsed = parseCommand('show me live cams in Tokyo');
        expect(parsed.intent).toBe('camera');
        expect(parsed.place?.name).toBe('Tokyo');
        const matches = matchLiveWebcams(parsed);
        expect(matches[0].city).toBe('Tokyo');
        expect(matches[0].name).toMatch(/shibuya/i);
    });

    it('parses beach cams and ranks beach category first', () => {
        const parsed = parseCommand('show me beach cams');
        expect(parsed.intent).toBe('camera');
        expect(extractLiveWebcamCategory(parsed.query)).toBe('beach');
        const matches = matchLiveWebcams(parsed);
        expect(matches.length).toBeGreaterThan(0);
        expect(matches[0].category).toBe('beach');
    });

    it('treats Times Square as a live-webcam landmark', () => {
        const parsed = parseCommand('show me Times Square');
        expect(parsed.intent).toBe('camera');
        expect(queryMatchesLiveWebcamLandmark(parsed.raw)?.name || queryMatchesLiveWebcamLandmark(parsed.raw)).toBeTruthy();
        const matches = matchLiveWebcams(parsed);
        expect(matches[0].name).toMatch(/times square/i);
    });

    it('resolves Times Square to an in-app live webcam embed', async () => {
        const parsed = parseCommand('show me Times Square');
        const result = await executeParsedCommand(parsed);
        expect(result.ok).toBe(true);
        expect(result.kind).toBe('live-webcam');
        expect(result.camera.embedUrl).toContain('youtube-nocookie.com/embed/');
        expect(result.camera.pageUrl).toMatch(/^https:\/\//);
    });

    it('does not steal TranStar / TxDOT traffic-cam queries', () => {
        const parsed = parseCommand('show me a traffic cam at 105 and 45');
        expect(parsed.intent).toBe('camera');
        expect(isAgencyTrafficCameraQuery(parsed)).toBe(true);
        const live = getPublicLiveWebcams()[0];
        expect(scoreLiveWebcam(live, { query: parsed.query, place: parsed.place })).toBeLessThan(90);
    });
});

describe('TxDOT / TranStar policy stays deep-link only', () => {
    it('keeps TxDOT embed blocked by default even with live webcams present', () => {
        const feeds = parseTxdotCatalog({
            roadwayCctvStatuses: {
                'I-45 North': [{
                    icd_Id: 'IH-45 North @ SH 105',
                    name: 'IH-45 North @ SH 105',
                    latitude: 30.315,
                    longitude: -95.471,
                    dirDescription: 'North',
                    statusDescription: 'Device Online',
                }],
            },
        });
        expect(feeds[0].embedBlocked).toBe(true);
        const live = getPublicLiveWebcams()[0];
        const afterPolicy = applyCameraEmbedPolicy(live);
        expect(afterPolicy.embedBlocked).toBe(false);
        expect(afterPolicy.videoUrl).toContain('youtube-nocookie.com');
        expect(afterPolicy.url).not.toContain('/api/cameras/snapshot');
    });
});

describe('live webcam wiring', () => {
    it('registers a globe layer and entity prefix', () => {
        expect(LAYER_DEFS.liveWebcams).toBeDefined();
        expect(inferLayerTypeFromEntityId('livecam-times-square')).toBe('liveWebcams');
    });

    it('works fully keyless without a YouTube API key', () => {
        expect(isYouTubeSearchEnabled()).toBe(false);
        expect(getPublicLiveWebcams().length).toBeGreaterThanOrEqual(40);
    });
});
