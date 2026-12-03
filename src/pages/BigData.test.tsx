import '../test/asyncQueries';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from '../App';
import { exams } from '../domain/exams';
import { scoreRound } from '../domain/scoring';
import { evaluatePassExample } from '../domain/passRule';
import { isTopicsData } from '../data/loadTopics';
import { recordKey } from '../storage/records';
import type { RoundData } from '../data/types';
vi.mock('../data/loadDownloads', () => ({ loadDownloads: async () => ({ formatVersion: 1, rounds: {} }) }));
// 새로 만든 개발용 표본이다. 실제 문제 글을 쓰지 않는다.
const big = exams.find(exam => exam.id === 'bigdata')!;
const summary = (round: number) => ({ round, year: 2026, title: '새로 만든 빅분기 표본', questionCount: 80, timeLimitMinutes: 120, file: `bigdata/${round}.json` });
const data: RoundData = { formatVersion: 1, round: 900, title: '새로 만든 빅분기 표본', timeLimitMinutes: 120,
  subjects: big.subjects.map(s => ({ id: s.id, name: s.name })),
  questions: Array.from({ length: 80 }, (_, i) => ({ number: i + 1, subject: (Math.floor(i / 20) + 1) as 1 | 2 | 3 | 4,
    question: `개발용 빅분기 문제 ${i + 1}`, stimulus: [], choices: ['개발용 하나', '개발용 둘', '개발용 셋', '개발용 넷'], answer: 1, explanation: '개발용 해설' })) };
