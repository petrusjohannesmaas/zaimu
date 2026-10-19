import '@fontsource-variable/geist';
import './app.css';
import './themes';
import { mount } from 'svelte';
import App from './App.svelte';
import { settings } from './lib/settings.svelte';

if (import.meta.env.VITE_E2E) {
  await import('@wdio/tauri-plugin');
}

// Apply the saved theme and accent before the first frame.
await settings.load().catch((error) => console.error('Could not load settings', error));

const target = document.getElementById('app');
if (!target) {
  throw new Error('Missing #app element');
}

export default mount(App, { target });
