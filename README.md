# Godseye 1.0

<p align="center">
  <a href="https://godseye-x.web.app/"><strong>Launch Godseye</strong></a>
</p>

<p align="center">
  <a href="https://godseye-x.web.app/">
    <img src="./imgs/Godseye.png" alt="Godseye 1.0 interface preview" width="100%" />
  </a>
</p>

<p align="center">
  Frontend-only geospatial intelligence dashboard inspired by WorldView-style OSINT interfaces.
  <br />
  Live 3D globe, tactical HUD, surveillance overlays, CCTV feeds, satellites, seismic activity, airspace, and more.
</p>

## Vibe Coding Alert

I architected the project myself.
I used **Codex** as a programming assistant for selected implementation tasks such as UI scaffolding, layout generation, iterative refactoring, and development acceleration.

## Highlights

- Fullscreen interactive 3D globe (CesiumJS)
- Natural-language **SHOW ME** command box (`/` to focus): satellites, public cameras, **live webcams**, flights, places, Safe Walk / I'm Safe / Get Me Out
- Tactical HUD UI with real-time feed counters and UTC recording clock
- Dynamic visual modes: Default, NVG, FLIR, CRT, Anime, God Mode
- Live layers (toggleable):
  - Aircraft (ADS-B.lol / airplanes.live union, OpenSky last-resort only)
  - Satellites (CelesTrak GP **OMM JSON/CSV**, propagated in-browser with satellite.js `json2satrec`)
  - CCTV (municipal + curated global public webcams; Houston TranStar / TxDOT catalogs)
  - Live webcams (curated owner-published YouTube lives, keyless youtube-nocookie embeds)
  - NASA GIBS Worldview-style imagery (fires + precipitation)
  - Global airport infrastructure layer (OurAirports large/medium/scheduled-service airports)
  - Seismic activity (USGS)
  - Global seismic-station network layer (IRIS FDSN station metadata, active network coverage)
  - Natural hazards (NASA EONET live events: storms, wildfires, volcanoes, floods)
  - Global disaster alerts (GDACS: earthquakes, cyclones, floods, droughts, volcanoes, wildfires)
  - Global conflict/war layer (Wikidata SPARQL, geocoded recent ongoing armed conflicts)
  - Maritime layer (WFP global ports + AISstream realtime vessels when API key is configured)
  - Power grid layer (US DOE ODIN outage intelligence + WRI global power-plant infrastructure)
  - Weather layer now includes severe alert overlays (NOAA/NWS watches, warnings, advisories)
  - Live ocean buoy telemetry (NOAA NDBC: wind, wave, pressure, air/water temp)
  - Global volcanic activity alerts (Smithsonian/USGS geotagged weekly activity feed)
  - Space-weather aurora intensity map (NOAA SWPC global Ovation probability grid)
  - METAR station intelligence (airport observations with IFR/MVFR/VFR category)
  - Global active-fire detections (NASA FIRMS MODIS thermal hotspots, last 24h)
  - Aviation hazard polygons (AIRMET/SIGMET convective, turbulence, icing, IFR zones)
  - Solar flare activity layer (NOAA SWPC GOES X-ray flare events)
  - Global weather conditions (Open-Meteo dense world grid + India refinement cells)
  - Global air quality intelligence (Open-Meteo AQI + PM2.5/PM10/NO2/O3 at major world nodes)
  - Traffic flow animation + traffic camera points
  - Military activity (live military-class ADS-B tracks)
  - Military bases (NTAD + OSM global military-site feed)
  - No-go / forbidden zones with restriction metadata
  - Airspace / restricted zones
- Object inspector panel with metadata and media preview
- Flight filtering controls (carrier / cargo / passenger patterns)
- Optimized responsive glass-panel HUD (prevents data-feed overlap on crowded screens)

## Tech Stack

- React + Vite
- CesiumJS
- Tailwind CSS
- Zustand (state)
- Browser `fetch` + timer/WebSocket-style polling patterns

## Access Model

Godseye uses a BYOK model: Bring Your Own Key.

