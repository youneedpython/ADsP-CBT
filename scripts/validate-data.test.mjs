// @vitest-environment node
import { test, expect } from 'vitest';
import { mkdtemp, writeFile, rm, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateData, isDirectExecution } from './validate-data.mjs';
import { pathToFileURL } from 'node:url';

const entry = { round: 900, year: 2026, title: '개발용 표본', questionCount: 50, timeLimitMinutes: 90, file: '900.json' };
test.each(['2026-2-01', '2026-02-30', '2025-08-22', null, 20260822, '2026-13-01', '2026-01-00'])('rejects invalid examDate %s', async examDate => {
  expect((await check(undefined, [{ ...entry, examDate }])).errors).toContain('회차 900 : examDate 날짜 / 연도 오류');
});
test.each([{ ...entry }, { ...entry, examDate: '2026-08-22' }, { ...entry, year: 2000, examDate: '2000-02-29' }])('accepts optional dates %j', async item => {
  expect((await check(undefined, [item])).errors).toEqual([]);
});
test.each(['valid', 'valid date', 'bad date format', 'impossible date', 'wrong date year', 'third subject', 'wrong counts', 'odd dollar', 'wrong path', 'wrong name', 'missing topic', 'ADsP ID', 'topic subject 3'])('SQLD validation: %s', async variant => {
  const dir = await mkdtemp(path.join(tmpdir(), 'sqld-validation-'));
  try {
    await mkdir(path.join(dir, 'sqld'));
    const data = sample();
    data.subjects = [{ id: 1, name: '데이터 모델링의 이해' }, { id: 2, name: 'SQL 기본 및 활용' }];
    data.questions.forEach((q, i) => { q.subject = i < 10 ? 1 : 2; });
    if (variant === 'third subject') data.subjects.push({ id: 3, name: '개발용 과목' });
    if (variant === 'wrong counts') data.questions[0].subject = 2;
    if (variant === 'odd dollar') data.questions[0].question = '새로 만든 SQL 표본 010$';
    if (variant === 'wrong name') data.subjects[0].name = '다른 과목';
    await writeFile(path.join(dir, 'sqld/900.json'), JSON.stringify(data));
    const dates = { 'valid date': '2026-08-22', 'bad date format': '2026-8-22', 'impossible date': '2026-02-30', 'wrong date year': '2025-08-22' };
    await writeFile(path.join(dir, 'sqld/rounds.json'), JSON.stringify([{ ...entry, ...(variant in dates ? { examDate: dates[variant] } : {}), file: variant === 'wrong path' ? '../900.json' : 'sqld/900.json' }]));
    const topics = JSON.parse(JSON.stringify(sampleTopics()).replaceAll('T101', 'S101'));
    if (variant === 'missing topic') delete topics.questions[900][1];
    if (variant === 'ADsP ID') topics.topics[0].id = 'T101';
    if (variant === 'topic subject 3') topics.topics[0].subject = 3;
    await writeFile(path.join(dir, 'sqld/topics.json'), JSON.stringify(topics));
    const result = await validateData(dir, 'sqld');
    expect(result.errors.length === 0).toBe(['valid', 'valid date', 'odd dollar'].includes(variant));
    if (!result.errors.length) expect([result.roundCount, result.questionCount]).toEqual([1, 50]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test.each(['valid', 'fifth subject', 'wrong counts', 'odd dollar', 'wrong path', 'wrong time', 'SQLD ID'])('빅분기 validation: %s', async variant => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bigdata-validation-'));
  try {
    await mkdir(path.join(dir, 'bigdata'));
    const names = ['빅데이터 분석 기획', '빅데이터 탐색', '빅데이터 모델링', '빅데이터 결과 해석'];
    const data = { ...sample(), timeLimitMinutes: variant === 'wrong time' ? 90 : 120, subjects: names.map((name, i) => ({ id: i + 1, name })),
      questions: Array.from({ length: 80 }, (_, i) => ({ number: i + 1, subject: Math.floor(i / 20) + 1, question: `새로 만든 빅분기 표본 ${i + 1} $x$`, stimulus: [], choices: ['표본 1', '표본 2', '표본 3', '표본 4'], answer: 1, explanation: '표본 해설' })) };
    if (variant === 'fifth subject') data.subjects.push({ id: 5, name: '개발용 과목' });
    if (variant === 'wrong counts') data.questions[0].subject = 2;
    if (variant === 'odd dollar') data.questions[0].question = '새로 만든 빅분기 표본 $x';
    await writeFile(path.join(dir, 'bigdata/900.json'), JSON.stringify(data));
    await writeFile(path.join(dir, 'bigdata/rounds.json'), JSON.stringify([{ ...entry, questionCount: 80, timeLimitMinutes: 120, file: variant === 'wrong path' ? 'sqld/900.json' : 'bigdata/900.json' }]));
    const topics = { formatVersion: 1, topics: [{ id: variant === 'SQLD ID' ? 'S101' : 'B101', name: '개발용 빅분기 주제', subject: 4 }], questions: { 900: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [i + 1, variant === 'SQLD ID' ? 'S101' : 'B101'])) } };
    await writeFile(path.join(dir, 'bigdata/topics.json'), JSON.stringify(topics));
    const result = await validateData(dir, 'bigdata');
    expect(result.errors.length === 0).toBe(variant === 'valid');
    if (!result.errors.length) expect([result.roundCount, result.questionCount, result.topicCount]).toEqual([1, 80, 1]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test.each(['valid', 'round below 9001', 'wrong path', 'bad override'])('빅분기 mock sets: %s', async variant => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bigdata-mock-'));
  try {
    await mkdir(path.join(dir, 'bigdata/mock'), { recursive: true });
    const names = ['빅데이터 분석 기획', '빅데이터 탐색', '빅데이터 모델링', '빅데이터 결과 해석'];
    const make = round => ({ ...sample(), round, timeLimitMinutes: 120, subjects: names.map((name, i) => ({ id: i + 1, name })),
      questions: Array.from({ length: 80 }, (_, i) => ({ number: i + 1, subject: Math.floor(i / 20) + 1, question: `새로 만든 표본 ${i + 1}`, stimulus: [], choices: ['표본 1', '표본 2', '표본 3', '표본 4'], answer: 1, explanation: '표본 해설' })) });
    const setRound = variant === 'round below 9001' ? 901 : 9001;
    await writeFile(path.join(dir, 'bigdata/900.json'), JSON.stringify(make(900)));
    await writeFile(path.join(dir, 'bigdata/mock/1.json'), JSON.stringify(make(setRound)));
    await writeFile(path.join(dir, 'bigdata/rounds.json'), JSON.stringify([{ ...entry, questionCount: 80, timeLimitMinutes: 120, file: 'bigdata/900.json' }]));
    await writeFile(path.join(dir, 'bigdata/mocks.json'), JSON.stringify([{ ...entry, round: setRound, questionCount: 80, timeLimitMinutes: 120, file: variant === 'wrong path' ? 'bigdata/1.json' : 'bigdata/mock/1.json' }]));
    await writeFile(path.join(dir, 'bigdata/topics.json'), JSON.stringify({ formatVersion: 1, topics: [{ id: 'B101', name: '개발용 주제', subject: 1 }], questions: { 900: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [i + 1, 'B101'])) } }));
    await writeFile(path.join(dir, 'bigdata/mock-subjects.json'), JSON.stringify({ formatVersion: 1, questions: { 900: { 1: variant === 'bad override' ? 7 : 2 } } }));
    await writeFile(path.join(dir, 'bigdata/downloads.json'), JSON.stringify({ formatVersion: 1, rounds: {} }));
    const result = await validateData(dir, 'bigdata');
    expect(result.errors.length === 0).toBe(variant === 'valid');
    if (variant === 'valid') expect([result.roundCount, result.questionCount, result.mockSetCount, result.mockQuestionCount]).toEqual([1, 80, 1, 80]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
function sample() {
  return { formatVersion: 1, round: 900, title: entry.title, timeLimitMinutes: 90,
    subjects: [1, 2, 3].map(id => ({ id, name: `표본 과목 ${id}` })),
    questions: Array.from({ length: 50 }, (_, i) => ({ number: i + 1, subject: i < 10 ? 1 : i < 20 ? 2 : 3, question: `표본 문제 ${i + 1}`, stimulus: [], choices: ['표본 1', '표본 2', '표본 3', '표본 4'], answer: 1, explanation: '표본 해설' })) };
}
function sampleTopics(list = [entry]) {
  return { formatVersion: 1, topics: list.length ? [{ id: 'T101', name: '개발용 표본 주제', subject: 1 }] : [],
    questions: Object.fromEntries(list.map(e => [e.round, Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i + 1, 'T101']))])) };
}
async function check(mutate = () => {}, list = [entry], mutateTopics = () => {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'adsp-validate-'));
  try {
    const data = sample();
    mutate(data);
    await writeFile(path.join(dir, 'rounds.json'), JSON.stringify(list));
    await writeFile(path.join(dir, 'downloads.json'), JSON.stringify({ formatVersion: 1, rounds: {} }));
    await writeFile(path.join(dir, '900.json'), JSON.stringify(data));
    const topics = sampleTopics(list);
    mutateTopics(topics);
    if (topics.formatVersion !== 'missing') await writeFile(path.join(dir, 'topics.json'), topics.formatVersion === 'malformed' ? '{' : JSON.stringify(topics));
    return await validateData(dir);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
test('valid 50 questions and empty list pass', async () => {
  expect(await check()).toEqual({ errors: [], roundCount: 1, questionCount: 50, topicCount: 1, pdfCount: 0, notesCount: 0, sqldPdfCount: 0, sqldRoundCount: 0, sqldQuestionCount: 0, sqldTopicCount: 0, bigdataMockSetCount: 0, bigdataMockQuestionCount: 0, bigdataPdfCount: 0, bigdataRoundCount: 0, bigdataQuestionCount: 0, bigdataTopicCount: 0, sqldMockSetCount: 0, sqldMockQuestionCount: 0 });
  expect(await check(undefined, [])).toEqual({ errors: [], roundCount: 0, questionCount: 0, topicCount: 0, pdfCount: 0, notesCount: 0, sqldPdfCount: 0, sqldRoundCount: 0, sqldQuestionCount: 0, sqldTopicCount: 0, bigdataMockSetCount: 0, bigdataMockQuestionCount: 0, bigdataPdfCount: 0, bigdataRoundCount: 0, bigdataQuestionCount: 0, bigdataTopicCount: 0, sqldMockSetCount: 0, sqldMockQuestionCount: 0 });
});

test.each([undefined, null, '2026', 2025.5, 1999, 2101])('rejects invalid round year %s', async year => {
  expect((await check(undefined, [{ ...entry, year }])).errors).toEqual(['회차 900 : year는 2000 ~ 2100 정수 필요']);
});

test.each([2000, 2100])('accepts year boundary %s', async year => {
  expect((await check(undefined, [{ ...entry, year }])).errors).toEqual([]);
});
test('validator direct execution compares junction real paths', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'adsp-entry-'));
  try {
    await mkdir(path.join(dir, 'actual'));
    await writeFile(path.join(dir, 'actual', 'entry.mjs'), '');
    await symlink(path.join(dir, 'actual'), path.join(dir, 'alias'), 'junction');
    const url = pathToFileURL(path.join(dir, 'actual', 'entry.mjs'));
    expect(await isDirectExecution(url, path.join(dir, 'alias', 'entry.mjs'))).toBe(true);
    expect(await isDirectExecution(url, path.join(dir, 'absent'))).toBe(false);
    expect(await isDirectExecution(url, path.join(dir, 'actual'))).toBe(false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
const cases = [
  ['round mismatch', d => d.round = 1, 'round / title 불일치'],
  ['title mismatch', d => d.title = '다른 표본', 'round / title 불일치'],
  ['question count', () => {}, 'questionCount 불일치'],
  ['format version', d => d.formatVersion = 2, 'formatVersion\uC740 1 \uD544\uC694'],
  ['subjects', d => d.subjects[0].id = 2, 'subjects id는 1, 2, 3 필요'],
  ['subject count', d => d.questions[0].subject = 2, '과목별 문항 수 10 / 10 / 30 필요'],
  ['number sequence', d => d.questions[0].number = 2, '문항 2 : 문항 번호 연속 순서 오류'],
  ['empty question', d => d.questions[0].question = '', 'question \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['choice count', d => d.questions[0].choices.pop(), 'choices 4\uAC1C \uD544\uC694'],
  ['empty choice', d => d.questions[0].choices[0] = '', 'choice \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['non-string choice', d => d.questions[0].choices[0] = 1, 'choice \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['answer range', d => d.questions[0].answer = 5, 'answer\uB294 1 ~ 4 \uC815\uC218 \uD544\uC694'],
  ['answer integer', d => d.questions[0].answer = 1.5, 'answer\uB294 1 ~ 4 \uC815\uC218 \uD544\uC694'],
  ['explanation', d => d.questions[0].explanation = null, 'explanation \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['unknown stimulus', d => d.questions[0].stimulus = [{ type: 'unknown' }], 'stimulus type \uC624\uB958'],
  ['text required', d => d.questions[0].stimulus = [{ type: 'text' }], 'stimulus text \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['code required', d => d.questions[0].stimulus = [{ type: 'code' }], 'stimulus text \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['table required', d => d.questions[0].stimulus = [{ type: 'table' }], 'table \uD589 / \uC5F4 \uC218 \uC624\uB958'],
  ['table columns', d => d.questions[0].stimulus = [{ type: 'table', rows: [['가'], ['나', '다']] }], 'table \uD589 / \uC5F4 \uC218 \uC624\uB958'],
  ['table strings', d => d.questions[0].stimulus = [{ type: 'table', rows: [[1]] }], 'table cell \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['image missing', d => d.questions[0].stimulus = [{ type: 'image', src: 'missing.png', alt: '표본' }], 'image src \uD30C\uC77C \uC5C6\uC74C / \uC624\uB958'],
  ['image alt', d => d.questions[0].stimulus = [{ type: 'image', src: '900.json', alt: '' }], 'image alt \uBB38\uC790\uC5F4 \uC624\uB958'],
  ['odd dollar', d => d.questions[0].question = '$표본', 'question $ 개수가 홀수'],
  ['odd choice dollar', d => d.questions[0].choices[0] = '$표본', 'choice $ 개수가 홀수'],
  ['odd explanation dollar', d => d.questions[0].explanation = '$표본', 'explanation $ 개수가 홀수'],
  ['odd stimulus dollar', d => d.questions[0].stimulus = [{ type: 'code', text: '$표본' }], 'stimulus text $ 개수가 홀수'],
  ['odd table dollar', d => d.questions[0].stimulus = [{ type: 'table', rows: [['$표본']] }], 'table cell $ 개수가 홀수'],
  ['undefined question field', d => d.questions[0].extra = 1, '정의하지 않은 항목 extra'],
  ['undefined root field', d => d.extra = 1, '정의하지 않은 항목 extra'],
  ['undefined subject field', d => d.subjects[0].extra = 1, '정의하지 않은 항목 extra'],
  ['undefined stimulus field', d => d.questions[0].stimulus = [{ type: 'text', text: '표본', extra: 1 }], '정의하지 않은 항목 extra'],
];
for (const [name, mutate, reason] of cases) test(`rejects ${name}`, async () => {
  const { errors } = await check(mutate, name === 'question count' ? [{ ...entry, questionCount: 49 }] : [entry]);
  if (name === 'question count') expect(errors).toEqual(['회차 900 : questionCount 불일치']);
  expect(errors.some(e => e.includes('회차 900') && e.includes(reason))).toBe(true);
  if (name !== 'number sequence' && !['round mismatch', 'title mismatch', 'question count', 'format version', 'subjects', 'subject count', 'undefined root field', 'undefined subject field'].includes(name)) expect(errors.some(e => e.includes('문항 1'))).toBe(true);
});
test('collects multiple errors', async () => {
  const { errors } = await check(d => { d.questions[0].question = ''; d.questions[1].answer = 5; });
  expect(errors).toHaveLength(2);
  expect(errors[0]).toContain('문항 1');
  expect(errors[1]).toContain('문항 2');
});
test('valid stimulus types and undefined list fields', async () => {
  expect((await check(d => { d.questions[0].stimulus = [
    { type: 'text', text: '$표본$' }, { type: 'code', text: '표본\n출력' },
    { type: 'table', rows: [['머리글'], ['표본']] },
    { type: 'image', src: '900.json', alt: '표본 파일' },
  ]; })).errors).toEqual([]);
  expect((await check(undefined, [{ ...entry, extra: 1 }])).errors[0]).toContain('정의하지 않은');
});
test('missing and malformed files fail', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'adsp-files-'));
  try {
    expect((await validateData(dir)).errors.length).toBeGreaterThan(0);
    await writeFile(path.join(dir, 'rounds.json'), '{');
    expect((await validateData(dir)).errors.length).toBeGreaterThan(0);
    await writeFile(path.join(dir, 'rounds.json'), JSON.stringify([entry]));
    expect((await validateData(dir)).errors[0]).toContain('회차 900');
    await writeFile(path.join(dir, '900.json'), '{');
    expect((await validateData(dir)).errors[0]).toContain('회차 900');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test.each([
  ['missing', t => t.formatVersion = 'missing', '읽기 / JSON'],
  ['malformed', t => t.formatVersion = 'malformed', '읽기 / JSON'],
  ['version', t => t.formatVersion = 2, 'formatVersion'],
  ['root key', t => t.extra = 1, '정의하지 않은'],
  ['topics array', t => t.topics = {}, '배열'],
  ['topic object', t => t.topics[0] = null, '객체'],
  ['topic key', t => t.topics[0].extra = 1, '정의하지 않은'],
  ['topic id', t => t.topics[0].id = 'T1', 'ID 형식'],
  ['duplicate topic', t => t.topics.push({ ...t.topics[0] }), 'ID 중복'],
  ['empty name', t => t.topics[0].name = ' ', '빈 이름'],
  ['subject', t => t.topics[0].subject = 4, '과목 값'],
  ['questions object', t => t.questions = [], '객체'],
  ['round object', t => t.questions[900] = [], '객체'],
  ['missing round', t => delete t.questions[900], '회차 누락'],
  ['missing question', t => delete t.questions[900][1], '주제 누락'],
  ['extra round', t => t.questions[901] = { 1: 'T101' }, '등록되지 않은 회차'],
  ['extra question', t => t.questions[900][51] = 'T101', '없는 문항'],
  ['bad round key', t => t.questions['0900'] = { 1: 'T101' }, '양의 정수'],
  ['bad question key', t => t.questions[900]['01'] = 'T101', '양의 정수'],
  ['unknown id', t => t.questions[900][1] = 'T999', '목록에 없는'],
  ['multiple topics', t => t.questions[900][1] = ['T101'], '목록에 없는'],
  ['unused topic', t => t.topics.push({ id: 'T201', name: '미사용 표본', subject: 2 }), '쓰이지 않는'],
])('rejects topics %s', async (_name, mutate, reason) => {
  expect((await check(undefined, [entry], mutate)).errors.some(e => e.includes(reason))).toBe(true);
});

test('topic subject may differ from question subject', async () => {
  expect((await check(undefined, [entry], t => t.topics[0].subject = 3)).errors).toEqual([]);
});

test('valid rich explanation accepts blank lines and referenced stimulus', async () => {
  expect((await check(d => { Object.assign(d.questions[0], { explanation: '앞\n\n[소제목]\n$식$\n\n[[그림 1]]\n뒤', explanationStimulus: [{ type: 'image', src: '900.json', alt: '표본 그림' }] }); })).errors).toEqual([]);
});
test.each([
  ['empty', '', []], ['unreferenced', '표본', [{ type: 'text', text: '표본' }]],
  ['missing', '[[그림 1]]', undefined], ['out of range', '[[그림 2]]', [{ type: 'text', text: '표본' }]],
  ['duplicate', '[[그림 1]]\n[[그림 1]]', [{ type: 'text', text: '표본' }]],
  ['bad item', '[[그림 1]]', [{ type: 'image', src: 'missing.png', alt: '' }]],
  ['split math', '$앞\n[제목]\n뒤$', undefined],
])('rejects rich explanation %s', async (_name, explanation, explanationStimulus) => {
  const result = await check(d => { d.questions[0].explanation = explanation; if (explanationStimulus !== undefined) d.questions[0].explanationStimulus = explanationStimulus; });
  expect(result.errors.length).toBeGreaterThan(0);
});
