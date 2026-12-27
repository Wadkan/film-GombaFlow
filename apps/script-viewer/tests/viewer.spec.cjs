const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { startPwaServer } = require('./helpers/pwa-server.cjs');

const root = path.resolve(__dirname, '../../..');
const html = fs.readFileSync(path.join(__dirname, '../viewer.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../viewer.css'), 'utf8');
const viewer = fs.readFileSync(path.join(__dirname, '../viewer.js'), 'utf8');
const script = fs.readFileSync(path.join(root, 'local-workflows/script-and-cut-workflows/gombaFlow/projects/2-unlimited-claude-code-for/3-script.md'), 'utf8');
const writerScript = fs.readFileSync(path.join(__dirname, 'fixtures/001-scriptwriter.md'), 'utf8');
const numeric001 = script.replace('2-unlimited-claude-code-for', '001').replaceAll('timeline 2 script', 'timeline 001 script');
const core = fs.readFileSync(path.join(__dirname, '../core.js'), 'utf8');
const directHtml = html
  .replace('/* VIEWER_CSS */', () => css)
  .replace('/* VIEWER_JS */', () => viewer)
  .replace('/* CORE_SOURCE */', () => core);

test('filter and read a recording script', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(({ script, core }) => { window.__viewerHost = { script, core }; }, { script, core });
  await page.setContent(directHtml);
  await page.evaluate(script => window.viewerOpen(script), script);
  const recordingCount = page.locator('#typesBtn + #recordingCount');
  await expect(recordingCount).toHaveText('16/16');
  await expect(page.locator('#partInfo')).toBeVisible();
  await expect(page.locator('#partDetails')).toHaveText(/^#1 - /);
  await page.getByLabel('Fejezet').selectOption({ label: 'C4 — Megvalósítás' });
  await page.getByLabel('Felvétel típusa').selectOption({ label: 'b-roll' });
  await page.getByLabel('Helyszín').selectOption({ label: 'Helyszín B' });
  await page.getByLabel('Felvételi állapot').selectOption({ label: 'Nincs felvéve' });
  await page.getByRole('button', { name: /Tartalomtípusok/ }).click();
  await page.getByLabel('Képernyő-akció').uncheck();
  await page.getByRole('button', { name: 'Bezárás' }).click();
  await page.getByLabel('Keresés a narrációban').fill('gomba-gemma');
  await expect(recordingCount).toHaveText('0/0');
  await expect(page.locator('#results .result')).toHaveCount(0);
  await expect(page.locator('#partDetails')).toBeHidden();
  await page.getByLabel('Keresés a narrációban').fill('modell');
  await expect(page.locator('#results .result').first()).toBeVisible();
  await page.locator('#results .result').first().click();
  await expect(page.locator('#cue')).toContainText('serpenyő timeline 2 script');
  await expect(page.locator('.bottom')).toBeVisible();
  await expect(page.locator('.top')).toBeVisible();
  await page.getByLabel('Fejezet').selectOption('all');
  await page.getByLabel('Felvétel típusa').selectOption('all');
  await page.getByLabel('Helyszín').selectOption('all');
  await page.getByLabel('Keresés a narrációban').fill('');
  await page.locator('#results .result').first().click();
  await page.evaluate(() => {
    const start=new Event('touchstart'), end=new Event('touchend');
    start.touches=[{clientX:300,clientY:350}];end.changedTouches=[{clientX:100,clientY:355}];
    document.getElementById('content').dispatchEvent(start);
    document.getElementById('content').dispatchEvent(end);
  });
  await expect(page.locator('#cue')).toContainText('script 2 serpenyő');
  await page.getByLabel('Felvéve', {exact:true}).click();
  await expect(page.locator('#cue')).toContainText('script 3 serpenyő');
  await expect(recordingCount).toHaveText('15/16');
  await page.getByLabel('Keresés a narrációban').fill('16 gigabájt');
  await page.locator('#results .result').last().click();
  await page.getByRole('button', {name:/Tartalomtípusok/}).click();
  await page.getByLabel('Képernyő-akció').check();
  await page.getByRole('button', {name:'Bezárás'}).click();
  await expect(page.locator('#content')).toContainText('PARAMETER num_ctx 32768');
  await expect(page.locator('#content script')).toHaveCount(0);
  const partInfo = page.locator('#partInfo');
  const partInfoBeforeScroll = await partInfo.boundingBox();
  await page.locator('#content').evaluate(el => { el.scrollTop=el.scrollHeight; });
  expect(await partInfo.boundingBox()).toEqual(partInfoBeforeScroll);
  const cueY= (await page.locator('.cuebar').boundingBox()).y;
  expect(await page.locator('#content').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  expect((await page.locator('.cuebar').boundingBox()).y).toBe(cueY);
  expect((await page.locator('.top').boundingBox()).y).toBe(0);
  const footer=await page.locator('.bottom').boundingBox();
  const readerBox = await page.locator('#content').boundingBox();
  expect(readerBox.y + readerBox.height).toBe(footer.y);
  expect(footer.y + footer.height).toBe(partInfoBeforeScroll.y);
  expect(Math.round(partInfoBeforeScroll.y + partInfoBeforeScroll.height)).toBe(844);
  await expect(page.locator('#content')).not.toContainText('const greeting');
  for (const route of ['button', 'swipe', 'picker', 'record']) {
    await test.step('new part starts below pinned header: '+route, async () => {
      await page.getByLabel('Keresés a narrációban').fill('');
      await page.getByLabel('Felvételi állapot').selectOption(route==='record'?'no':'all');
      await page.getByLabel('Keresés a narrációban').focus();
      await page.locator('#results [data-id="7"]').click();
      await page.locator('#content').evaluate(el => { el.scrollTop=el.scrollHeight; });
      expect(await page.locator('#content').evaluate(el=>el.scrollTop)).toBeGreaterThan(300);
      const scrolledNarration=await page.getByRole('heading', {name:'Narráció'}).boundingBox();
      const contentBox=await page.locator('#content').boundingBox();
      expect(scrolledNarration.y).toBeLessThan(contentBox.y);
      const cueBox=await page.locator('.cuebar').boundingBox();
      expect(cueBox.y+cueBox.height).toBeLessThanOrEqual(contentBox.y);
      if(route==='button') await page.getByRole('button',{name:'Következő rész'}).click();
      if(route==='swipe') await page.evaluate(() => {
        const start=new Event('touchstart'),end=new Event('touchend');
        start.touches=[{clientX:300,clientY:350}];end.changedTouches=[{clientX:100,clientY:355}];
        document.getElementById('content').dispatchEvent(start);
        document.getElementById('content').dispatchEvent(end);
      });
      if(route==='picker') {
        await page.getByLabel('Keresés a narrációban').focus();
        await page.locator('#results [data-id="8"]').click();
      }
      if(route==='record') await page.getByLabel('Felvéve',{exact:true}).click();
      await expect(page.locator('#partDetails')).toHaveText(/^#8 - /);
      expect(await page.locator('#content').evaluate(el => el.scrollTop)).toBe(0);
      const narration=await page.getByRole('heading', {name:'Narráció'}).boundingBox();
      expect(narration.y).toBeGreaterThanOrEqual(cueBox.y+cueBox.height);
    });
  }
  for (const width of [320, 390, 700, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator('#partInfo')).toBeVisible();
    await expect(page.getByLabel('Keresés a narrációban')).toBeVisible();
    const partRow = await partInfo.boundingBox();
    const previous = await page.getByRole('button', {name:'Előző rész'}).boundingBox();
    const next = await page.getByRole('button', {name:'Következő rész'}).boundingBox();
    expect(previous.x + previous.width).toBeLessThan(partRow.x);
    expect(partRow.x + partRow.width).toBeLessThan(next.x);
    expect(previous.y + previous.height).toBe(next.y + next.height);
  }
});

test('shows browser failures on screen for diagnosis', async ({page}) => {
  await page.setContent(directHtml);
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', {message:'diagnostic test failure', filename:'viewer', lineno:42})));
  await expect(page.locator('#viewerDiagnostic')).toBeVisible();
  await expect(page.locator('#viewerDiagnostic')).toContainText('diagnostic test failure');
  await expect(page.locator('#viewerDiagnostic')).toContainText('42');
});



async function verifyStoryTypes(page, exchange = false) {
  const upload = async markdown => {
    await page.locator('#scriptFile').evaluate(input => { input.value = ''; });
    await page.setInputFiles('#scriptFile', { name: 'story.md', mimeType: 'text/markdown', buffer: Buffer.from(markdown) });
  };
  await upload(numeric001);
  await expect(page.locator("#partDetails")).toHaveText(/^#1 - /);
  await page.locator('#status').selectOption('all');
  await expect.poll(() => page.evaluate(async () => { const db = await GombaFlowStorage.open(); const s = await db.read(); db.close(); return s.preferences.status; })).toBe('all');
  await page.getByLabel('Felvéve', { exact: true }).check();
  await page.getByRole('button', { name: 'Következő rész' }).click();
  await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
  await upload(writerScript);
  await expect(page.locator('#cue')).toHaveText('001-001-001');
  await expect(page.locator('#partDetails')).not.toContainText('Helyszín');
  await expect(page.locator('#location option')).toHaveCount(1);
  await page.locator('#clip').selectOption('on-location speech');
  await expect(page.locator('#cue')).toHaveText('001-001-002');
  await page.locator('#clip').selectOption('all');
  await page.locator('#search').fill('Eredeti mondat 2');
  await page.locator('[data-id="001-001-002"]').click();
  await page.locator('#search').fill('');
  await page.getByLabel('Felvéve', { exact: true }).check();
  await page.getByRole('button', { name: 'Következő rész' }).click();
  await expect(page.locator('#cue')).toHaveText('001-001-003');
  if (exchange) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Pipák exportja' }).click();
    const stream = await (await pending).createReadStream();
    const chunks = []; for await (const chunk of stream) chunks.push(chunk);
    const payload = JSON.parse(Buffer.concat(chunks).toString());
    expect(payload).toMatchObject({ topic_id: '001', storyType: 'freezWithMe', recorded: { '001-001-002': true } });
    await page.locator('#checkmarkFile').setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...payload, storyType: 'gombaFlow' })) });
    await expect(page.locator('#viewerDiagnostic')).toBeVisible();
    await page.reload();
    await expect(page.locator('#cue')).toHaveText('001-001-003');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#checkmarkFile').setInputFiles({ name: 'checks.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...payload, recorded: { '001-001-001': true } })) });
    await expect.poll(() => page.evaluate(async () => { const db = await GombaFlowStorage.open(); const s = await db.read(); db.close(); return s.freezWithMeTopics['001'].recorded['001-001-001']; })).toBe(true);
    await page.evaluate(() => {
      const original = File.prototype.text;
      File.prototype.text = async function () {
        const text = await original.call(this);
        await new Promise(resolve => { window.releaseCheckImport = resolve; });
        File.prototype.text = original;
        return text;
      };
    });
    await page.locator('#checkmarkFile').setInputFiles({ name: 'delayed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...payload, recorded: { '001-001-003': true } })) });
    await expect.poll(() => page.evaluate(() => typeof window.releaseCheckImport)).toBe('function');
    await page.getByRole('button', { name: 'Scriptek' }).click();
    await page.locator('[data-open="001"][data-story-type="gombaFlow"]').click();
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    page.once('dialog', dialog => dialog.accept());
    await page.evaluate(() => window.releaseCheckImport());
    await expect.poll(() => page.evaluate(async () => { const db = await GombaFlowStorage.open(); const s = await db.read(); db.close(); return s.freezWithMeTopics['001'].recorded['001-001-003']; })).toBe(true);
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await page.getByRole('button', { name: 'Scriptek' }).click();
    await page.locator('[data-open="001"][data-story-type="freezWithMe"]').click();

  }
  await expect.poll(() => page.evaluate(async () => { const db = await GombaFlowStorage.open(); const s = await db.read(); db.close(); return s.preferences.search; })).toBe('');
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.locator('#cue')).toHaveText('001-001-003');
  await page.getByRole('button', { name: 'Scriptek' }).click();
  await page.locator('[data-open="001"][data-story-type="gombaFlow"]').click();
  await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
  await page.reload();
  await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
  await page.getByRole('button', { name: 'Előző rész' }).click();
  await expect(page.getByLabel('Felvéve', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Scriptek' }).click();
  await page.locator('[data-open="001"][data-story-type="freezWithMe"]').click();
  await expect(page.locator('#cue')).toHaveText('001-001-003');
  await page.getByRole('button', { name: 'Előző rész' }).click();
  await expect(page.getByLabel('Felvéve', { exact: true })).toBeChecked();
  await page.context().setOffline(false);
}

test('record parts and resume the offline library', async ({page}) => {
  const server=await startPwaServer();
  await page.setViewportSize({width:390,height:844});
  await page.goto(server.url);
  await expect(page.getByRole('heading',{name:'Scriptek'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Másik MD megnyitása…'})).toBeVisible();
  const partStatus = page.locator('#partInfo > .part-status');
  await expect(partStatus.locator('#offlineStatus')).toHaveText('Offline kész');
  await expect(partStatus.locator('#saveStatus')).toBeHidden();
  await expect(page.locator('.bottom #saveStatus, .bottom #offlineStatus')).toHaveCount(0);
  await page.setInputFiles('#scriptFile',{name:'claude.md',mimeType:'text/markdown',buffer:Buffer.from(script)});
  await expect(page.locator('#partDetails')).toHaveText(/^#1 - /);
  await expect(partStatus.locator('#saveStatus')).toHaveText('Mentve');
  await page.getByLabel('Felvéve',{exact:true}).click();
  await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
  await page.getByRole('button',{name:/Tartalomtípusok/}).click();
  await page.getByLabel('Képernyő-akció').uncheck();
  await page.getByRole('button',{name:'Bezárás'}).click();
  await page.reload();
  await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
  const state=await page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const value=await storage.read();storage.close();return value});
  expect(state.topics['2-unlimited-claude-code-for'].recorded['1']).toBe(true);
  expect(state.topics['2-unlimited-claude-code-for'].last_part_id).toBe('2');
  expect(state.preferences.types.screen).toBe(false);
  await verifyStoryTypes(page);
  await server.close();
});

test('shows a failed first offline installation and recovers on reload', async ({page}) => {
  const server = await startPwaServer();
  try {
    server.setFailAsset('app-icon-192.png');
    await page.goto(server.url);
    const status = page.locator('#partInfo #offlineStatus');
    await expect(status).toHaveText('Offline hiba');
    server.setFailAsset(null);
    await page.reload();
    await expect(status).toHaveText('Offline kész');
  } finally {
    await server.close();
  }
});

test('install, restart offline and update without losing local data', async ({browser}) => {
  const server = await startPwaServer();
  const context = await browser.newContext();
  let page = await context.newPage();
  try {
    const manifestResponse = await page.goto(server.url);
    expect(manifestResponse.status()).toBe(200);
    expect(await page.request.get(new URL('/manifest.webmanifest', server.url).href).then(response => response.status())).toBe(200);
    expect(await page.request.get(new URL('/app-icon-192.png', server.url).href).then(response => response.status())).toBe(200);
    await expect(page.locator('#offlineStatus')).toHaveText('Offline kész');
    const firstCache = await page.evaluate(async () => (await caches.keys()).find(name => name.startsWith('gombaflow-pwa-')));
    const updateButton = page.getByRole('button', {name:'Frissítés'});
    const updateStatus = page.locator('#updateStatus');
    await updateButton.click();
    await expect(updateStatus).toHaveText('Már friss');

    await page.setInputFiles('#scriptFile', {name:'claude.md',mimeType:'text/markdown',buffer:Buffer.from(script)});
    await page.getByLabel('Felvéve',{exact:true}).click();
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await updateButton.click();
    await expect(updateStatus).toHaveText('A helyi szerver nem érhető el.');
    await expect(updateButton).toBeEnabled();
    for (const icon of ['/app-icon-192.png', '/app-icon-512.png', '/apple-touch-icon.png']) {
      const iconResponse = await page.evaluate(async iconPath => {
        const response = await fetch(iconPath);
        return { ok: response.ok, signature: Array.from(new Uint8Array(await response.arrayBuffer()).slice(0, 8)) };
      }, icon);
      expect(iconResponse).toEqual({ok:true, signature:[137,80,78,71,13,10,26,10]});
    }
    await page.evaluate(async () => {
      const url = new URL('/index.html', location.href).href;
      const activeName = (await caches.keys()).find(name => name.startsWith('gombaflow-pwa-'));
      await (await caches.open(activeName)).delete(url);
      await (await caches.open('unrelated-cache')).put(url, new Response('<h1>Wrong cache</h1>', {headers:{'Content-Type':'text/html'}}));
    });
    await page.goto(new URL('/index.html', server.url).href);
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await page.evaluate(() => caches.delete('unrelated-cache'));
    await page.getByLabel('Felvéve',{exact:true}).click();
    await expect(page.locator('#partDetails')).toHaveText(/^#3 - /);
    const offlineDownload = page.waitForEvent('download');
    await page.getByRole('button',{name:'Pipák exportja'}).click();
    expect((await offlineDownload).suggestedFilename()).toMatch(/^2-unlimited-claude-code-for-/);

    await context.setOffline(false);
    server.setFailAsset('sw.js');
    await updateButton.click();
    await expect(updateStatus).toHaveText('A helyi szerver nem érhető el.');
    await expect(updateButton).toBeEnabled();
    await server.update({editSource: async sourceDir => {
      await fs.promises.appendFile(path.join(sourceDir, 'pwa.js'), '\n// build B\n');
    }});
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect(page.getByRole('button',{name:'Frissítés'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Frissítés'})).toHaveClass(/updateAvailable/);
    await expect(page.getByRole('button',{name:'Frissítés'})).toHaveCSS('background-color','rgb(25, 135, 84)');
    const buildBNavigation = page.waitForNavigation({waitUntil:'load'});
    await page.getByRole('button',{name:'Frissítés'}).click();
    await buildBNavigation;
    await expect(updateStatus).toHaveText('Frissült');
    await expect(page.locator('#partDetails')).toHaveText(/^#3 - /);
    await updateButton.click();
    await expect(updateStatus).toHaveText('Már friss');
    const secondCache = await page.evaluate(async () => (await caches.keys()).find(name => name.startsWith('gombaflow-pwa-')));
    await server.update({editSource: async sourceDir => {
      await fs.promises.appendFile(path.join(sourceDir, 'pwa.js'), '\n// incomplete build C\n');
    }, failAsset: 'app-icon-192.png'});
    await page.getByRole('button',{name:'Frissítés'}).click();
    await expect.poll(() => server.failedAssetRequests).toBeGreaterThan(0);
    await expect(page.locator('#updateStatus')).toHaveText('Frissítési hiba');
    await expect(page.getByRole('button',{name:'Frissítés'})).toBeEnabled();
    expect(await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting))).toBe(false);
    expect(await page.evaluate(async () => (await caches.keys()).filter(name => name.startsWith('gombaflow-pwa-')))).toEqual([secondCache]);

    await context.setOffline(true);
    await page.reload();
    await expect(updateStatus).toBeEmpty();
    await expect(page.locator('#offlineStatus')).toHaveText('Offline kész');
    await expect(page.locator('#partDetails')).toHaveText(/^#3 - /);
    await expect(page.getByRole('button',{name:'Pipák exportja'})).toBeEnabled();
  } finally {
    await context.close();
    await server.close();
  }
});

test('keeps separate topics, preserves progress on update, and rejects invalid MD', async ({page}) => {
  const server=await startPwaServer();
  const secondScript=script.replace('2-unlimited-claude-code-for','3-derived-topic').replaceAll('timeline 2 script','timeline 3 script');
  const thirdScript=script.replace('2-unlimited-claude-code-for','4-another-topic').replaceAll('timeline 2 script','timeline 4 script');
  const updatedScript=script.replace('Claude Code limitbe futott? Próbáld helyi modellel','Claude Code limitbe futott? Frissített script');
  try {
    await page.goto(server.url);
    await page.setInputFiles('#scriptFile',{name:'claude.md',mimeType:'text/markdown',buffer:Buffer.from(script)});
    await page.getByLabel('Felvéve',{exact:true}).click();
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await page.evaluate(()=>window.viewerShowLibrary({topics:['2-unlimited-claude-code-for']}));
    await page.locator('#scriptFile').evaluate(input=>{input.value='';input.dispatchEvent(new Event('change',{bubbles:true}))});
    await expect(page.locator('#content')).toContainText('2-unlimited-claude-code-for');
    await page.locator('#scriptFile').evaluate(input=>{input.value=''});
    await page.setInputFiles('#scriptFile',{name:'derived.md',mimeType:'text/markdown',buffer:Buffer.from(secondScript)});
    await expect(page.locator('#partDetails')).toHaveText(/^#1 - /);
    await page.getByRole('button',{name:'Scriptek'}).click();
    await expect(page.locator('#partDetails')).toBeHidden();
    await expect(page.locator('#content')).toContainText('2-unlimited-claude-code-for');
    await expect(page.locator('#content')).toContainText('3-derived-topic');
    await page.locator('#scriptFile').evaluate(input=>{input.value=''});
    await page.setInputFiles('#scriptFile',{name:'another.md',mimeType:'text/markdown',buffer:Buffer.from(thirdScript)});
    await page.getByRole('button',{name:'Scriptek'}).click();
    await expect(page.locator('#content')).toContainText('4-another-topic');
    await page.getByRole('button',{name:'Megnyitás'}).first().click();
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await page.getByRole('button',{name:'Scriptek'}).click();

    await page.locator('#scriptFile').evaluate(input=>{input.value=''});
    await page.setInputFiles('#scriptFile',{name:'claude-updated.md',mimeType:'text/markdown',buffer:Buffer.from(updatedScript)});
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    const state=await page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const value=await storage.read();storage.close();return value});
    expect(state.topics['2-unlimited-claude-code-for'].recorded['1']).toBe(true);
    expect(state.topics['2-unlimited-claude-code-for'].last_part_id).toBe('2');
    expect(state.topics['3-derived-topic'].recorded['1']).toBe(false);
    expect(state.topics['4-another-topic'].recorded['1']).toBe(false);

    await page.getByRole('button',{name:'Scriptek'}).click();
    page.once('dialog',dialog=>dialog.dismiss());
    await page.locator('[data-delete="3-derived-topic"]').click();
    await expect(page.locator('#content')).toContainText('3-derived-topic');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('[data-delete="3-derived-topic"]').click();
    await expect(page.locator('#content')).not.toContainText('3-derived-topic');

    await page.locator('#scriptFile').evaluate(input=>{input.value=''});
    await page.setInputFiles('#scriptFile',{name:'invalid.md',mimeType:'text/markdown',buffer:Buffer.from('# not a tagged script')});
    await expect(page.locator('#viewerDiagnostic')).toBeVisible();
    const finalState=await page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const value=await storage.read();storage.close();return value});
    expect(finalState.topics['2-unlimited-claude-code-for'].recorded['1']).toBe(true);
    expect(Object.hasOwn(finalState.topics,'3-derived-topic')).toBe(false);
    expect(Object.hasOwn(finalState.topics,'4-another-topic')).toBe(true);

  } finally {
    await server.close();
  }
});

test('keeps the reader and last acknowledged state when an IndexedDB write fails', async ({page}) => {
  const server=await startPwaServer();
  try {
    await page.goto(server.url);
    await page.setInputFiles('#scriptFile',{name:'claude.md',mimeType:'text/markdown',buffer:Buffer.from(script)});
    await page.getByLabel('Felvéve',{exact:true}).click();
    await expect(page.locator('#partDetails')).toHaveText(/^#2 - /);
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      window.restoreStorePut=()=>{IDBObjectStore.prototype.put=put};
      IDBObjectStore.prototype.put=function(...args){
        if(this.name==='library')throw new DOMException('Simulated storage failure','QuotaExceededError');
        return put.apply(this,args);
      };
    });
    await page.getByLabel('Felvéve',{exact:true}).check();
    await expect(page.locator('#viewerDiagnostic')).toBeVisible();
    await expect(page.locator('#partInfo #saveStatus')).toHaveText('Mentési hiba');
    await expect(page.getByLabel('Felvéve',{exact:true})).not.toBeChecked();
    const state=await page.evaluate(async()=>{window.restoreStorePut();const storage=await window.GombaFlowStorage.open();const value=await storage.read();storage.close();return value});
    expect(state.topics['2-unlimited-claude-code-for'].recorded['1']).toBe(true);
    expect(state.topics['2-unlimited-claude-code-for'].recorded['2']).toBe(false);
  } finally {
    await server.close();
  }
});

test('deleting the active topic returns to an empty library', async ({page}) => {
  const server=await startPwaServer();
  try {
    await page.goto(server.url);
    await page.setInputFiles('#scriptFile',{name:'claude.md',mimeType:'text/markdown',buffer:Buffer.from(script)});
    await page.getByRole('button',{name:'Scriptek'}).click();
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('[data-delete="2-unlimited-claude-code-for"]').click();
    await expect(page.getByRole('heading',{name:'Scriptek'})).toBeVisible();
    await expect(page.locator('#content')).toContainText('Nincs mentett script');
    const state=await page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const value=await storage.read();storage.close();return value});
    expect(state.topics).toEqual({});
    expect(state.last_topic_id).toBe(null);
  } finally {
    await server.close();
  }
});

test('restores collapsed bars and saves reopening them', async ({page}) => {
  const server=await startPwaServer();
  try {
  await page.setViewportSize({width:390,height:844});
  await page.goto(server.url);
  await page.setInputFiles('#scriptFile',{name:'claude.md',mimeType:'text/markdown',buffer:Buffer.from(script)});
  const next = page.getByRole('button', {name:'Következő rész'});
  for (const id of [2, 3, 4]) {
    await next.click();
    await expect(page.locator('#partDetails')).toHaveText(new RegExp('^#' + id + ' - '));
  }
  await expect(page.locator('#partDetails')).toHaveText('#4 - C2 — Előtte és utána · b-roll · Helyszín A');
  await expect(page.locator('#partInfo > #partDetails + .part-status')).toBeVisible();
  await next.click();
  await expect(page.locator('#partDetails')).toHaveText(/^#5 - /);
  const part5Font=await page.locator('#partInfo').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
  await page.getByRole('button',{name:'Következő rész'}).click();
  await expect(page.locator('#partDetails')).toHaveText(/^#6 - /);
  const part6Font=await page.locator('#partInfo').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
  expect(part6Font).toBe(part5Font);
  expect(part6Font).toBe(15);
  await page.getByRole('button',{name:'Felső sáv váltása'}).click();
  await expect.poll(async()=>page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const state=await storage.read();storage.close();return state.preferences.topCollapsed})).toBe(true);
  const toggleBottom = page.getByRole('button', {name:'Alsó dashboard'});
  await expect(page.getByRole('button', {name:'Alsó sáv váltása'})).toHaveCount(0);
  await expect(toggleBottom).toHaveAttribute('aria-expanded', 'true');
  const expandedPartRow = await page.locator('#partInfo').boundingBox();
  await toggleBottom.click();
  await expect(toggleBottom).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.bottom')).toBeHidden();
  expect(await page.locator('#partInfo').boundingBox()).toEqual(expandedPartRow);
  await expect.poll(async()=>page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const state=await storage.read();storage.close();return state.preferences.topCollapsed})).toBe(true);
  await expect.poll(async()=>page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const state=await storage.read();storage.close();return state.preferences.bottomCollapsed})).toBe(true);
  await page.reload();
  await expect(page.locator('.top')).toBeHidden();
  await expect(page.locator('.bottom')).toBeHidden();
  await expect(toggleBottom).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', {name:'Előző rész'})).toBeVisible();
  await expect(page.getByRole('button', {name:'Következő rész'})).toBeVisible();
  await expect(page.locator('#partDetails')).toHaveText(/^#6 - /);
  await expect(page.locator('#partInfo')).toBeVisible();
  await page.setViewportSize({width:320,height:844});
  const collapsedPartInfo = await page.locator('#partInfo').boundingBox();
  const previous = await page.getByRole('button', {name:'Előző rész'}).boundingBox();
  const following = await next.boundingBox();
  expect(previous.x + previous.width).toBeLessThan(collapsedPartInfo.x);
  expect(collapsedPartInfo.x + collapsedPartInfo.width).toBeLessThan(following.x);
  expect(collapsedPartInfo.y).toBeLessThan(previous.y + previous.height);
  expect(collapsedPartInfo.y + collapsedPartInfo.height).toBeGreaterThan(previous.y);
  await page.setViewportSize({width:390,height:844});
  const partInfoBeforeScroll = await page.locator('#partInfo').boundingBox();
  await expect(page.locator('#cue')).toBeVisible();
  const cueAndReader=await page.evaluate(()=>{
    const cue=document.querySelector('.cuebar').getBoundingClientRect();
    const reader=document.querySelector('#content').getBoundingClientRect();
    return {cueBottom:cue.bottom,readerTop:reader.top,cueTop:cue.top};
  });
  expect(cueAndReader.cueBottom).toBeLessThanOrEqual(cueAndReader.readerTop);
  await page.locator('#content').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  expect(await page.locator('#content').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  expect((await page.locator('.cuebar').boundingBox()).y).toBe(cueAndReader.cueTop);
  expect(await page.locator('#partInfo').boundingBox()).toEqual(partInfoBeforeScroll);
  await page.getByRole('button',{name:'Felső sáv váltása'}).click();
  await expect.poll(async()=>page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const state=await storage.read();storage.close();return state.preferences.topCollapsed})).toBe(false);
  const dashboardSizes=await page.evaluate(()=>[
    getComputedStyle(document.querySelector('.top')).fontSize,
    getComputedStyle(document.querySelector('.bottom')).fontSize,
    getComputedStyle(document.querySelector('.top button')).fontFamily,
    getComputedStyle(document.querySelector('.bottom input')).fontFamily,
  ]);
  expect(dashboardSizes[0]).toBe(dashboardSizes[1]);
  expect(dashboardSizes[2]).toBe(dashboardSizes[3]);
  expect(parseFloat(dashboardSizes[0])).toBeLessThan(16);
  const check=await page.locator('#record').boundingBox();
  const topToggle=await page.getByRole('button',{name:'Felső sáv váltása'}).boundingBox();
  expect(check.width).toBeLessThan(44);
  expect(check.x+check.width).toBeGreaterThan(360);
  expect(check.y+check.height).toBeLessThan(topToggle.y);
  await page.getByRole('button', { name: /Tartalomtípusok/ }).click();
  const typesStyle = await page.evaluate(() => ({
    fontSize: parseFloat(getComputedStyle(document.querySelector('.sheet')).fontSize),
    closeFontSize: parseFloat(getComputedStyle(document.getElementById('closeSheet')).fontSize),
    closeRightHit: (() => {
      const close = document.getElementById('closeSheet');
      const rect = close.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.right - 12, rect.bottom - 12);
      return hit === close || close.contains(hit);
    })(),
  }));
  expect(typesStyle.fontSize).toBeLessThan(16);
  expect(typesStyle.closeFontSize).toBeLessThan(16);
  expect(typesStyle.closeRightHit).toBe(true);
  await page.getByRole('button', { name: 'Bezárás' }).click();
  await toggleBottom.press('Enter');
  await expect(toggleBottom).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(async()=>page.evaluate(async()=>{const storage=await window.GombaFlowStorage.open();const state=await storage.read();storage.close();return state.preferences.bottomCollapsed})).toBe(false);
  await page.reload();
  await expect(page.locator('.top')).toBeVisible();
  await expect(page.locator('.bottom')).toBeVisible();
  await expect(page.locator('#record')).toBeVisible();
  const partInfo = await page.locator('#partInfo').boundingBox();
  const dashboard = await page.locator('.bottom').boundingBox();
  expect(dashboard.y + dashboard.height).toBe(partInfo.y);
  } finally {
    await server.close();
  }
});

