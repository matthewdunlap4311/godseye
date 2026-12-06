import React, { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../store/useStore';
import { runCommand } from '../services/commandResolver';
import { applyCameraEmbedPolicy } from '../services/agencyCameras';
import { buildCameraInspector, inspectAndMaybeTrack, flyToLonLat, enableLayer } from '../services/globeNavigate';
import { buildLiveWebcamInspector } from '../services/publicLiveWebcams';

const PLACEHOLDER = 'show me live cams in Tokyo · beach cams · Times Square · the ISS';

export default function CommandBox() {
    const viewer = useStore((s) => s.viewerRef);
    const inputRef = useRef(null);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('idle');
    const [message, setMessage] = useState('');
    const [ambiguous, setAmbiguous] = useState(null);
    const [picker, setPicker] = useState([]);

    const resetTransient = () => {
        setAmbiguous(null);
        setPicker([]);
    };

    const submit = useCallback(async (text, forcedIntent = null) => {
        const value = String(text || '').trim();
        if (!value) return;
        setStatus('resolving');
        setMessage('Resolving…');
        resetTransient();
        try {
            const { parsed, result } = await runCommand(value, { viewer, forcedIntent });
            if (result.ambiguous) {
                setStatus('ambiguous');
                setAmbiguous({ parsed, options: result.options || parsed.options || [] });
                setMessage('Which type of target?');
                return;
            }
            if (result.kind === 'camera-picker') {
                setStatus('picker');
                setPicker(result.cameras || []);
                setMessage(result.message || 'Pick a camera');
                return;
            }
            if (!result.ok) {
                setStatus('error');
                setMessage(result.message || 'No match');
                return;
            }
            setStatus('done');
            if (result.kind === 'satellite') {
                setMessage(`${result.record.name} · NORAD ${result.record.id}`);
            } else if (result.kind === 'flight') {
                setMessage(`${result.flight.callsign} · ${result.source}`);
            } else if (result.kind === 'camera' || result.kind === 'live-webcam') {
                setMessage(result.camera.name);
            } else if (result.kind === 'place') {
                setMessage(result.place.name);
            } else if (result.kind === 'safewalk-consent') {
                setMessage('Safe Walk is opt-in. Confirm in the safety panel to start recording your GPS.');
            } else if (result.kind === 'safewalk-start') {
                setMessage(`Safe Walk on · ${result.purpose || 'walk'}`);
            } else if (result.kind === 'checkin') {
                setMessage("Checked in as safe. Contacts are not notified until you tap send.");
            } else if (result.kind === 'evacuate') {
                setMessage('Get Me Out is user-triggered. Contacts and 911 stay quiet until you tap them.');
            } else {
                setMessage('Locked');
            }
        } catch (err) {
            setStatus('error');
            setMessage(err?.message || 'Command failed');
        }
    }, [viewer]);

    useEffect(() => {
        const onKey = (event) => {
            if (event.key === '/' && event.target === document.body) {
                event.preventDefault();
                inputRef.current?.focus();
            }
            if (event.key === '/' && event.target.tagName !== 'INPUT' && event.target.tagName !== 'TEXTAREA') {
                event.preventDefault();
                inputRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const handleSubmit = (event) => {
        event.preventDefault();
        submit(query);
    };

    const chooseAmbiguous = (intent) => {
        submit(query, intent);
    };

    const chooseCamera = async (camera) => {
        const isLive = camera?.feedKind === 'live-webcam' || camera?.layerType === 'liveWebcams';
        const feed = isLive ? camera : applyCameraEmbedPolicy(camera);
        enableLayer(isLive ? 'liveWebcams' : 'cctv');
        if (viewer && !viewer.isDestroyed()) {
            await flyToLonLat(viewer, Number(feed.lng), Number(feed.lat), isLive ? 2800 : 2400, { pitch: -35, duration: 1.6 });
        }
        if (isLive) {
            inspectAndMaybeTrack(buildLiveWebcamInspector(feed), { follow: false });
            useStore.getState().setLiveWebcamPlayer?.(feed);
        } else {
            inspectAndMaybeTrack(buildCameraInspector(feed), { follow: false });
        }
        setStatus('done');
        setMessage(feed.name);
        setPicker([]);
    };

    return (
        <div className="command-box pointer-events-auto z-20">
            <form onSubmit={handleSubmit} className="command-box__form">
                <span className="command-box__prompt">SHOW ME</span>
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        if (status !== 'idle' && status !== 'resolving') setStatus('idle');
                    }}
                    placeholder={PLACEHOLDER}
                    className="command-box__input"
                    aria-label="Natural language command"
                    autoComplete="off"
                    spellCheck={false}
                />
                <button type="submit" className="command-box__go" disabled={status === 'resolving'}>
                    {status === 'resolving' ? '…' : 'GO'}
                </button>
            </form>
            {(message || ambiguous || picker.length > 0) && (
                <div className="command-box__panel">
                    {message && (
                        <div className={`command-box__status is-${status}`}>{message}</div>
                    )}
                    {ambiguous?.options?.length > 0 && (
                        <div className="command-box__choices">
                            {ambiguous.options.map((intent) => (
                                <button
                                    key={intent}
                                    type="button"
                                    className="command-box__choice"
                                    onClick={() => chooseAmbiguous(intent)}
                                >
                                    {intent}
                                </button>
                            ))}
                        </div>
                    )}
                    {picker.length > 0 && (
                        <div className="command-box__choices command-box__choices--stack">
                            {picker.map((cam) => (
                                <button
                                    key={cam.id}
                                    type="button"
                                    className="command-box__choice command-box__choice--wide"
                                    onClick={() => chooseCamera(cam)}
                                >
                                    <span>{cam.name}</span>
                                    <span className="command-box__choice-meta">{cam.provider}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
