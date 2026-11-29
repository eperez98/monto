import { describe, expect, it } from 'vitest';
import { updateVersionLabel, versionLabel } from './version';

describe('versionLabel', () => {
  it('formats prerelease versions', () => {
    expect(versionLabel('0.4.8-beta.2')).toBe('0.4.8 Beta 2');
    expect(versionLabel('v1.0.0-rc.1')).toBe('1.0.0 Release Candidate 1');
    expect(versionLabel('1.2.3')).toBe('1.2.3');
  });
});

describe('updateVersionLabel', () => {
  it('uses the public revision in an official release title', () => {
    expect(updateVersionLabel({ version: '1.0.5', name: 'Monto 1.0.2.2A — Confianza' })).toBe('1.0.2.2A');
    expect(updateVersionLabel({ version: '1.0.6', name: 'Monto v1.0.2.2B — Confianza' })).toBe('1.0.2.2B');
  });

  it('falls back to the installed client’s version labels for other titles', () => {
    expect(updateVersionLabel({ version: '1.0.5', name: 'v1.0.5' })).toBe('1.0.2.2A');
    expect(updateVersionLabel({ version: '1.2.3', name: 'Monto v1.2.3 — Release' })).toBe('1.2.3');
  });
});
