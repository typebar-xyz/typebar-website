// Renders src/social-card.html to public/social-card.png with headless Chrome.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

execFileSync(CHROME, [
  '--headless',
  '--hide-scrollbars',
  '--window-size=1200,630',
  '--virtual-time-budget=5000',
  `--screenshot=${resolve('public/social-card.png')}`,
  `file://${resolve('src/social-card.html')}`,
], { stdio: 'inherit' });
