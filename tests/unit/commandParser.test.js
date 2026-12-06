import { describe, expect, it } from 'vitest';
import { parseCommand, extractHighways } from '../../src/services/commandParser';

describe('commandParser', () => {
    it('parses ISS as a satellite', () => {
        const parsed = parseCommand('show me the ISS');
        expect(parsed.intent).toBe('satellite');
        expect(parsed.noradId).toBe('25544');
    });

    it('treats all-digit input as a NORAD catalog number', () => {
        const parsed = parseCommand('25544');
        expect(parsed.intent).toBe('satellite');
        expect(parsed.noradId).toBe('25544');
    });

    it('parses a traffic cam at 105 and 45', () => {
        const parsed = parseCommand('show me a traffic cam at 105 and 45');
        expect(parsed.intent).toBe('camera');
        expect(extractHighways(parsed.raw)).toEqual(expect.arrayContaining(['105', '45']));
    });

    it('parses cam in Tokyo as a camera with a place', () => {
        const parsed = parseCommand('cam in Tokyo');
        expect(parsed.intent).toBe('camera');
        expect(parsed.place?.name).toBe('Tokyo');
    });

    it('parses live cams in Tokyo as a camera query', () => {
        const parsed = parseCommand('show me live cams in Tokyo');
        expect(parsed.intent).toBe('camera');
        expect(parsed.place?.name).toBe('Tokyo');
    });

    it('parses beach cams as a camera query', () => {
        const parsed = parseCommand('show me beach cams');
        expect(parsed.intent).toBe('camera');
    });

    it('parses Times Square as a live-webcam landmark', () => {
        const parsed = parseCommand('show me Times Square');
        expect(parsed.intent).toBe('camera');
    });

    it('parses flight UAL123', () => {
        const parsed = parseCommand('show me flight UAL123');
        expect(parsed.intent).toBe('flight');
        expect(parsed.flight?.value).toBe('UAL123');
    });

    it('parses a bare city as a place', () => {
        const parsed = parseCommand('show me Houston');
        expect(parsed.intent).toBe('place');
        expect(parsed.place?.name).toBe('Houston');
    });

    it('parses a night run as an opt-in Safe Walk', () => {
        const parsed = parseCommand("I'm going for a night run");
        expect(parsed.intent).toBe('safewalk');
        expect(parsed.purpose).toMatch(/night run/i);
    });

    it('parses I am safe as a check-in', () => {
        const parsed = parseCommand("I'm safe");
        expect(parsed.intent).toBe('checkin');
    });

    it('parses get me out as an emergency evacuate command', () => {
        const parsed = parseCommand('get me out');
        expect(parsed.intent).toBe('evacuate');
    });
});
