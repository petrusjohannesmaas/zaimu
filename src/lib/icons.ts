// Every Lucide icon is known offline. The shortlist fills the picker, and a
// typed name previews any icon in the package. Only the icons actually shown
// are loaded.
import type { Component } from 'svelte';

const modules = import.meta.glob<{ default: Component }>('/node_modules/@lucide/svelte/dist/icons/*.svelte');

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** About forty icons that suit a money diary. */
export const SHORTLIST = [
  'shopping-cart',
  'house',
  'zap',
  'fuel',
  'cross',
  'cookie',
  'utensils',
  'coffee',
  'shopping-bag',
  'repeat',
  'clapperboard',
  'gift',
  'hand-heart',
  'piggy-bank',
  'wrench',
  'banknote',
  'briefcase',
  'car',
  'bus',
  'train-front',
  'plane',
  'bike',
  'book-open',
  'dumbbell',
  'heart-pulse',
  'stethoscope',
  'graduation-cap',
  'baby',
  'paw-print',
  'gamepad-2',
  'headphones',
  'film',
  'phone',
  'wifi',
  'laptop',
  'shirt',
  'scissors',
  'hammer',
  'paintbrush',
  'leaf',
  'ice-cream-cone',
  'pizza',
  'beer',
  'wine',
];

export function isKnownIcon(name: string): boolean {
  return NAME.test(name) && iconPath(name) in modules;
}

function iconPath(name: string): string {
  return `/node_modules/@lucide/svelte/dist/icons/${name}.svelte`;
}

/** The icon component for a Lucide name, or null when there is no such icon. */
export async function loadIcon(name: string): Promise<Component | null> {
  if (!isKnownIcon(name)) return null;
  const load = modules[iconPath(name)];
  const module = await load();
  return module.default;
}
