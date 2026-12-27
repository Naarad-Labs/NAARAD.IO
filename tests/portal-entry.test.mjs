import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ROOT = new URL('../', import.meta.url);
globalThis.fetch = async (input) => {
  const url = String(input);
  if (!url.startsWith('/')) return new Response('missing', { status: 404 });
  const file = new URL(url.slice(1), ROOT);
  return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('missing', { status: 404 });
};

const Media = await import('../app/media.js');
const JourneyView = await import('../app/views/journey.js');
const StudioView = await import('../app/views/studio.js');
await Media.loadMedia();

test('public journey page renders one external visitor sign-in CTA and keeps offline journey content', async () => {
  const html = await JourneyView.render();
  const links = [...html.matchAll(/href="https:\/\/app\.naarad\.io\/journey\/\?accounts=on"/g)];
  assert.equal(links.length, 1);
  assert.match(html, /href="https:\/\/app\.naarad\.io\/journey\/\?accounts=on"[^>]*>Visitor sign-in/);
  assert.doesNotMatch(html, /https:\/\/app\.naarad\.io\/creators\//);
  assert.match(html, /Everything here is kept on this device\./);
  assert.match(html, /id="journey-tab-journey"/);
  assert.match(html, /data-journal-form/);

  const body = await JourneyView.renderBody({ breadcrumb: 'Profile' });
  assert.doesNotMatch(body, /https:\/\/app\.naarad\.io\/journey\/\?accounts=on/);
});

test('public creator studio create view renders one external creator sign-in CTA and keeps local drafts', async () => {
  const html = await StudioView.render();
  const links = [...html.matchAll(/href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"/g)];
  assert.equal(links.length, 1);
  assert.match(html, /href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"[^>]*>Sign in to Creator Studio/);
  assert.doesNotMatch(html, /https:\/\/app\.naarad\.io\/journey\//);
  assert.match(html, /class="studio-picker"/);
  assert.match(html, /class="studio-builder"/);
  assert.match(html, /class="studio-drafts"/);
  assert.match(html, /data-studio="save"/);
});

test('public creator studio profile view renders one external creator sign-in CTA without duplicating links', async () => {
  const html = await StudioView.render({ studioNav: 'profile' });
  const links = [...html.matchAll(/href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"/g)];
  assert.equal(links.length, 1);
  assert.match(html, /href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"[^>]*>Sign in to Creator Studio/);
  assert.doesNotMatch(html, /https:\/\/app\.naarad\.io\/journey\//);
  assert.match(html, /class="studio-nav"/);
  assert.match(html, /Your profile/);
  assert.match(html, /id="journey-tab-journey"/);
});