- Use the hosted build directly at [https://godseye-x.web.app/](https://godseye-x.web.app/)
- If you want to run it locally or self-host it, bring your own API keys for the keyed integrations listed below

## BYOK Keys

If you want the full local/self-hosted experience, provide these keys in `scripts/local-secrets.sh`.

- `VITE_GOOGLE_MAPS_3D_KEY` or `VITE_GOOGLE_MAPS_API_KEY`
  Google Photorealistic 3D city tiles on zoom-in
- `VITE_YOUTUBE_API_KEY`
  YouTube live CCTV / webcam discovery
- `VITE_GUARDIAN_API_KEY`
  Guardian news enrichment for the intelligence wire
- `VITE_AISSTREAM_API_KEY`
  AISstream realtime vessel tracking for the Maritime layer
- `VITE_FIREBASE_RTDB_URL`
  Shared encrypted runtime cache endpoint for slow-changing Godseye data
- `VITE_GODSEYE_CACHE_SECRET`
  Client-side cache envelope secret used to encrypt/decrypt the shared RTDB cache payload
- `VITE_TXDOT_EMBED_IMAGES` (optional, default off)
  Set to `true` only after written TxDOT consent to embed TranStar/TxDOT camera JPEGs. Until then the UI flies to the camera and links the official viewer.

If a key is missing, Godseye does not crash.
It logs a browser console error stating that the key is missing and that the related data may or may not be available. NASA GIBS, CelesTrak, ADS-B mirrors, and the command box work without keys.

## Run Locally

### Requirements

- Node.js 18+
- npm 9+

### Install and start

```bash
cp scripts/local-secrets.example.sh scripts/local-secrets.sh
# fill in your keys
npm install
./scripts/with-local-secrets.sh npm run dev
```

Open `http://localhost:5173/`.

### Build

```bash
./scripts/with-local-secrets.sh npm run build
./scripts/with-local-secrets.sh npm run shared-cache:publish
./scripts/with-local-secrets.sh npm run preview
```

### Feed Audit (curl-based)

```bash
./scripts/feed_audit.sh
```

This runs direct API checks and prints live record counts by feed/region to help validate real-world coverage.

Detailed research notes are in [`docs/FEED_RESEARCH.md`](./docs/FEED_RESEARCH.md).

## Shared Runtime Cache

Godseye can optionally use a shared encrypted runtime cache backed by Firebase Realtime Database.

This cache is intended for slower-changing shared surfaces such as:

- Live Intel Wire / relay source payloads
- Verified CCTV manifest data
- Satellite catalog / TLE manifest payloads

It is not used for highly volatile live-position layers such as aircraft or live vessel movement, where direct source refresh still makes more sense.

When configured, the app:

- attempts to read the shared RTDB cache first
- verifies a custom integrity hash
- checks the cache timestamp against a 90 minute freshness window
- hydrates Godseye from that cache if it is still fresh
- rebuilds and republishes the cache when it is missing, stale, or invalid
- can prewarm the encrypted cache during CI or local ops with `npm run shared-cache:publish`

The payload stored in RTDB is encrypted on the client before upload and decrypted on the client at runtime.
For development/debugging, the browser console emits detailed shared-cache logs during the bootstrap flow.

## Project Structure

```text
src/
  components/
  constants/
  layers/
  shaders/
  store/
  workers/
```

## SHOW ME command box

Type natural language in the top-center box (or press `/`):

- `show me the ISS` — alias → NORAD 25544, CelesTrak OMM, live SGP4 position, fly + inspector
- `25544` — all-digit input is treated as a catalog number
- `show me a traffic cam at 105 and 45` — Houston TranStar / TxDOT ITS cameras near I-45 & SH-105 (Conroe)
- `show me live cams in Tokyo` — curated public YouTube live webcams (Shibuya, etc.). No API key required.
- `show me beach cams` — beach-category lives (Galveston, Coney Island, Waikoloa, …)
- `show me Times Square` — landmark live webcam + in-app youtube-nocookie player
- `cam in Tokyo` — public webcams / optional YouTube Data API search if `VITE_YOUTUBE_API_KEY` is set
- `show me flight UAL123` — locate by callsign or ICAO24 in the ADS-B feed and follow
- `I'm going for a night run` — opens opt-in **Safe Walk** (does not start GPS until you confirm)
- `I'm safe` — check-in; contacts are not notified until you tap send
- `get me out` — nearest NOAA / FIRMS / USGS threat, danger zone, escape heading

Ambiguous queries show a small type picker (satellite / camera / flight / place).

## Personal safety (opt-in only)

Safe Walk, I'm Safe, and Get Me Out are **fully opt-in**. Nothing records location until you turn Safe Walk on and grant browser Geolocation. GodsEye does not track anyone who did not turn this on themselves. There is no face recognition, no license-plate recognition, and no access to private/unsecured cameras.

**Privacy by default:** during a normal session the GPS trail and contacts stay in **browser localStorage on this device**. Nothing is transmitted to a server or a contact while you are walking. Last-known location is shared **only** when you trigger an emergency — Get Me Out, a missed check-in, or an expired Safe Walk timer — and only with contacts or a share link you already chose.

| Control | What it does |
| --- | --- |
| **Safe Walk** | Records *your* GPS trail on this device while the mode is on. You set an expected check-in time. Turn it off when you get home. The trail is not uploaded during the walk. |
| **I'm Safe** | Marks you checked-in locally. You can tap SMS/email to tell contacts you are safe. That tap is yours; the app does not send the trail to a server for a routine check-in. |
| **Get Me Out** | User-triggered emergency. Uses NOAA/NWS alerts, NASA FIRMS fires, and USGS quakes. Finds the nearest active threat, draws a danger zone, and suggests a route away (upwind / away from the hazard). Uses public OSRM if reachable, otherwise a geodesic heuristic. Optional Mapbox routing if `VITE_MAPBOX_ACCESS_TOKEN` is set. Last-known trail may then be published to a share link / contacts you already chose. 911 still requires you to tap Call. |

**Emergency share:** if `VITE_FIREBASE_RTDB_URL` is configured you can reserve `#/safe/{id}` locally. That URL stays empty until an emergency trigger, then a snapshot is written to `safetyShares/{id}` (never includes your contact list). Without Firebase, emergency sharing is only the SMS/email links you tap. A missed/expired timer publishes the last-known trail to that reserved link so chosen contacts can open it.

Owner actions: add Firebase if you want remote last-known pages after an emergency; otherwise local-only still works. Get Me Out does not require a routing key.

## Traffic cameras and legal notes

Houston TranStar and TxDOT ITS camera **locations** are catalogued (name, lat, lng) and proxied through `/api/cameras` because those agency hosts lack CORS.

**Do not hotlink or frame TranStar/TxDOT snapshot images** unless TxDOT has given written consent. Their terms prohibit it. The shipped UI therefore:

- flies the globe to the published camera
- opens the object inspector with attribution
- deep-links the official TranStar / TxDOT viewer
- keeps image embed **off** unless `VITE_TXDOT_EMBED_IMAGES=true` (and the same flag on the server)

**Live webcams** are a separate curated catalog (`src/data/publicLiveWebcams.json`) of owner-published YouTube live streams (EarthCam destination cams, USGS volcano observatories, NASA, Monterey Bay Aquarium, explore.org park cams, FNN Shibuya, ABC13 Houston/Galveston, SeeJH Jackson Hole, WebCam.NL Amsterdam, FOX 5 NYC). Each entry was checked keyless via YouTube oEmbed (HTTP 200 + iframe). Markers sit on the globe; click opens an in-app `youtube-nocookie` player with source attribution and a link to the original page. Channel-wide `live_stream?channel=` embeds are used only when a channel is a single dedicated live; multi-cam owners keep location-specific video IDs.

Optional: set `VITE_YOUTUBE_API_KEY` to search YouTube for additional public live webcams from SHOW ME. The built-in catalog works fully without that key.

Other cameras are **only** feeds intentionally published for public viewing: municipal 511 / Caltrans / TfL / Austin, curated WorldCams, and optional YouTube live webcams. Unsecured / private / Insecam-style cameras are forbidden and not implemented.

## Aircraft data terms

- OpenSky Network terms require a **written license** for operational or live-public use. GodsEye does not use OpenSky as the primary layer (browser CORS also blocks it). Treat any OpenSky fallback as non-operational.
- ADS-B Exchange is **non-commercial only**. The live layer prefers ADS-B.lol / airplanes.live mirrors and a same-origin `/api/flights` relay.

## Data Sources (Public)

- OpenSky Network (`/api/states/all`) — last-resort only; see license warning above
- CelesTrak GP OMM (`gp.php?FORMAT=JSON` or `FORMAT=CSV`, ~2 hour cache; not TLE)
- ADSB.lol mirror (`/v2/point`, keyless ADS-B stream mirror)
- OurAirports global airports registry (`airports.csv`)
- USGS Earthquake GeoJSON feeds
- IRIS FDSN station feed (`fdsnws/station`) for global seismic network locations
- NASA EONET open events feed
- GDACS global disaster alert feed
- Wikidata SPARQL endpoint (recent ongoing armed conflicts with coordinates)
- NOAA/NWS active weather alerts feed (`api.weather.gov/alerts/active`)
- NOAA NDBC latest buoy observations (`latest_obs.txt`, proxied for browser CORS)
- Smithsonian GVP / USGS Weekly Volcanic Activity RSS (`WeeklyVolcanoRSS.xml`, georss points)
- NOAA SWPC aurora model grid (`ovation_aurora_latest.json`, global probability cells)
- NOAA AviationWeather METAR API (`/api/data/metar`, regional pulls + proxy fallback)
- NASA FIRMS MODIS global 24h active-fire CSV (direct + proxy failover ingest)
- NOAA AviationWeather AIRSIGMET API (`/api/data/airsigmet`, polygon hazard overlays)
- NOAA SWPC GOES X-ray flare feed (`xray-flares-7-day.json`, class-ranked events)
- Open-Meteo current weather API
- Open-Meteo air-quality API
- Open/public municipal and curated world camera feeds
- Open geospatial traffic/airspace datasets
- WFP Global Ports ArcGIS FeatureServer (public global maritime infrastructure points)
- AISstream WebSocket feed (optional key) for realtime ship positions
- US DOE ODIN real-time county outage feed
- WRI Global Power Plant Database (global infrastructure baseline)
- NTAD Military Bases (ArcGIS public layer)
- OpenStreetMap Overpass military/landuse feed (`military=*`, `landuse=military`) via bundled global snapshot (`/public/data/osmMilitarySites.json`)
- Curated global no-go/restricted location dataset (publicly documented exclusion/protection zones)
- IRIS FDSN event feed fallback (`service.iris.edu`)
- NASA TV / ISS live stream
- NASA GIBS WMTS (VIIRS thermal anomalies, IMERG precipitation)
- Houston TranStar CCTV catalog + TxDOT ITS Houston district camera status list

## Military Activity Data Notes

- Live military activity in this app is sourced from open ADS-B tracks and filtered/classified client-side (military callsign/operator/type heuristics).
- Many conflict/event APIs require account authentication or keys (for example ACLED), so this build keeps the default experience keyless and frontend-only.
- Conflict layer uses public Wikidata entries and should be treated as OSINT context, not authoritative military-grade intelligence.

## Feed Resilience

- Multi-source fallback is enabled for satellites (CelesTrak GP OMM JSON, then CSV, then legacy TLE pages / bundled manifest).
- Seismic ingest uses USGS feeds first and falls back to IRIS text feed parsing if USGS is unavailable.
- CCTV ingest prioritizes live-capable streams/embeds; if a source only exposes still images, those are treated as fallback mode.
- Each layer fails independently and surfaces `FEED OFFLINE` state without crashing other layers.

## Vercel `/api` functions

The Vite dev plugin and `server/` dispatcher expose the same routes locally. On Vercel, `api/[...path].js` adapts that dispatcher.

| Route | Purpose |
| --- | --- |
| `GET /api/cameras` | Houston TranStar + TxDOT HOU camera catalog (locations + official viewer URLs). Cached ~30 min. |
| `GET /api/cameras/snapshot` | Agency JPEG proxy. **403 unless** `VITE_TXDOT_EMBED_IMAGES` / `TXDOT_EMBED_IMAGES` is true. |
| `GET /api/flights?callsign=` / `?icao=` | ADS-B lookup for the command box |
| Existing `/api/cctv/*`, `/api/flights`, `/api/radio/*`, `/api/health` | Unchanged |

No new Vercel `/api` routes are required for Safe Walk / I'm Safe / Get Me Out (Geolocation and optional Firebase RTDB are client-side).

## Notes

- The globe still builds and runs with **no API keys**. Optional Vercel functions only help CORS-blocked agency catalogs and flight lookup.
- Some feeds can intermittently fail due to CORS limits, region blocks, source downtime, or third-party rate limiting.
- The app degrades gracefully and keeps other layers active when one source is unavailable.
- Local secrets are loaded through `scripts/local-secrets.sh`, which is gitignored.
- GitHub Actions builds use repository secrets for the same keyed integrations.
- Without `VITE_GOOGLE_MAPS_3D_KEY` / `VITE_GOOGLE_MAPS_API_KEY`, the globe falls back to OSM 3D buildings where available.
- Owner action: request written TxDOT consent before turning on camera image embed. Optional `VITE_YOUTUBE_API_KEY` adds live-webcam search on top of the keyless curated catalog. OpenSky operational use needs a written OpenSky license. Optional: set `VITE_FIREBASE_RTDB_URL` if `#/safe/{id}` should receive a last-known trail **after an emergency only**; Safe Walk stays local-only without it. Optional `VITE_MAPBOX_ACCESS_TOKEN` improves Get Me Out road snapping (OSRM heuristic works without it).

## Credits

Built with ❤️ by - **Vrushank Patel**

## License

Licensed under Apache License 2.0. See [LICENSE](./LICENSE).
