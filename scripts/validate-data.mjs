import { readFile, realpath, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateTopics } from './validate-topics.mjs';
import { validateNotes } from './validate-notes.mjs';
import { validateDownloads } from './validate-downloads.mjs';
import { examSpecs, subExams } from './exam-specs.mjs';

export async function isDirectExecution(moduleUrl, argument = process.argv[1]) {
  if (!argument) return false;
  try { return await realpath(argument) === await realpath(fileURLToPath(moduleUrl)); }
  catch { return false; }
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
function validExamDate(value, year) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, month, day] = value.split('-').map(Number);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return y === year && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}
export function defaultDirectory() {
  return fileURLToPath(new URL('../public/data/', import.meta.url));
}

// Resolve real paths as well as lexical paths so references stay in the data folder.
async function localFile(directory, name) {
  if (typeof name !== 'string' || !name || path.isAbsolute(name) || name.includes('\\')) throw new Error('상대 파일 경로 오류');
  const root = await realpath(directory);
  const target = await realpath(path.resolve(root, name));
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('데이터 폴더 밖의 파일');
  return target;
}

export async function validateData(directory = defaultDirectory(), exam = 'adsp') {
  const spec = examSpecs[exam];
  const sub = exam !== 'adsp';
  const prefix = spec.dir ? `${spec.dir}/` : '';
  const ids = spec.ids;
  const expectedCounts = spec.counts;
  const names = spec.names;
  const errors = [];
  let roundCount = 0;
  let questionCount = 0;
  let topicCount = 0;
  const expectedTopics = {};
  const add = (round, number, reason) => errors.push(`회차 ${round ?? '?'}${number === undefined ? '' : ` 문항 ${number}`} : ${reason}`);
  const keys = (value, allowed, round, number) => {
    if (!object(value)) { add(round, number, '객체 형식 필요'); return false; }
    for (const key of Object.keys(value)) if (!allowed.includes(key)) add(round, number, `정의하지 않은 항목 ${key}`);
    return true;
  };
  const string = (value, round, number, label, required = false) => {
    if (typeof value !== 'string' || (required && !nonempty(value))) add(round, number, `${label} 문자열 오류`);
    if (spec.math && typeof value === 'string' && (value.match(/\$/g) ?? []).length % 2) add(round, number, `${label} $ 개수가 홀수`);
  };
  let rounds;
  try { rounds = JSON.parse(await readFile(path.join(directory, `${prefix}rounds.json`), 'utf8')); }
  catch { add(undefined, undefined, 'rounds.json 읽기 / JSON 오류'); return { errors, roundCount, questionCount }; }
  if (!Array.isArray(rounds)) { add(undefined, undefined, 'rounds.json 배열 필요'); return { errors, roundCount, questionCount }; }
  const seen = new Set();
  // 고정 모의고사 세트: 회차 목록과 같은 모양, round는 9001부터, 파일은 <시험>/mock/<n>.json, 주제 없음.
  let mockSets = [];
  if (spec.mockSets) {
    try { mockSets = JSON.parse(await readFile(path.join(directory, `${prefix}mocks.json`), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') add(undefined, undefined, 'mocks.json 읽기 / JSON 오류'); }
    if (!Array.isArray(mockSets)) { add(undefined, undefined, 'mocks.json 배열 필요'); mockSets = []; }
  }
  let mockQuestionCount = 0;
  for (const [entry, mock] of [...rounds.map(e => [e, false]), ...mockSets.map(e => [e, true])]) {
    const r = entry?.round;
    if (!keys(entry, ['round', 'year', 'examDate', 'title', 'questionCount', 'timeLimitMinutes', 'file'], r)) continue;
    if ('examDate' in entry && !validExamDate(entry.examDate, entry.year)) add(r, undefined, 'examDate 날짜 / 연도 오류');
    if (!Number.isInteger(entry.year) || entry.year < 2000 || entry.year > 2100) add(r, undefined, 'year는 2000 ~ 2100 정수 필요');
    if (!Number.isInteger(r) || r < 1 || seen.has(r) || (mock ? r <= 9000 : r > 9000)) add(r, undefined, '회차 번호 오류 / 중복');
    seen.add(r);
    if (!mock) expectedTopics[r] = [];
    string(entry.title, r, undefined, 'title', true);
    if (!Number.isInteger(entry.questionCount) || entry.questionCount < 0) add(r, undefined, 'questionCount 오류');
    if (entry.timeLimitMinutes !== spec.time) add(r, undefined, `timeLimitMinutes는 ${spec.time} 필요`);
    if (sub && (typeof entry.file !== 'string' || !new RegExp(`^${spec.dir}/${mock ? 'mock/' : ''}[1-9]\\d*\\.json$`).test(entry.file))) add(r, undefined, `${spec.label} 파일 경로 오류`);
    let data;
    try { data = JSON.parse(await readFile(await localFile(directory, entry.file), 'utf8')); }
    catch { add(r, undefined, '회차 파일 읽기 / JSON 오류'); continue; }
    if (!mock) roundCount++;
    if (!keys(data, ['formatVersion', 'round', 'title', 'timeLimitMinutes', 'subjects', 'questions'], r)) continue;
    if (data.round !== r || data.title !== entry.title) add(r, undefined, 'round / title 불일치');
    if (data.formatVersion !== 1) add(r, undefined, 'formatVersion은 1 필요');
    if (data.timeLimitMinutes !== spec.time) add(r, undefined, `timeLimitMinutes는 ${spec.time} 필요`);
    if (!Array.isArray(data.subjects) || data.subjects.length !== ids.length || data.subjects.some((s, i) => s?.id !== ids[i] || (names && s.name !== names[i]))) add(r, undefined, names ? `subjects id는 ${ids.join(', ')}와 ${spec.label} 과목 이름 필요` : 'subjects id는 1, 2, 3 필요');
    if (Array.isArray(data.subjects)) for (const s of data.subjects) if (keys(s, ['id', 'name'], r)) string(s.name, r, undefined, 'subject name', true);
    if (!Array.isArray(data.questions)) { add(r, undefined, 'questions 배열 필요'); continue; }
    if (mock) mockQuestionCount += data.questions.length; else { questionCount += data.questions.length; expectedTopics[r] = data.questions.map(q => q?.number); }
    if (data.questions.length !== entry.questionCount) add(r, undefined, 'questionCount 불일치');
    const counts = ids.map(() => 0);
    for (const [index, q] of data.questions.entries()) {
      const n = q?.number ?? index + 1;
      if (!keys(q, ['number', 'subject', 'question', 'stimulus', 'choices', 'answer', 'explanation', 'explanationStimulus'], r, n)) continue;
      if (q.number !== index + 1) add(r, n, '문항 번호 연속 순서 오류');
      if (!ids.includes(q.subject)) add(r, n, `subject는 ${ids.length === 2 ? '1, 2' : `1 ~ ${ids.length}`} 필요`);
      else counts[q.subject - 1]++;
      string(q.question, r, n, 'question', true);
      if (!Array.isArray(q.choices) || q.choices.length !== 4) add(r, n, 'choices 4개 필요');
      if (Array.isArray(q.choices)) q.choices.forEach(c => string(c, r, n, 'choice', true));
      if (!Number.isInteger(q.answer) || q.answer < 1 || q.answer > 4) add(r, n, 'answer는 1 ~ 4 정수 필요');
      if (typeof q.explanation !== 'string') add(r, n, 'explanation 문자열 오류');
      const special = /^\s*(?:\[([^\[\]]+)\]|\[\[그림 (\d+)\]\])\s*$/;
      const parts = typeof q.explanation === 'string' ? q.explanation.split(/\r?\n/) : [];
      let block = [];
      const references = [];
      const checkBlock = () => { if (spec.math && (block.join('\n').match(/\$/g) ?? []).length % 2) add(r, n, 'explanation $ 개수가 홀수'); block = []; };
      for (const line of parts) {
        const match = special.exec(line);
        if (match && (match[2] || match[1].trim())) { checkBlock(); if (match[2]) references.push(Number(match[2])); }
        else block.push(line);
      }
      checkBlock();
      if ('explanationStimulus' in q && (!Array.isArray(q.explanationStimulus) || !q.explanationStimulus.length)) add(r, n, 'explanationStimulus 비어 있지 않은 배열 필요');
      const explanationItems = Array.isArray(q.explanationStimulus) ? q.explanationStimulus : [];
      for (const ref of references) if (ref < 1 || ref > explanationItems.length) add(r, n, 'explanationStimulus 그림 번호 범위 오류');
      for (let i = 1; i <= explanationItems.length; i++) if (references.filter(ref => ref === i).length !== 1) add(r, n, 'explanationStimulus 그림 번호는 정확히 한 번 필요');
      if (!Array.isArray(q.stimulus)) { add(r, n, 'stimulus 배열 필요'); continue; }
      for (const s of [...q.stimulus, ...explanationItems]) {
        const allowed = { text: ['type', 'text'], code: ['type', 'text'], table: ['type', 'rows'], image: ['type', 'src', 'alt'] }[s?.type];
        if (!allowed) { add(r, n, 'stimulus type 오류'); continue; }
        if (!keys(s, allowed, r, n)) continue;
        if (s.type === 'text' || s.type === 'code') string(s.text, r, n, 'stimulus text');
        if (s.type === 'table') {
          if (!Array.isArray(s.rows) || !s.rows.length || s.rows.some(row => !Array.isArray(row) || !row.length || row.length !== s.rows[0]?.length)) add(r, n, 'table 행 / 열 수 오류');
          if (Array.isArray(s.rows)) for (const row of s.rows) if (Array.isArray(row)) row.forEach(cell => string(cell, r, n, 'table cell'));
        }
        if (s.type === 'image') {
          string(s.alt, r, n, 'image alt', true);
          try { await readFile(await localFile(directory, s.src)); } catch { add(r, n, 'image src 파일 없음 / 오류'); }
        }
      }
    }
    if (counts.some((count, i) => count !== expectedCounts[i])) add(r, undefined, `과목별 문항 수 ${expectedCounts.join(' / ')} 필요`);
  }
  try {
    const topics = JSON.parse(await readFile(path.join(directory, `${prefix}topics.json`), 'utf8'));
    errors.push(...validateTopics(topics, expectedTopics, exam));
    if (Array.isArray(topics?.topics)) topicCount = topics.topics.length;
  } catch { add(undefined, undefined, 'topics.json 읽기 / JSON 오류'); }
  if (sub) {
    let pdfCount = 0;
    try {
      await access(path.join(directory, `${spec.dir}/downloads.json`));
      const downloads = await validateDownloads(path.join(directory, spec.dir), [...rounds, ...mockSets], path.join(directory, `../pdf/${spec.dir}`), exam);
      errors.push(...downloads.errors); pdfCount = downloads.pdfCount;
    } catch (error) { if (error.code !== 'ENOENT') errors.push(`${spec.label} PDF 목록 접근 오류`); }
    if (spec.mockSets) {
      // 2027 출제기준 과목 바꿈: 있는 회차·문항이고 과목은 그 시험의 과목이다.
      try {
        const overrides = JSON.parse(await readFile(path.join(directory, `${spec.dir}/mock-subjects.json`), 'utf8'));
        if (!object(overrides) || overrides.formatVersion !== 1 || !object(overrides.questions)) errors.push('mock-subjects.json 형식 오류');
        else for (const [round, list] of Object.entries(overrides.questions)) {
          if (!object(list) || !expectedTopics[round]) { errors.push(`mock-subjects.json 회차 ${round} 오류`); continue; }
          for (const [number, subject] of Object.entries(list)) if (!expectedTopics[round].includes(Number(number)) || !ids.includes(subject)) errors.push(`mock-subjects.json 회차 ${round} 문항 ${number} 오류`);
        }
      } catch (error) { if (error.code !== 'ENOENT') errors.push('mock-subjects.json 읽기 / JSON 오류'); }
    }
    return { errors, roundCount, questionCount, topicCount, pdfCount, mockSetCount: mockSets.length, mockQuestionCount };
  }
  const downloads = await validateDownloads(directory, rounds);
  errors.push(...downloads.errors);
  const notes = await validateNotes(directory);
  errors.push(...notes.errors);
  const result = { errors, roundCount, questionCount, topicCount, pdfCount: downloads.pdfCount, notesCount: notes.notesCount };
  for (const id of subExams) {
    let subResult = { roundCount: 0, questionCount: 0, errors: [] };
    try { await access(path.join(directory, `${examSpecs[id].dir}/rounds.json`)); subResult = await validateData(directory, id); }
    catch (error) { if (error.code !== 'ENOENT') errors.push(`${examSpecs[id].label} 회차 목록 접근 오류`); }
    errors.push(...subResult.errors.map(error => `${examSpecs[id].label} ${error}`));
    Object.assign(result, { [`${id}MockSetCount`]: subResult.mockSetCount ?? 0, [`${id}MockQuestionCount`]: subResult.mockQuestionCount ?? 0, [`${id}RoundCount`]: subResult.roundCount, [`${id}QuestionCount`]: subResult.questionCount, [`${id}TopicCount`]: subResult.topicCount ?? 0, [`${id}PdfCount`]: subResult.pdfCount ?? 0 });
  }
  return result;
}

if (await isDirectExecution(import.meta.url)) {
  const result = await validateData(process.argv[2]);
  if (result.errors.length) result.errors.forEach(error => console.error(error));
  else console.log(`회차 ${result.roundCount}개, 문항 ${result.questionCount}개, 주제 ${result.topicCount}개, PDF ${result.pdfCount}개, 핵심 요약 ${result.notesCount}개, SQLD 회차 ${result.sqldRoundCount}개, 문항 ${result.sqldQuestionCount}개, SQLD 주제 ${result.sqldTopicCount}개, SQLD PDF ${result.sqldPdfCount}개, 빅분기 회차 ${result.bigdataRoundCount}개, 문항 ${result.bigdataQuestionCount}개, 빅분기 주제 ${result.bigdataTopicCount}개, 빅분기 PDF ${result.bigdataPdfCount}개, 빅분기 모의고사 ${result.bigdataMockSetCount}개 ${result.bigdataMockQuestionCount}문항 검사 통과`);
  process.exitCode = result.errors.length ? 1 : 0;
}
