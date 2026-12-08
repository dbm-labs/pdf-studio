import { readFile } from 'node:fs/promises';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import forge from 'node-forge';
import { degrees, PDFDocument, rgb } from 'pdf-lib';

async function pdf(name: string, widths: number[], height = 90, rotation = 0) {
  const document = await PDFDocument.create();
  for (const width of widths) {
    const page = document.addPage([width, height]);
    page.drawRectangle({ x: 8, y: 8, width: 20, height: 20, color: rgb(0.35, 0.2, 0.8) });
    page.setRotation(degrees(rotation));
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await document.save()) };
}

async function english(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'เปลี่ยนภาษา' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
}

async function selectTool(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

async function download(page: Page, name: string) {
  await expect(page.getByRole('link', { name: 'Download', exact: true })).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download', exact: true }).click();
  const result = await pending;
  expect(result.suggestedFilename()).toBe(name);
  return readFile((await result.path())!);
}

test('Thai defaults, responsive navigation and theme/language persist', async ({ page }, testInfo) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'th');
  await expect(page.getByRole('heading', { name: 'รวมไฟล์ PDF', level: 1 })).toBeVisible();
  await expect(page.getByText('ไฟล์ของคุณจะถูกประมวลผลภายในอุปกรณ์เท่านั้น ไม่มีการส่งข้อมูลไปยังเซิร์ฟเวอร์')).toBeVisible();
  await expect(page.getByRole('link', { name: 'ซอร์สโค้ดบน GitHub' })).toHaveAttribute('href', 'https://github.com/dbm-labs/pdf-studio');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'เปิดเมนูเครื่องมือ' }).click();
  await selectTool(page, 'แยกไฟล์ PDF');
  await expect(page.getByRole('navigation')).toBeHidden();
  await page.getByRole('button', { name: 'เปลี่ยนภาษา' }).click();
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('drops, drags, merges and downloads actual PDF pages', async ({ page }) => {
  await english(page);
  const first = await pdf('first.pdf', [120]);
  const second = await pdf('second.pdf', [190, 220]);
  const transfer = await page.evaluateHandle((inputs) => {
    const data = new DataTransfer();
    for (const { name, bytes } of inputs) {
      data.items.add(new File([Uint8Array.from(bytes)], name, { type: 'application/pdf' }));
    }
    return data;
  }, [first, second].map(({ name, buffer }) => ({ name, bytes: [...buffer] })));
  await page.getByRole('region', { name: 'Workspace' }).dispatchEvent('drop', { dataTransfer: transfer });
  const from = await page.getByRole('button', { name: 'Drag second.pdf to reorder' }).boundingBox();
  const to = await page.getByRole('button', { name: 'Drag first.pdf to reorder' }).boundingBox();
  expect(from && to).toBeTruthy();
  await page.mouse.move(from!.x + 12, from!.y + 12);
  await page.mouse.down();
  await page.mouse.move(to!.x + 12, to!.y + 8, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('.file-row').first()).toContainText('second.pdf');
  // dnd-kit briefly suppresses the trailing click after a pointer drag.
  await expect(async () => {
    await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Download', exact: true })).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 5000 });
  const merged = await PDFDocument.load(await download(page, 'merged.pdf'));
  expect(merged.getPages().map((item) => item.getWidth())).toEqual([190, 220, 120]);
});

test('validates split ranges and exports one PDF per range inside the ZIP', async ({ page }) => {
  await english(page);
  await selectTool(page, 'Split PDF');
  await page.locator('input[type=file]').setInputFiles(await pdf('source.pdf', [100, 200, 300]));
  await page.getByLabel('Page ranges').fill('1-9');
  await page.getByRole('main').getByRole('button', { name: 'Split PDF', exact: true }).first().click();
  await expect(page.getByRole('alert')).toContainText('Check the page ranges');
  await page.getByLabel('Page ranges').fill('2-3, 1');
  await page.getByRole('main').getByRole('button', { name: 'Split PDF', exact: true }).first().click();
  const archive = await JSZip.loadAsync(await download(page, 'source-split.zip'));
  const subset = await PDFDocument.load(await archive.file('source-1-pages-2-3.pdf')!.async('uint8array'));
  expect(subset.getPages().map((item) => item.getWidth())).toEqual([200, 300]);
  expect(archive.file('source-2-pages-1.pdf')).toBeTruthy();
});

test('renders previews and performs reorder, rotate and delete', async ({ page }) => {
  await english(page);
  const fixture = await pdf('source.pdf', [100, 200, 300], 90, 90);
  await selectTool(page, 'Preview PDF');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Enlarge Page 1' }).click();
  await expect(page.getByRole('dialog').locator('canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  for (const tool of ['Reorder pages', 'Rotate pages', 'Delete pages']) {
    await selectTool(page, tool);
    await page.locator('input[type=file]').setInputFiles(fixture);
    if (tool === 'Reorder pages') {
      await page.getByRole('button', { name: 'Move Page 2 up' }).click();
      await page.getByRole('button', { name: 'Save page order' }).click();
    } else if (tool === 'Rotate pages') {
      await page.getByRole('button', { name: 'Rotate Page 1 right' }).click();
      await page.getByRole('button', { name: 'Save rotated pages' }).click();
    } else {
      await page.getByRole('button', { name: 'Delete Page 2' }).click();
      await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
    }
    const output = await PDFDocument.load(await download(page, 'source-edited.pdf'));
    if (tool === 'Reorder pages') expect(output.getPages().map((item) => item.getWidth())).toEqual([200, 100, 300]);
    if (tool === 'Rotate pages') expect(output.getPage(0).getRotation().angle).toBe(180);
    if (tool === 'Delete pages') expect(output.getPages().map((item) => item.getWidth())).toEqual([100, 300]);
  }
});

test('exports density and expected pixel dimensions in PNG and JPEG, then imports them', async ({ page }) => {
  await english(page);
  await selectTool(page, 'PDF to images');
  await page.locator('input[type=file]').setInputFiles(await pdf('source.pdf', [72], 72));
  const format = page.getByLabel('Image format');
  const dpi = page.getByLabel('Resolution');
  await expect(dpi.locator('option')).toHaveText(['72 DPI', '150 DPI', '300 DPI', '600 DPI']);
  await dpi.selectOption('300');
  await page.getByRole('button', { name: 'Convert to images' }).click();
  const png = await download(page, 'source-page-1.png');
  expect(png.readUInt32BE(16)).toBe(300);
  expect(png.readUInt32BE(20)).toBe(300);
  expect(png.toString('ascii', 37, 41)).toBe('pHYs');
  expect(png.readUInt32BE(41)).toBe(11811);
  await format.selectOption('jpeg');
  await dpi.selectOption('600');
  await page.getByRole('button', { name: 'Convert to images' }).click();
  const jpeg = await download(page, 'source-page-1.jpg');
  expect(jpeg.toString('ascii', 6, 10)).toBe('JFIF');
  expect(jpeg.readUInt16BE(14)).toBe(600);
  const dimensions = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)], { type: 'image/jpeg' }));
    try { return [bitmap.width, bitmap.height]; } finally { bitmap.close(); }
  }, [...jpeg]);
  expect(dimensions).toEqual([600, 600]);
  await selectTool(page, 'Images to PDF');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'page.png', mimeType: 'image/png', buffer: png },
    { name: 'page.jpg', mimeType: 'image/jpeg', buffer: jpeg },
  ]);
  await page.getByRole('button', { name: 'Create PDF' }).click();
  const output = await PDFDocument.load(await download(page, 'images.pdf'));
  expect(output.getPages().map((item) => item.getWidth())).toEqual([225, 450]);
});

