import { parseAttribution } from '$lib/components/shell';
import attributionHtml from '../../logo-attribution.txt?raw';

// What Settings, Info shows. The logo credit comes from logo-attribution.txt
// at the project root, as Flaticon hands it out.
export const appInfo = {
  name: 'Zaimu',
  description: 'Your personal money diary',
  logo: '/app-logo.png',
  attribution: parseAttribution(attributionHtml),
};
