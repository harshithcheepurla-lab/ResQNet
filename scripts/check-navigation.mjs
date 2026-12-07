import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (path) => readFileSync(path, 'utf8');
const app = read('src/App.tsx');
const navBlock = app.match(/const nav=\[(.*?)\] as const;/s)?.[1];
if (!navBlock) throw new Error('Could not find the sidebar route list.');
const sidebarRoutes = [...navBlock.matchAll(/\['[^']+','([^']+)'/g)].map((match) => match[1]);
const registeredRoutes = new Set([...app.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1]));
const missingSidebarRoutes = sidebarRoutes.filter((route) => !registeredRoutes.has(route));
if (missingSidebarRoutes.length) throw new Error(`Sidebar routes without a registered page: ${missingSidebarRoutes.join(', ')}`);

const files = ['src/App.tsx', 'src/components/AuthPage.tsx', 'src/components/ResourcesPage.tsx', 'src/incidents/IncidentPages.tsx', 'src/location/LocationSelector.tsx'];
const localTargets = new Set();
for (const file of files) {
  const source = read(file);
  for (const match of source.matchAll(/\bto="(\/[a-zA-Z0-9_/-]*)"/g)) localTargets.add(match[1]);
}
const applicationOnlyRoutes = new Set(['/', '/welcome', '/login']);
const unresolvedTargets = [...localTargets].filter((route) => !registeredRoutes.has(route) && !applicationOnlyRoutes.has(route));
if (unresolvedTargets.length) throw new Error(`Internal links without a route: ${unresolvedTargets.join(', ')}`);

for (const id of ['how', 'features']) {
  if (!app.includes(`id="${id}"`) || !app.includes(`href="#${id}"`)) throw new Error(`Landing page anchor #${id} is not wired.`);
}
console.log(`Navigation wiring passed: ${sidebarRoutes.length} sidebar routes, ${localTargets.size} internal link targets, and landing anchors.`);
