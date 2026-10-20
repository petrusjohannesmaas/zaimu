// The owner's name, subtitle and photo flag. They live in the settings store's
// `profile` key; the photo files use the reserved image id zero.

export type Profile = {
  name: string;
  subtitle: string;
  photo: boolean;
};

export const EMPTY_PROFILE: Profile = { name: '', subtitle: '', photo: false };

/** The first letter of the first and last name, as the header shows them. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

/** A saved profile, or the empty one when the value is not what was stored. */
export function parseProfile(value: unknown): Profile {
  if (!value || typeof value !== 'object') return { ...EMPTY_PROFILE };
  const saved = value as Record<string, unknown>;
  if (typeof saved.name !== 'string' || typeof saved.subtitle !== 'string' || typeof saved.photo !== 'boolean') {
    return { ...EMPTY_PROFILE };
  }
  return { name: saved.name, subtitle: saved.subtitle, photo: saved.photo };
}