test('exchange recording checkmarks through JSON files', async ({ page }) => {
  const server = await startPwaServer();
  try {
    await page.goto(server.url);
    await page.locator('#scriptFile').setInputFiles({ name: 'claude.md', mimeType: 'text/markdown', buffer: Buffer.from(script) });
    await expect(page.locator('#partDetails')).toHaveText(/^#1 - /);
    await page.locator('#scriptFile').evaluate(input => { input.value = ''; });
    const derived = script.replace('2-unlimited-claude-code-for', '3-derived-topic').replaceAll('timeline 2 script', 'timeline 3 script');
    await page.locator('#scriptFile').setInputFiles({ name: 'derived.md', mimeType: 'text/markdown', buffer: Buffer.from(derived) });
    await page.getByRole('button', { name: 'Scriptek' }).click();
    await page.locator('[data-open="2-unlimited-claude-code-for"]').click();
    const beforeImport = await page.evaluate(async () => {
      const storage = await window.GombaFlowStorage.open(); const state = await storage.read(); storage.close();
      return { preferences: state.preferences, topicIds: Object.keys(state.topics).sort() };
    });
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Pipák exportja' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^2-unlimited-claude-code-for-.*\.json$/);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const exported = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    expect(exported).toMatchObject({ schema_version: 1, topic_id: '2-unlimited-claude-code-for' });
    expect(exported.exported_at).toMatch(/^\d{4}-\d\d-\d\dT.*\.\d{3}Z$/);
    expect(Object.keys(exported.recorded)).toHaveLength(16);
    expect(Object.values(exported.recorded)).toEqual(Array(16).fill(false));

    await page.getByLabel('Felvéve', { exact: true }).check();
    const incoming = { ...exported, recorded: { ...exported.recorded, '1': false, '2': true } };
    let accepted = false;
    page.on('dialog', async dialog => {
      expect(dialog.message()).toContain(exported.exported_at);
      if (accepted) await dialog.accept(); else await dialog.dismiss();
    });
    const file = { name: 'checks.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incoming)) };
    await page.locator('#checkmarkFile').setInputFiles(file);
    await expect(page.getByLabel('Felvéve', { exact: true })).toBeChecked();
    accepted = true;
    await page.locator('#checkmarkFile').setInputFiles(file);
    const recordedChecks = () => page.evaluate(async () => {
      const storage = await window.GombaFlowStorage.open();
      const state = await storage.read(); storage.close();
      return { status: state.preferences.status, checks: state.topics['2-unlimited-claude-code-for'].recorded };
    });
    await expect.poll(async () => (await recordedChecks()).checks).toMatchObject({ '1': true, '2': true });
    expect(await page.evaluate(async () => {
      const storage = await window.GombaFlowStorage.open(); const state = await storage.read(); storage.close();
      return { preferences: state.preferences, topicIds: Object.keys(state.topics).sort() };
    })).toEqual(beforeImport);
    await page.locator('#status').selectOption('all');
    await expect.poll(async () => (await recordedChecks()).status).toBe('all');
    await page.reload();
    await expect(page.locator('#status')).toHaveValue('all');
    await expect.poll(async () => (await recordedChecks()).checks).toMatchObject({ '1': true, '2': true });
    page.removeAllListeners('dialog');
    await verifyStoryTypes(page, true);
    await page.getByRole('button', { name: 'Pipák importja' }).click();
    await page.locator('#checkmarkFile').setInputFiles({
      name: 'invalid.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...incoming, recorded: { '999': true } })),
    });
    await expect(page.locator('#viewerDiagnostic')).toBeVisible();
  } finally {
    await server.close();
  }
});

test('shows speech and motion transitions in recording order', async ({ page }) => {
  const server = await startPwaServer();
  await page.goto(server.url);
  const withTransitions = writerScript.replace(
    '<narration>Eredeti mondat 2</narration>\n<screen-action>Eredeti mozdulat</screen-action>',
    '<narration><transition side="END" kind="speech">⟦TRANSITION END⟧</transition>Eredeti mondat 2</narration>\n<screen-action>Eredeti mozdulat</screen-action>\n<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001">Vedd fel teljesen &amp; pontosan.</transition>',
  ).replace(
    '<narration>Eredeti mondat 1</narration>',
    '<narration>Eredeti mondat 1<transition side="START" kind="speech">⟦TRANSITION START⟧</transition></narration>',
  ).replace('<narration></narration>\n<screen-action>Eredeti mozdulat</screen-action>', '<transition side="END" kind="motion" pair-id="PT02" type-id="FWM001">Teljes END instrukció.</transition>\n<narration></narration>\n<screen-action>Eredeti mozdulat</screen-action>');
  const content = page.locator('#content');
  const order = async () => content.locator(':scope > *').evaluateAll(nodes => nodes.map(node => node.querySelector('h3')?.textContent));
  const upload = (name, markdown) => page.setInputFiles('#scriptFile', { name, mimeType: 'text/markdown', buffer: Buffer.from(markdown) });
  await upload('transition-free.md', writerScript);
  await expect(page.locator('#partDetails')).toHaveText(/^#001-001-001 - /);
  await expect(content.locator('.transition')).toHaveCount(0);
  expect(await order()).toEqual(['Narráció']);

  await upload('transitions.md', withTransitions);
  await expect(page.locator('#partDetails')).toHaveText(/^#001-001-001 - /);
  await expect(content.locator('.transition')).toHaveCount(1);
  await expect(content.locator('.transition')).toContainText('⟦TRANSITION START⟧');
  expect(await order()).toEqual(['Narráció', 'Átmenet START · Beszéd']);
  await page.getByRole('button', { name: 'Következő rész' }).click();
  await expect(page.locator('#partDetails')).toHaveText(/^#001-001-002 - /);
  await expect(content.locator('.transition')).toHaveCount(2);
  await expect(content.locator('.transition').nth(0)).toContainText('Átmenet END · Beszéd');
  await expect(content.locator('.transition').nth(0)).toContainText('⟦TRANSITION END⟧');
  await expect(content.locator('.transition').nth(1)).toContainText('Átmenet START · Mozgás');
  await expect(content).toContainText('PT02');
  await expect(content).toContainText('FWM001');
  await expect(content).toContainText('Vedd fel teljesen & pontosan.');
  expect(await order()).toEqual(['Átmenet END · Beszéd', 'Narráció', 'Képernyő-akció', 'Átmenet START · Mozgás']);
  await expect(content.locator('section').nth(1).locator('p')).toHaveText('Eredeti mondat 2');
  await page.getByRole('button', { name: /Tartalomtípusok/ }).click();
  await page.locator('.types input[data-type="narration"]').uncheck();
  await page.getByRole('button', { name: 'Bezárás' }).click();
  await expect(content.locator('.transition')).toHaveCount(2);
  expect(await order()).toEqual(['Átmenet END · Beszéd', 'Képernyő-akció', 'Átmenet START · Mozgás']);
  await page.getByRole('button', { name: 'Következő rész' }).click();
  await expect(page.locator('#partDetails')).toHaveText(/^#001-001-003 - /);
  await expect(content.locator('.transition')).toHaveCount(1);
  expect(await order()).toEqual(['Átmenet END · Mozgás', 'Képernyő-akció']);
  await expect(content.locator('.transition')).toContainText('PT02');
  await expect(content.locator('.transition')).toContainText('FWM001');
  await expect(content.locator('.transition')).toContainText('Teljes END instrukció.');
  await page.getByRole('button', { name: /Tartalomtípusok/ }).click();
  await page.locator('.types input[data-type="narration"]').check();
  await page.getByRole('button', { name: 'Bezárás' }).click();
  await expect(content.getByRole('heading', { name: 'Narráció' })).toBeVisible();
  expect(await order()).toEqual(['Átmenet END · Mozgás', 'Narráció', 'Képernyő-akció']);
  await expect(content.locator('section').nth(1).locator('p')).toBeEmpty();
  await expect(content.locator('section').nth(2).locator('p')).toHaveText('Eredeti mozdulat');
});
