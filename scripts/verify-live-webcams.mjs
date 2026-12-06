#!/usr/bin/env node
/**
 * Keyless embeddability check for the curated public live webcam catalog.
 * Proof is YouTube oEmbed HTTP 200 + iframe HTML. No API key.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.join(__dirname, '../src/data/publicLiveWebcams.json');
const UA = 'Mozilla/5.0 GodsEyeLiveWebcamVerify/1.0';

async function oembed(videoId) {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
    const response = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
    const body = await response.text();
    let iframe = false;
    let title = '';
    let author = '';
    if (response.ok) {
        try {
            const payload = JSON.parse(body);
            iframe = String(payload.html || '').includes('iframe');
            title = payload.title || '';
            author = payload.author_name || '';
        } catch {
            iframe = false;
        }
    }
    return { status: response.status, iframe, title, author };
}

const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const cameras = catalog.cameras || [];
let failed = 0;
for (const cam of cameras) {
    if (!cam.videoId) {
        console.log(`FAIL ${cam.id} missing videoId`);
        failed += 1;
        continue;
    }
    const result = await oembed(cam.videoId);
    const ok = result.status === 200 && result.iframe;
    if (!ok) failed += 1;
    console.log(
        `${ok ? 'OK  ' : 'FAIL'} ${cam.videoId} ${result.status} iframe=${result.iframe} | ${cam.name} | ${result.author} | ${result.title}`
    );
}
console.log(`\n${cameras.length - failed}/${cameras.length} embeddable without an API key`);
if (failed) process.exit(1);
