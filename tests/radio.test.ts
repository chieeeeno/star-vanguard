import { describe, expect, it } from 'vitest';
import { RADIO_SCRIPT } from '../src/core/radio';

describe('radio comms script integrity', () => {
  it('defines valid non-empty messages with positive display durations', () => {
    const entries = Object.entries(RADIO_SCRIPT);
    expect(entries.length).toBeGreaterThanOrEqual(8);

    for (const [key, msg] of entries) {
      expect(msg.id).toBe(key);
      expect(msg.callsign.trim().length).toBeGreaterThan(0);
      expect(msg.text.trim().length).toBeGreaterThan(0);
      expect(msg.duration).toBeGreaterThan(1);
    }
  });
});
