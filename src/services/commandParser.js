import { ALL_CITIES } from '../constants/cities';
import { isNoradCatalogNumber, resolveSatelliteAlias } from '../constants/satelliteAliases';
import { queryMatchesLiveWebcamLandmark } from './publicLiveWebcams';

const SHOW_PREFIX = /^(show\s+me|find|locate|track|go\s+to|fly\s+to|open|where\s+is|what'?s)\s+/i;
const SAT_HINT = /\b(sat(?:ellite)?s?|norad|celestrak|starlink|hubble|tiangong|goes|orbital|space\s*station)\b/i;
const CAM_HINT = /\b(cam(?:era)?s?|cctv|webcam|web\s*cam|traffic\s*cam|jamcam|transtar|txdot)\b/i;
const FLIGHT_HINT = /\b(flight|flights|callsign|icao(?:24)?|ads-?b|aircraft|airplane|plane|tail\s*number)\b/i;
const PLACE_HINT = /\b(city|place|downtown|over)\b/i;
const FLIGHT_CALLSIGN = /\b([A-Z]{2,3}\d{1,5}[A-Z]?)\b/;
const ICAO24 = /\b(?:icao(?:24)?[:\s-]*)?([A-F0-9]{6})\b/i;
const HIGHWAY_TOKEN = /\b(?:i|ih|us|sh|fm|hwy|highway|route|rt|loop)?[-\s]*(\d{1,3})\b/gi;
const SAFEWALK_HINT = /\b(safe\s*walk|night\s*run|walk\s*me\s*home|going\s+for\s+a\s+(?:night\s+)?(?:run|walk)|i(?:['’]m| am)\s+going\s+for|start\s+(?:safe\s*)?walk|watch\s+my\s+back)\b/i;
const CHECKIN_HINT = /\b(i(?:['’]m| am)\s+safe|check[\s-]?in|mark\s+me\s+safe|made\s+it\s+home|home\s+safe)\b/i;
const EVACUATE_HINT = /\b(get\s+me\s+out|evacuate|emergency\s+exit|i(?:['’]m| am)\s+in\s+danger)\b/i;

function normalize(text = '') {
    return String(text || '').replace(/\s+/g, ' ').trim();
}

function stripPrefix(text = '') {
    return normalize(text).replace(SHOW_PREFIX, '').replace(/^(the|a|an)\s+/i, '').trim();
}

function uniqueStrings(values) {
    const seen = new Set();
    const result = [];
    for (const value of values) {
        const key = String(value || '').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        result.push(key);
    }
    return result;
}

export function extractHighways(text = '') {
    const matches = [];
    const source = String(text || '');
    HIGHWAY_TOKEN.lastIndex = 0;
    let match = HIGHWAY_TOKEN.exec(source);
    while (match) {
        matches.push(match[1]);
        match = HIGHWAY_TOKEN.exec(source);
    }
    return uniqueStrings(matches);
}

export function findPlaceMatch(text = '') {
    const source = normalize(text).toLowerCase();
    if (!source) return null;
    const sorted = [...ALL_CITIES].sort((a, b) => b.name.length - a.name.length);
    for (const city of sorted) {
        const name = String(city.name || '').toLowerCase();
        if (name && source.includes(name)) return city;
    }
    const inMatch = source.match(/\b(?:in|near|over|at)\s+([a-z][a-z\s'-]{1,40})$/i);
    if (inMatch) {
        const fragment = inMatch[1].trim();
        return ALL_CITIES.find((city) => String(city.name || '').toLowerCase() === fragment) || null;
    }
    return null;
}

export function extractSafetyPurpose(text = '') {
    const source = normalize(text);
    if (/\bnight\s+run\b/i.test(source)) return 'night run';
    const goingFor = source.match(/\bgoing for (?:a |an )?(.+)$/i);
    if (goingFor) return goingFor[1].trim();
    if (/\bsafe\s*walk\b/i.test(source)) return 'safe walk';
    return 'safe walk';
}

function extractFlightQuery(text = '') {
    const upper = String(text || '').toUpperCase();
    const icaoMatch = upper.match(ICAO24);
    if (icaoMatch && !/SAT|CAM/.test(upper)) {
        return { kind: 'icao24', value: icaoMatch[1].toLowerCase() };
    }
    const callsignMatch = upper.match(FLIGHT_CALLSIGN);
    if (callsignMatch) {
        return { kind: 'callsign', value: callsignMatch[1] };
    }
    return null;
}

function scoreIntents({ raw, stripped, place, flight, highways }) {
    const scores = {
        satellite: 0,
        camera: 0,
        flight: 0,
        place: 0,
        safewalk: 0,
        checkin: 0,
        evacuate: 0,
    };

    if (SAFEWALK_HINT.test(raw) || SAFEWALK_HINT.test(stripped)) scores.safewalk += 100;
    if (CHECKIN_HINT.test(raw) || CHECKIN_HINT.test(stripped)) scores.checkin += 100;
    if (EVACUATE_HINT.test(raw) || EVACUATE_HINT.test(stripped)) scores.evacuate += 100;

    const alias = resolveSatelliteAlias(stripped) || resolveSatelliteAlias(raw);
    if (alias) scores.satellite += 90;
    if (isNoradCatalogNumber(stripped)) scores.satellite += 85;
    if (SAT_HINT.test(raw) || SAT_HINT.test(stripped)) scores.satellite += 55;

    if (CAM_HINT.test(raw)) scores.camera += 70;
    if (queryMatchesLiveWebcamLandmark(raw) || queryMatchesLiveWebcamLandmark(stripped)) scores.camera += 80;
    if (/\btraffic\b/i.test(raw) && CAM_HINT.test(raw)) scores.camera += 15;
    if (highways.length >= 2) scores.camera += 45;
    if (highways.length === 1 && CAM_HINT.test(raw)) scores.camera += 20;
    if (place && CAM_HINT.test(raw)) scores.camera += 25;

    if (FLIGHT_HINT.test(raw)) scores.flight += 55;
    if (flight?.kind === 'callsign') scores.flight += 70;
    if (flight?.kind === 'icao24') scores.flight += 65;

    if (place) scores.place += CAM_HINT.test(raw) ? 15 : 50;
    if (PLACE_HINT.test(raw) && place) scores.place += 20;
    if (!CAM_HINT.test(raw) && !SAT_HINT.test(raw) && !FLIGHT_HINT.test(raw) && !flight && place) {
        scores.place += 20;
    }

    return scores;
}

function pickIntent(scores) {
    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const [bestName, bestScore] = ranked[0];
    const [, secondScore] = ranked[1];
    if (bestScore <= 0) return { intent: 'unknown', ambiguous: false, ranked };
    if (secondScore >= 35 && bestScore - secondScore < 18) {
        return { intent: 'ambiguous', ambiguous: true, ranked };
    }
    return { intent: bestName, ambiguous: false, ranked };
}

export function parseCommand(text = '') {
    const raw = normalize(text);
    const stripped = stripPrefix(raw);
    const place = findPlaceMatch(raw) || findPlaceMatch(stripped);
    const flight = extractFlightQuery(stripped) || extractFlightQuery(raw);
    const highways = extractHighways(raw);
    const scores = scoreIntents({ raw, stripped, place, flight, highways });
    const picked = pickIntent(scores);
    const alias = resolveSatelliteAlias(stripped) || resolveSatelliteAlias(raw);

    let query = stripped;
    if (picked.intent === 'satellite') {
        query = alias || (isNoradCatalogNumber(stripped) ? stripped : stripped.replace(/^sat(?:ellite)?s?\s+/i, ''));
        query = String(query).replace(/^(the|a|an)\s+/i, '').trim();
    } else if (picked.intent === 'flight' && flight) {
        query = flight.value;
    } else if (picked.intent === 'camera') {
        query = stripped.replace(/^(a|an)\s+/i, '').trim();
    } else if (picked.intent === 'place' && place) {
        query = place.name;
    } else if (picked.intent === 'safewalk' || picked.intent === 'checkin' || picked.intent === 'evacuate') {
        query = stripped;
    }

    const options = picked.ambiguous
        ? picked.ranked.filter(([, score]) => score >= 35).map(([name]) => name)
        : [];

    return {
        raw,
        query,
        intent: picked.intent,
        ambiguous: picked.ambiguous,
        options,
        scores,
        place: place
            ? {
                name: place.name,
                latitude: place.latitude,
                longitude: place.longitude,
                height: place.height,
                pitch: place.pitch,
            }
            : null,
        highways,
        flight,
        noradId: alias || (isNoradCatalogNumber(stripped) ? stripped : null),
        purpose: picked.intent === 'safewalk' ? extractSafetyPurpose(raw) : null,
    };
}
