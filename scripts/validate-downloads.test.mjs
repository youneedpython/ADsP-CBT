// @vitest-environment node
import { test, expect } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateDownloads } from './validate-downloads.mjs';
async function check(mutate = () => {}, content = '%PDF-sample', extra = false, rounds = [{ round: 900 }]) {
  const dir = await mkdtemp(path.join(tmpdir(), 'adsp-pdf-'));
  try {
    await mkdir(path.join(dir, 'data')); await mkdir(path.join(dir, 'pdf'));
    const data = { formatVersion: 1, rounds: { 900: { type1: { file: 'pdf/900-type1.pdf', bytes: 11, pages: 23 } } } };
    mutate(data);
    await writeFile(path.join(dir, 'data/downloads.json'), JSON.stringify(data));
    await writeFile(path.join(dir, 'pdf/900-type1.pdf'), content);
    if (extra) await writeFile(path.join(dir, 'pdf/extra.pdf'), '%PDF-');
    return await validateDownloads(path.join(dir, 'data'), rounds);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
test('valid sample PDF', async () => expect(await check()).toEqual({ errors: [], pdfCount: 1 }));

test.each([undefined, 0, 1.5, -1, '23'])('rejects invalid pages in round and subject PDFs: %s', async pages => {
  expect((await check(d => d.rounds[900].type1.pages = pages)).errors.length).toBeGreaterThan(0);
  expect((await check(d => d.subjects = [{ ...subject, summary: { ...subject.summary, pages } }])).errors.length).toBeGreaterThan(0);
});
test.each([{ subject: 2 }, { subject: '3' }, { chapter: 1 }, { chapter: undefined }, { subjectName: '' }, { subjectName: ' ' }, { id: '3', chapter: 2 }, { label: 'old' }])('rejects inconsistent subject metadata %j', async changes => {
  expect((await check(d => d.subjects = [{ ...subject, ...changes }])).errors.length).toBeGreaterThan(0);
});
test('accepts a whole subject without chapter', async () => {
  const { chapter: _chapter, ...whole } = subject;
  expect((await check(d => d.subjects = [{ ...whole, id: '3' }])).errors).toEqual([]);
});
test('rejects a subject-prefixed key inside rounds', async () => {
  const result = await check(d => {
    d.rounds['subject-1'] = { summary: d.rounds[900].type1 };
  });
  expect(result.errors).toContain('PDF 없는 회차 subject-1');
  expect(result.errors).toContain('PDF 유형 오류 subject-1');
});
const subject = { id: '3-2', subject: 3, subjectName: 'Sample', chapter: 2, name: '개발용 표본', questionCount: 94, summary: { file: 'pdf/900-type1.pdf', bytes: 11, pages: 23 } };
test('counts subject PDFs and accepts either kind', async () => {
  expect(await check(d => d.subjects = [subject])).toEqual({ errors: [], pdfCount: 2 });
  expect(await check(d => d.subjects = [{ ...subject, summary: undefined, solutions: subject.summary }])).toEqual({ errors: [], pdfCount: 2 });
});
test.each([
  {}, [null], [{ ...subject, id: '3-0' }], [subject, subject], [{ ...subject, label: ' ' }],
  [{ ...subject, name: '' }], [{ ...subject, questionCount: 0 }], [{ ...subject, questionCount: 1.5 }],
  [{ id: '1', subject: 1, subjectName: 'Sample', name: '표본', questionCount: 1 }], [{ ...subject, other: true }],
  [{ ...subject, summary: { file: 'pdf/../outside.pdf', bytes: 11, pages: 23 } }],
  [{ ...subject, summary: { file: 'pdf/900-type1.pdf', bytes: 12, pages: 23 } }],
])('rejects malformed subjects %j', async subjects => expect((await check(d => d.subjects = subjects)).errors.length).toBeGreaterThan(0));
test('skips malformed round entries before a valid round', async () => {
  const rounds = [null, false, 900, '900', [], {}, { round: '900' }, { round: 900 }];
  expect(await check(undefined, undefined, false, rounds)).toEqual({ errors: [], pdfCount: 1 });
});
test('reports a validation error when malformed entries contain no valid round', async () => {
  const rounds = [null, false, 900, '900', [], {}, { round: '900' }, { round: 0 }, { round: 900.5 }];
  expect(await check(undefined, undefined, false, rounds)).toEqual({ errors: ['PDF 없는 회차 900'], pdfCount: 1 });
});
test.each([
  ['unknown round', d => d.rounds[901] = d.rounds[900]],
  ['unknown type', d => d.rounds[900].other = {}],
  ['traversal', d => d.rounds[900].type1.file = 'pdf/../900-type1.pdf'],
  ['absolute', d => d.rounds[900].type1.file = '/pdf/900-type1.pdf'],
  ['Windows absolute', d => d.rounds[900].type1.file = 'C:\\900.pdf'],
  ['size mismatch', d => d.rounds[900].type1.bytes = 100],
  ['extension', d => d.rounds[900].type1.file = 'pdf/900.txt'],
  ['version', d => d.formatVersion = 2],
])('rejects %s', async (_name, mutate) => expect((await check(mutate)).errors.length).toBeGreaterThan(0));
test('rejects non PDF bytes', async () => expect((await check(undefined, 'not pdf')).errors.length).toBeGreaterThan(0));
test('rejects unlisted PDF', async () => expect((await check(undefined, undefined, true)).errors.length).toBeGreaterThan(0));
test('missing list fails', async () => expect((await validateDownloads('absent', [])).errors.length).toBeGreaterThan(0));

test.each(['valid', 'round', 'bytes', 'missing'])('SQLD PDF validation: %s', async kind => {
  const dir = await mkdtemp(path.join(tmpdir(), 'sqld-pdf-'));
  try {
    await mkdir(path.join(dir, 'data/sqld'), { recursive: true });
    await mkdir(path.join(dir, 'pdf/sqld'), { recursive: true });
    const data = { formatVersion: 1, rounds: { 900: { type1: { file: 'pdf/sqld/900-type1.pdf', bytes: kind === 'bytes' ? 99 : 11, pages: 1 } } } };
    await writeFile(path.join(dir, 'data/sqld/downloads.json'), JSON.stringify(data));
    if (kind !== 'missing') await writeFile(path.join(dir, 'pdf/sqld/900-type1.pdf'), '%PDF-sample');
    const result = await validateDownloads(path.join(dir, 'data/sqld'), [{ round: kind === 'round' ? 901 : 900 }], path.join(dir, 'pdf/sqld'), 'sqld');
    if (kind === 'valid') expect(result).toEqual({ errors: [], pdfCount: 1 });
    else expect(result.errors.length).toBeGreaterThan(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test.each(['valid', 'bytes', 'sqld path', 'unlisted'])('빅분기 PDF validation: %s', async kind => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bigdata-pdf-'));
  try {
    await mkdir(path.join(dir, 'data/bigdata'), { recursive: true });
    await mkdir(path.join(dir, 'pdf/bigdata'), { recursive: true });
    const file = kind === 'sqld path' ? 'pdf/sqld/900-type1.pdf' : 'pdf/bigdata/900-type1.pdf';
    const data = { formatVersion: 1, rounds: { 900: { type1: { file, bytes: kind === 'bytes' ? 99 : 11, pages: 1 } } } };
    await writeFile(path.join(dir, 'data/bigdata/downloads.json'), JSON.stringify(data));
    await writeFile(path.join(dir, 'pdf/bigdata/900-type1.pdf'), '%PDF-sample');
    if (kind === 'unlisted') await writeFile(path.join(dir, 'pdf/bigdata/extra.pdf'), '%PDF-sample');
    const result = await validateDownloads(path.join(dir, 'data/bigdata'), [{ round: 900 }], path.join(dir, 'pdf/bigdata'), 'bigdata');
    if (kind === 'valid') expect(result).toEqual({ errors: [], pdfCount: 1 });
    else expect(result.errors.length).toBeGreaterThan(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
