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
});
