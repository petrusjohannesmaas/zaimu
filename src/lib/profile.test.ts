import { describe, expect, it } from 'vitest';
import { EMPTY_PROFILE, initials, parseProfile } from './profile';

describe('initials', () => {
  it('uses the letter of a single name', () => {
    expect(initials('Petrus')).toBe('P');
  });

  it('uses the first and last letters of two names', () => {
    expect(initials('Petrus Maas')).toBe('PM');
  });

  it('uses the first and last letters of three names', () => {
    expect(initials('Petrus Johannes Maas')).toBe('PM');
  });

  it('is empty for a name with nothing in it', () => {
    expect(initials('')).toBe('');
    expect(initials('   ')).toBe('');
  });
});

describe('parseProfile', () => {
  it('reads a saved profile', () => {
    expect(parseProfile({ name: 'Petrus', subtitle: 'Money diary', photo: true })).toEqual({
      name: 'Petrus',
      subtitle: 'Money diary',
      photo: true,
    });
  });

  it('falls back to an empty profile for anything else', () => {
    expect(parseProfile(null)).toEqual(EMPTY_PROFILE);
    expect(parseProfile({ name: 7, photo: 'yes' })).toEqual(EMPTY_PROFILE);
  });
});