test('converts only selected PDF pages, keeping their original page numbers', async ({ page }) => {
  await english(page);
  await selectTool(page, 'PDF to images');
  await page.locator('input[type=file]').setInputFiles(await pdf('selected.pdf', [80, 100, 130, 170]));
  const ranges = page.getByLabel('Page ranges');
  const convert = page.getByRole('button', { name: 'Convert to images' });
  await page.getByLabel('Resolution').selectOption('72');
  await ranges.fill('2-5');
  await convert.click();
  await expect(page.getByRole('alert')).toContainText('Check the page ranges');

  await ranges.fill('4, 2-3, 3');
  await convert.click();
  const zip = await JSZip.loadAsync(await download(page, 'selected-png.zip'));
  expect(Object.keys(zip.files)).toEqual(['selected-page-4.png', 'selected-page-2.png', 'selected-page-3.png']);
  const fourth = await zip.file('selected-page-4.png')!.async('nodebuffer');
  expect(fourth.readUInt32BE(16)).toBe(170);

  await ranges.fill('3');
  await convert.click();
  const third = await download(page, 'selected-page-3.png');
  expect(third.readUInt32BE(16)).toBe(130);
});

test('selects thumbnails for image export and splitting without entering page numbers', async ({ page }, testInfo) => {
  await english(page);
  const source = await pdf('thumbnails.pdf', [80, 100, 130, 170, 200]);
  for (const tool of ['PDF to images', 'Split PDF']) {
    await selectTool(page, tool);
    await page.locator('input[type=file]').setInputFiles(source);
    const ranges = page.getByLabel('Page ranges');
    const first = page.getByRole('button', { name: 'Select Page 1', exact: true });
    const third = page.getByRole('button', { name: 'Select Page 3', exact: true });

    await ranges.fill('1-3, 5');
    await expect(third).toHaveAttribute('aria-pressed', 'true');
    await third.click();
    await expect(ranges).toHaveValue('1-2, 5');
    await page.getByRole('button', { name: 'Clear selection' }).click();
    await expect(ranges).toHaveValue('');

    await third.click();
    await first.press('Space');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await expect(ranges).toHaveValue('3, 1');
    await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Enlarge Page 3' }).click();
    await expect(page.getByRole('dialog').locator('canvas')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(third).toHaveAttribute('aria-pressed', 'true');

    if (tool === 'PDF to images') {
      await page.getByRole('button', { name: 'Convert to images' }).click();
      const zip = await JSZip.loadAsync(await download(page, 'thumbnails-png.zip'));
      expect(Object.keys(zip.files)).toEqual(['thumbnails-page-3.png', 'thumbnails-page-1.png']);
    } else {
      await page.getByRole('region', { name: 'Workspace' }).getByRole('button', { name: 'Split PDF', exact: true }).click();
      const zip = await JSZip.loadAsync(await download(page, 'thumbnails-split.zip'));
      const names = ['thumbnails-1-pages-3.pdf', 'thumbnails-2-pages-1.pdf'];
      expect(Object.keys(zip.files)).toEqual(names);
      for (const [position, name] of names.entries()) {
        const split = await PDFDocument.load(await zip.file(name)!.async('uint8array'));
        expect(split.getPages().map((item) => item.getWidth())).toEqual([position === 0 ? 130 : 80]);
      }
      await page.getByLabel('Output files').selectOption('single');
      await expect(ranges).toHaveValue('3, 1');
      await expect(page.getByRole('link', { name: 'Download', exact: true })).toHaveCount(0);
      await page.getByRole('region', { name: 'Workspace' }).getByRole('button', { name: 'Split PDF', exact: true }).click();
      const combined = await PDFDocument.load(await download(page, 'thumbnails-selected-pages.pdf'));
      expect(combined.getPages().map((item) => item.getWidth())).toEqual([130, 80]);
      await page.setViewportSize({ width: 390, height: 780 });
      await expect(third).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      await page.screenshot({ path: testInfo.outputPath('selected-pages-mobile.png'), fullPage: true });
    }
  }
});

test('signs with an RSA P12 offline, optionally stamps an image, and verifies the detached signature', async ({ page, context, baseURL }, testInfo) => {
  const hosted = new URL(baseURL!).protocol === 'https:';
  if (hosted) test.setTimeout(120_000);
  const password = 'test-only-p12-passphrase';
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = forge.pki.privateKeyFromPem(pair.privateKey.export({ type: 'pkcs1', format: 'pem' }).toString());
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.publicKeyFromPem(pair.publicKey.export({ type: 'spki', format: 'pem' }).toString());
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 86_400_000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  cert.setSubject([{ name: 'commonName', value: 'PDF Studio test certificate' }]);
  cert.setIssuer(cert.subject.attributes);
  cert.sign(key, forge.md.sha256.create());
  const certificate = forge.pkcs12.toPkcs12Asn1(key, [cert], password, { algorithm: 'aes256' });
  const p12 = { name: 'test-only.p12', mimeType: 'application/x-pkcs12', buffer: Buffer.from(forge.asn1.toDer(certificate).getBytes(), 'binary') };
  const source = await pdf('unsigned.pdf', [180, 200], 140, 90);
  const cropped = await PDFDocument.load(source.buffer);
  cropped.getPage(1).setCropBox(12, 8, 170, 120);
  source.buffer = Buffer.from(await cropped.save());
  const save = page.getByRole('button', { name: 'Save signed PDF' });

  await english(page);
  await expect(page.getByText('Ready for offline use')).toBeVisible({ timeout: hosted ? 90_000 : 10_000 });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await selectTool(page, 'Sign PDF');
  await page.locator('input[type=file]').first().setInputFiles(source);
  await expect(save).toBeDisabled();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 60;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#d92387';
    context.fillRect(0, 0, 160, 60);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const signature = { name: 'signature.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') };
  await page.getByLabel('Signature image (PNG or JPEG)').setInputFiles(signature);
  await page.getByLabel('Image page').fill('2');
  await page.getByLabel('Image placement').selectOption('topLeft');
  await save.click();
  const imageOnly = await download(page, 'unsigned-signed.pdf');
  expect((await PDFDocument.load(imageOnly)).getForm().getFields()).toHaveLength(0);

  const preview = page.locator('.signature-page-preview');
  const moveSignature = page.getByRole('button', { name: 'Move signature image' });
  const resizeSignature = page.getByRole('button', { name: 'Resize signature image' });
  await expect(moveSignature).toBeVisible();
  await preview.evaluate((item) => item.scrollIntoView({ block: 'center' }));
  const board = (await preview.boundingBox())!;
  const initial = (await moveSignature.boundingBox())!;
  await page.mouse.move(initial.x + initial.width / 2, initial.y + initial.height / 2);
  await page.mouse.down();
  await page.mouse.move(initial.x + initial.width / 2 + board.width * 0.22,
    initial.y + initial.height / 2 + board.height * 0.20, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('Image placement')).toHaveValue('custom');
  const moved = (await moveSignature.boundingBox())!;
  expect((moved.x - initial.x) / board.width).toBeCloseTo(0.22, 2);
  expect((moved.y - initial.y) / board.height).toBeCloseTo(0.20, 2);
  await moveSignature.press('ArrowLeft');
  expect(((await moveSignature.boundingBox())!.x - moved.x) / board.width).toBeCloseTo(-0.01, 3);
  await moveSignature.press('ArrowRight');
  const handle = (await resizeSignature.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + moved.width * 0.45,
    handle.y + handle.height / 2 + moved.height * 0.45, { steps: 8 });
  await page.mouse.up();
  const resized = (await moveSignature.boundingBox())!;
  expect(resized.width / moved.width).toBeCloseTo(1.45, 1);
  expect(resized.width / resized.height).toBeCloseTo(160 / 60, 1);
  const placement = {
    x: (resized.x - board.x) / board.width, y: (resized.y - board.y) / board.height,
    width: resized.width / board.width, height: resized.height / board.height,
  };
  await preview.screenshot({ path: testInfo.outputPath('signature-placement.png') });
  await page.setViewportSize({ width: 390, height: 780 });
  const mobilePage = (await preview.boundingBox())!;
  const mobileSignature = (await moveSignature.boundingBox())!;
  expect(mobileSignature.width / mobilePage.width).toBeCloseTo(placement.width, 2);
  expect((mobileSignature.x - mobilePage.x) / mobilePage.width).toBeCloseTo(placement.x, 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByLabel('Certificate file (.p12 or .pfx)').setInputFiles(p12);
  const passphrase = page.getByLabel('Certificate password');
  await passphrase.fill('wrong password');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('Could not use the certificate');
  await expect(passphrase).toHaveValue('');
  await passphrase.fill(password);
  await save.click();
  const signed = await download(page, 'unsigned-signed.pdf');
  expect((await PDFDocument.load(signed)).getForm().getFields()).toHaveLength(1);
  const range = /\/ByteRange\s*\[0\s+(\d+)\s+(\d+)\s+(\d+)\]/.exec(signed.toString('latin1'))!;
  const [start, end, tail] = range.slice(1).map(Number);
  expect(end + tail).toBe(signed.length);
  const content = Buffer.concat([signed.subarray(0, start), signed.subarray(end)]);
  const cms = Buffer.from(signed.toString('ascii', start + 1, end - 1), 'hex');
  const envelope = forge.asn1.fromDer(cms.toString('binary'), { parseAllBytes: false });
  const signer = envelope.value[1].value[0].value.at(-1).value[0].value;
  const attrs = signer[3].value;
  const digest = attrs.find((attr) => forge.asn1.derToOid(attr.value[0].value) === forge.pki.oids.messageDigest);
  expect(Buffer.from(digest.value[1].value[0].value, 'binary')).toEqual(createHash('sha256').update(content).digest());
  const attrSet = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, attrs);
  expect(verify('sha256', Buffer.from(forge.asn1.toDer(attrSet).getBytes(), 'binary'), pair.publicKey,
    Buffer.from(signer[5].value, 'binary'))).toBe(true);

  await page.locator('input[type=file]').first().setInputFiles({ ...source, buffer: signed });
  await page.getByLabel('Signature image (PNG or JPEG)').setInputFiles(signature);
  await save.click();
  await expect(page.getByRole('alert')).toContainText('already has a digital signature');

  await selectTool(page, 'Preview PDF');
  await page.locator('input[type=file]').setInputFiles({ ...source, buffer: signed });
  await page.getByRole('button', { name: 'Enlarge Page 2' }).click();
  const canvas = page.getByRole('dialog').locator('canvas');
  await expect(canvas).toBeVisible();
  const actual = await canvas.evaluate((item: HTMLCanvasElement) => {
    const { width, height } = item;
    const pixels = item.getContext('2d')!.getImageData(0, 0, width, height).data;
    let left = width, top = height, right = 0, bottom = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        if (pixels[offset] !== 217 || pixels[offset + 1] !== 35 || pixels[offset + 2] !== 135) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
    return { x: left / width, y: top / height, width: (right + 1 - left) / width, height: (bottom + 1 - top) / height };
  });
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(actual[side]).toBeCloseTo(placement[side], 2);
  }
  await page.getByRole('dialog').screenshot({ path: testInfo.outputPath('signed-page.png') });

  await page.keyboard.press('Escape');
  await selectTool(page, 'Sign PDF');
  await page.locator('input[type=file]').first().setInputFiles(source);
  await page.getByLabel('Certificate file (.p12 or .pfx)').setInputFiles(p12);
  await passphrase.fill(password);
  await save.click();
  const certificateOnly = await download(page, 'unsigned-signed.pdf');
  expect((await PDFDocument.load(certificateOnly)).getForm().getFields()).toHaveLength(1);
});