const topics = { formatVersion: 1, topics: [{ id: 'B101', name: '개발용 빅분기 주제', subject: 1 }], questions: { 900: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [i + 1, 'B101'])) } };
const fetchMock = vi.fn();
const response = (value: unknown) => ({ ok: true, json: async () => structuredClone(value) });
beforeEach(() => {
  localStorage.clear(); window.location.hash = '#/bigdata';
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => response(url.endsWith('bigdata/topics.json') ? topics : url.endsWith('bigdata/rounds.json') ? [summary(900)] : url.endsWith('rounds.json') ? [] : data));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test.each([
  ['/bigdata', '빅분기 기출 문제를 회차별로 풀어 보세요'],
  ['/bigdata/rounds', '회차 고르기'],
  ['/bigdata/rounds/900', '빅분기 900회 기출 문제'],
  ['/bigdata/rounds/900/practice', '900회 · 연습'],
  ['/bigdata/rounds/900/exam', '900회 · 시험'],
])('빅분기 route %s stays inside the exam', async (path, heading) => {
  window.location.hash = `#${path}`; render(<App />);
  await screen.findByRole('heading', { name: heading });
  if (path.endsWith('/practice') || path.endsWith('/exam')) {
    const bar = screen.getByRole('progressbar');
    expect(bar.classList.contains('bigdata-progress')).toBe(true);
    expect(bar.getAttribute('max')).toBe('80');
  }
  expect(document.title).toBe('빅분기 기출 문제');
  expect(screen.getByRole('navigation', { name: '시험 전환' }).querySelector('[aria-current="page"]')?.textContent).toBe('빅분기');
  expect(within(screen.getByRole('main')).queryAllByRole('link').every(a => !/^#\/(adsp|sqld)/.test(a.getAttribute('href') ?? ''))).toBe(true);
  expect(document.querySelector('.exam-bigdata')).toBeTruthy();
});
test('빅분기 home has no mock exam and computes 120 minutes, 80 questions and four subjects', async () => {
  render(<App />);
  await screen.findByRole('heading', { name: '빅분기 기출 문제를 회차별로 풀어 보세요' });
  expect(await screen.findByText(/빅데이터분석기사\(빅분기\) 900회 기출 문제를/)).toBeTruthy();
  expect(screen.queryByRole('link', { name: '실전 모의고사' })).toBeNull();
  expect(screen.queryByText('모의고사 보기 ›')).toBeNull();
  expect(screen.getByText(/80문항을 120분 안에 풉니다/)).toBeTruthy();
  expect(screen.getByText('문항당 1.25점입니다. 80문항 중 48문항 이상 맞혀야 합니다.')).toBeTruthy();
  expect(screen.getAllByRole('row')).toHaveLength(5);
  expect(screen.getByText('숫자는 1과목 · 2과목 · 3과목 · 4과목의 정답 수입니다. 안 푼 문제는 틀린 것으로 채점합니다.')).toBeTruthy();
});
test.each(['/bigdata/mock', '/bigdata/mock/exam', '/bigdata/notes/1', '/bigdata/missing'])('unsupported 빅분기 route %s returns home', async path => {
  window.location.hash = `#${path}`; render(<App />);
  await waitFor(() => expect(window.location.hash).toBe('#/bigdata'));
});
test('unknown 빅분기 round redirects to its round list', async () => {
  window.location.hash = '#/bigdata/rounds/123'; render(<App />);
  await waitFor(() => expect(window.location.hash).toBe('#/bigdata/rounds'));
});
test('빅분기 grading needs 40% in each of four subjects and 60 points', () => {
  const answers = (counts: number[]) => Object.fromEntries(counts.flatMap((count, s) => Array.from({ length: count }, (_, i) => [s * 20 + i + 1, 1])));
  expect(scoreRound(data, answers([10, 12, 13, 13]))).toMatchObject({ score: 60, passed: true });
  expect(scoreRound(data, answers([7, 18, 18, 18])).failureReasons).toEqual(['1과목 과락']);
  expect(scoreRound(data, answers([8, 8, 8, 8])).passed).toBe(false);
  expect(big.examples.map(example => evaluatePassExample(example.correctCounts, big))).toEqual([{ score: 60, passed: true }, { score: 76, passed: false }, { score: 40, passed: false }]);
});
test('빅분기 exam stores four subject keys under its own record prefix', async () => {
  window.location.hash = '#/bigdata/rounds/900/exam'; render(<App />);
  await screen.findByRole('heading', { name: '900회 · 시험' });
  fireEvent.click(screen.getByRole('button', { name: '1. 개발용 하나' }));
  fireEvent.click(screen.getByRole('button', { name: '제출하고 채점' }));
  fireEvent.click(screen.getByRole('button', { name: '제출' }));
  await screen.findByRole('heading', { name: '900회 · 결과' });
  const record = JSON.parse(localStorage.getItem(recordKey(900, 'result', big))!);
  expect(recordKey(900, 'result', big)).toBe('cbt:v1:bigdata:900:result');
  expect(record.subjectCorrect).toEqual({ 1: 1, 2: 0, 3: 0, 4: 0 });
  expect(localStorage.getItem('adsp-cbt:v1:900:result')).toBeNull();
  expect(localStorage.getItem('cbt:v1:sqld:900:result')).toBeNull();
});
test('빅분기 subject set and topics use B IDs and four subjects', async () => {
  expect(isTopicsData(topics, big)).toBe(true);
  expect(isTopicsData({ ...topics, topics: [{ id: 'S101', name: '다른 시험', subject: 1 }], questions: { 900: { 1: 'S101' } } }, big)).toBe(false);
  window.location.hash = '#/bigdata/sets/subject/4'; render(<App />);
  expect(await screen.findByRole('heading', { name: /모아 풀기 · 4과목 빅데이터 결과 해석/ })).toBeTruthy();
});
test('hub shows three cards and a single round as "900회"', async () => {
  fetchMock.mockImplementation(async (url: string) => response(url.endsWith('bigdata/rounds.json') ? [summary(900)] : url.endsWith('sqld/rounds.json') ? [{ ...summary(910), questionCount: 50, timeLimitMinutes: 90, file: 'sqld/910.json' }] : [{ ...summary(920), questionCount: 50, timeLimitMinutes: 90, file: '920.json' }]));
  window.location.hash = '#/'; render(<App />);
  const cards = screen.getAllByRole('article');
  expect(cards).toHaveLength(3);
  const card = within(cards[2]);
  await card.findByText('900회');
  expect(card.getByText('80문항')).toBeTruthy(); expect(card.getByText('4과목')).toBeTruthy();
  expect(card.getByRole('link', { name: '빅분기 풀기 ›' }).getAttribute('href')).toBe('#/bigdata');
  expect(card.getByRole('link', { name: '최신 900회 풀기' }).getAttribute('href')).toBe('#/bigdata/rounds/900');
  expect(cards[2].classList.contains('exam-bigdata')).toBe(true);
  expect(within(card.getByRole('list')).getAllByRole('listitem').map(li => li.textContent)).toEqual(['120분 · 총점 60점 이상, 과목별 40% 이상이면 합격', '회차별 PDF 문제지 제공']);
});
test('hub resumes 빅분기 practice in the shared resume section', async () => {
  localStorage.setItem(recordKey(900, 'practice', big), JSON.stringify({ answers: { 1: 2 }, current: 2 }));
  window.location.hash = '#/'; render(<App />);
  const link = await screen.findByRole('link', { name: '이어서 풀기' });
  expect(link.getAttribute('href')).toBe('#/bigdata/rounds/900/practice');
  expect(link.closest('.exam-bigdata')).toBeTruthy();
  expect(screen.getAllByRole('heading', { name: '이어 풀기' })).toHaveLength(1);
});
test('빅분기 home shows its own exam time before the round list arrives', async () => {
  fetchMock.mockImplementation(() => new Promise(() => {}));
  render(<App />);
  expect(await screen.findByText(/80문항을 120분 안에 풉니다/)).toBeTruthy();
});
test('hub keeps ADsP and SQLD cards when only the 빅분기 round list fails', async () => {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith('bigdata/rounds.json')) throw new Error('sample failure');
    return response(url.endsWith('sqld/rounds.json') ? [{ ...summary(910), questionCount: 50, timeLimitMinutes: 90, file: 'sqld/910.json' }] : [{ ...summary(920), questionCount: 50, timeLimitMinutes: 90, file: '920.json' }]);
  });
  window.location.hash = '#/'; render(<App />);
  const cards = screen.getAllByRole('article');
  await within(cards[0]).findByText('920회'); await within(cards[1]).findByText('910회');
  await within(cards[2]).findByText('문제를 불러오지 못했습니다.');
  expect(within(cards[2]).queryByRole('link', { name: /^최신/ })).toBeNull();
});
