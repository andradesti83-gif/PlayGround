#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to the screenshot output directory}"
export CAPTURE_URL CAPTURE_DIR

/usr/bin/time -p bash -n "$PROJECT_DIR/capture.sh"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
/usr/bin/time -p node --input-type=module <<'NODE'
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const runtime = join(process.env.HOME, '.local/share/omgithub-playwright');
const require = createRequire(join(runtime, 'package.json'));
const { chromium } = require('playwright');
const configPath = join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json');
let config;
try {
  config = JSON.parse(readFileSync(configPath, 'utf8'));
} catch (error) {
  console.error(`Browser configuration unavailable: ${error.message}`);
  process.exit(75);
}
if (process.platform === 'linux') {
  try { process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim(); }
  catch (error) { console.error(`Browser display unavailable: ${error.message}`); process.exit(75); }
}
const url = process.env.CAPTURE_URL;
const output = process.env.CAPTURE_DIR;
mkdirSync(output, { recursive: true });
let browser;
let exitCode = 0;
const fail = (message, code = 1) => { console.error(message); exitCode = code; };
try {
  try {
    browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 });
  } catch (error) {
    fail(`Could not launch capture browser: ${error.message}`, 75);
  }
  if (browser) {
    for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      let page;
      try {
        page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        page.setDefaultTimeout(30000);
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        let response;
        try {
          response = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
        } catch (error) {
          fail(`Temporary navigation failure for ${name}: ${error.message}`, 75);
          break;
        }
        if (!response?.ok()) {
          const status = response?.status();
          fail(`Preview returned HTTP ${status ?? 'no response'} for ${name}`, !status || [408, 429, 500, 502, 503, 504].includes(status) ? 75 : 1);
          break;
        }
        await page.locator('canvas').waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForFunction(() => {
          const canvas = document.querySelector('canvas');
          return !!canvas && canvas.width > 0 && canvas.height > 0 && document.fonts.status === 'loaded';
        }, { timeout: 30000 });
        await page.locator('.title').waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(1200);
        if (pageErrors.length) throw new Error(`Browser rendering error: ${pageErrors.join('; ')}`);
        await page.screenshot({ path: join(output, `final-${name}.png`), timeout: 30000 });
        console.log(`Saved ${name} capture: ${join(output, `final-${name}.png`)}`);
      } catch (error) {
        fail(`${name} capture failed: ${error.message}`);
        break;
      } finally {
        await page?.close().catch(error => console.error(`Could not close capture page: ${error.message}`));
      }
    }
  }
} finally {
  try { await browser?.close(); }
  catch (error) { console.error(`Could not close capture browser: ${error.message}`); exitCode ||= 75; }
}
process.exitCode = exitCode;
NODE