test('cancels raster processing and allows a conversion retry', async ({ page }) => {
  await english(page);
  await selectTool(page, 'PDF to images');
  await page.locator('input[type=file]').setInputFiles(await pdf('long.pdf', Array(24).fill(350), 350));
  await page.getByLabel('Resolution').selectOption('600');
  await page.getByRole('button', { name: 'Convert to images' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText('Processing cancelled.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(0);
  await page.getByLabel('Resolution').selectOption('72');
  await page.getByRole('button', { name: 'Convert to images' }).click();
  const zip = await JSZip.loadAsync(await download(page, 'long-png.zip'));
  expect(Object.keys(zip.files)).toHaveLength(24);
});

test('loads and processes offline under the Pages prefix with no document requests', async ({ page, context, baseURL }) => {
  const site = new URL('./', baseURL!).href;
  const hosted = new URL(site).protocol === 'https:';
  if (hosted) test.setTimeout(120_000);
  const outbound: string[] = [];
  const missing: string[] = [];
  context.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && (!url.startsWith(site) || request.method() !== 'GET' || /offline-input/.test(url))) {
      outbound.push(request.method() + ' ' + url);
    }
  });
  context.on('response', (response) => { if (response.status() >= 400) missing.push(response.url()); });
  await english(page);
  await expect(page.getByText('Ready for offline use')).toBeVisible({ timeout: hosted ? 90_000 : 10_000 });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const assets = await page.evaluate(async () => {
    const [cache] = (await caches.keys()).filter((key) => key.startsWith('pdf-studio-'));
    return (await (await caches.open(cache)).keys()).map((request) => request.url);
  });
  for (const pattern of [/pdf\.worker.*\.mjs$/, /engine\.worker.*\.js$/, /thai-wght.*\.woff2$/, /\/cmaps\/.+\.bcmap$/, /\/wasm\/.+\.wasm$/, /\/iccs\/.+\.icc$/]) {
    expect(assets.some((asset) => pattern.test(asset)), String(pattern)).toBe(true);
  }
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await selectTool(page, 'Split PDF');
  await page.locator('input[type=file]').setInputFiles(await pdf('offline-input.pdf', [72, 150]));
  await page.getByRole('button', { name: 'Select Page 1', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.locator('.page-grid canvas').first()).toBeVisible();
  await page.getByLabel('Page ranges').fill('2');
  await page.getByRole('main').getByRole('button', { name: 'Split PDF', exact: true }).first().click();
  const output = await PDFDocument.load(await download(page, 'offline-input-1-pages-2.pdf'));
  expect(output.getPage(0).getWidth()).toBe(150);
  expect(outbound).toEqual([]);
  expect(missing).toEqual([]);
});

test('releases preview canvases, workers and download URLs when files leave the workspace', async ({ page }) => {
  await page.addInitScript(() => {
    const tracked = {
      workers: [] as string[],
      revoked: [] as string[],
      canvas: undefined as HTMLCanvasElement | undefined,
    };
    Object.assign(window, { tracked });
    const urls = new WeakMap<Worker, string>();
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        urls.set(this, String(url));
      }
      terminate() {
        tracked.workers.push(urls.get(this) ?? '');
        super.terminate();
      }
    };
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => {
      tracked.revoked.push(url);
      revoke(url);
    };
  });
  await english(page);
  await selectTool(page, 'Rotate pages');
  await page.locator('input[type=file]').setInputFiles(await pdf('source.pdf', [100, 200]));
  const canvas = page.locator('.page-grid canvas').first();
  await expect(canvas).toBeVisible();
  await canvas.evaluate((item) => { (window as any).tracked.canvas = item; });
  await page.getByRole('button', { name: 'Save rotated pages' }).click();
  const link = page.getByRole('link', { name: 'Download', exact: true });
  await expect(link).toBeVisible();
  const url = await link.getAttribute('href');
  await page.getByRole('button', { name: 'Remove source.pdf' }).click();
  await expect(link).toHaveCount(0);
  await page.waitForFunction((objectUrl) => {
    const { workers, revoked, canvas } = (window as any).tracked;
    return workers.some((url: string) => url.includes('engine.worker'))
      && workers.some((url: string) => url.includes('pdf.worker'))
      && revoked.includes(objectUrl)
      && canvas.width === 0 && canvas.height === 0 && !canvas.isConnected;
  }, url);
});
