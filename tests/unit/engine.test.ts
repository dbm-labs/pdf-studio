import { expect, test } from 'bun:test';
import JSZip from 'jszip';
import { degrees, PDFDocument } from 'pdf-lib';
import { processJob } from '../../src/pdf/engine';
import { parseRanges, toggleRangePage } from '../../src/pdf/model';

async function fixture(name: string, widths: number[]) {
  const pdf = await PDFDocument.create();
  for (const width of widths) pdf.addPage([width, 200]);
  pdf.getPage(0).setRotation(degrees(90));
  return new File([new Uint8Array(await pdf.save())], name, { type: 'application/pdf' });
}

const noop = () => {};

test('range syntax handles whitespace, overlap and local bounds', () => {
  expect(parseRanges(' 1 - 2 , 2, 4 ', 4)).toEqual([[0, 1], [1], [3]]);
  for (const input of ['', '0', '5', '2-1', '1,', '1.5', '1e2']) {
    expect(() => parseRanges(input, 4)).toThrow('range');
  }
});

test('thumbnail toggles preserve the remaining parts of typed ranges', () => {
  const groups = parseRanges('1-5, 3-4, 8', 9);
  expect(toggleRangePage(groups, 2)).toBe('1-2, 4-5, 4, 8');
  expect(toggleRangePage(groups, 8)).toBe('1-5, 3-4, 8, 9');
  expect(toggleRangePage([[0]], 0)).toBe('');
});

test('merges real PDFs in input order and reports progress', async () => {
  const files = await Promise.all([fixture('second.pdf', [300]), fixture('first.pdf', [100, 200])]);
  const progress: number[] = [];
  const output = await processJob({ kind: 'merge', files }, (value) => progress.push(value));
  const pdf = await PDFDocument.load(await output.blob.arrayBuffer());
  expect(pdf.getPages().map((page) => page.getWidth())).toEqual([300, 100, 200]);
  expect(progress).toEqual([0.425, 0.85]);
});

test('splits ranges and can combine noncontiguous pages in selection order', async () => {
  const file = await fixture('sample.pdf', [100, 200, 300]);
  const output = await processJob({ kind: 'split', file, ranges: '2-3, 1' }, noop);
  const archive = await JSZip.loadAsync(await output.blob.arrayBuffer());
  const subset = await PDFDocument.load(await archive.file('sample-1-pages-2-3.pdf')!.async('uint8array'));
  expect(subset.getPages().map((page) => page.getWidth())).toEqual([200, 300]);
  expect(archive.file('sample-2-pages-1.pdf')).toBeTruthy();
  const single = await processJob({ kind: 'split', file, ranges: '1' }, noop);
  expect(single.blob.type).toBe('application/pdf');
  const combined = await processJob({ kind: 'split', file, ranges: '3, 1, 3', combine: true }, noop);
  const selected = await PDFDocument.load(await combined.blob.arrayBuffer());
  expect(combined.name).toBe('sample-selected-pages.pdf');
  expect(selected.getPages().map((page) => page.getWidth())).toEqual([300, 100]);
});

test('edits order, deletes, and adds rotation to existing rotation', async () => {
  const file = await fixture('sample.pdf', [100, 200, 300]);
  const pages = [
    { index: 2, rotation: 0, deleted: false },
    { index: 1, rotation: 0, deleted: true },
    { index: 0, rotation: 90, deleted: false },
  ];
  const output = await processJob({ kind: 'edit', file, pages }, noop);
  const pdf = await PDFDocument.load(await output.blob.arrayBuffer());
  expect(pdf.getPages().map((page) => [page.getWidth(), page.getRotation().angle])).toEqual([[300, 0], [100, 180]]);
  await expect(processJob({ kind: 'edit', file, pages: [] }, noop)).rejects.toThrow('emptyPages');
});

test('rejects malformed PDFs', async () => {
  const files = [new File(['not a PDF'], 'broken.pdf')];
  await expect(processJob({ kind: 'merge', files }, noop)).rejects.toThrow('invalidPdf');
});
