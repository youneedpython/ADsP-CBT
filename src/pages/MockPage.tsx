import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { LoadingState, type PageProps } from '../components/LoadingState';
import { useExam } from '../components/ExamContext';
import { Modal } from '../components/Modal';
import { loadRound } from '../data/loadRound';
import type { RoundData, RoundSummary } from '../data/types';
import { loadMockSets, loadSubjectOverrides } from '../data/loadMockSets';
import { createMock, mockPool, MOCK_SET_BASE, restoreMock, roundBase, roundLabel, type SubjectOverrides } from '../domain/mockExam';
import { formatRemainingTime, getTiming } from '../domain/session';
import { RecordStoreContext, useRecordStore } from '../storage/RecordStoreContext';
import type { RecordKind, RecordTypes } from '../storage/records';
import { ExamRound } from './ExamPage';
import { ResultRound } from './ResultPage';
import { ReviewRound } from './ReviewPage';
import { cardRecord } from '../domain/roundOverview';
import { PracticeRound } from './PracticePage';
import { RoundInfo } from './RoundInfoPage';

export function MockPage({ state, retry }: PageProps) {
  const exam = useExam();
  const [loaded, setLoaded] = useState<{ rounds: RoundData[]; overrides?: SubjectOverrides; sets: RoundSummary[] }>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoaded(undefined); setError(false);
    if (state.status === 'success') Promise.all([Promise.all(state.rounds.map(s => loadRound(s, controller.signal, exam))), loadSubjectOverrides(controller.signal, exam).catch(() => undefined), loadMockSets(controller.signal, exam).catch(() => [])])
      .then(([rounds, overrides, sets]) => { if (!controller.signal.aborted) setLoaded({ rounds, overrides, sets }); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [state, exam, attempt]);
  if (state.status !== 'success') return <LoadingState state={state} retry={retry} />;
  if (!loaded) return <LoadingState state={{ status: error ? 'error' : 'loading' }} retry={() => setAttempt(n => n + 1)} />;
  if (!loaded.rounds.length || !loaded.rounds.some(r => r.questions.length)) return <p className="state-panel">아직 등록된 문항이 없습니다.</p>;
  return <MockSession {...loaded} />;
}
const SET_MODES = ['', '/practice', '/exam', '/result', '/review'];
function MockSetPage({ summary, mode }: { summary: RoundSummary; mode: string }) {
  const exam = useExam();
  const [data, setData] = useState<RoundData>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined); setError(false);
    loadRound(summary, controller.signal, exam).then(value => { if (!controller.signal.aborted) setData(value); }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [summary, exam, attempt]);
  if (!data) return <LoadingState state={{ status: error ? 'error' : 'loading' }} retry={() => setAttempt(n => n + 1)} />;
  return mode === '' ? <RoundInfo key={data.round} data={data} /> : mode === '/practice' ? <PracticeRound key={data.round} data={data} /> : mode === '/exam' ? <ExamRound key={data.round} data={data} /> : mode === '/result' ? <ResultRound key={data.round} data={data} /> : <ReviewRound key={data.round} data={data} />;
}
function MockSession({ rounds, overrides, sets }: { rounds: RoundData[]; overrides?: SubjectOverrides; sets: RoundSummary[] }) {
  const exam = useExam();
  const store = useRecordStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const progress = store.readMock('exam', rounds);
  const result = store.readMock('result', rounds);
  const mode = pathname.slice(`${exam.path}/mock`.length);
  const record = mode === '/exam' ? progress : result;
  const data = useMemo(() => record ? restoreMock(rounds, record.sources, exam, overrides) : null,
    [rounds, exam, overrides, JSON.stringify(record?.sources)]);
  const adapted = useMemo(() => ({ ...store,
    read<K extends RecordKind>(round: number, kind: K, count: number): RecordTypes[K] | null {
      if (round !== 0 || kind === 'practice') return store.read(round, kind, count);
      return store.readMock(kind, rounds) as RecordTypes[K] | null;
    },
    write<K extends RecordKind>(round: number, kind: K, value: RecordTypes[K]) {
      if (round !== 0 || kind === 'practice') return store.write(round, kind, value);
      const sources = data!.questions.map(q => q.source);
      if (kind === 'exam') store.writeMock('exam', { ...value as RecordTypes['exam'], sources });
      else store.writeMock('result', { ...value as RecordTypes['result'], sources });
    },
    remove(round: number, kind: RecordKind) {
      if (round === 0 && kind !== 'practice') store.removeMock(kind); else store.remove(round, kind);
    },
  }), [store, rounds, data]);
  const start = () => {
    const next = createMock(rounds, exam, Math.random, overrides);
    store.writeMock('exam', { answers: {}, current: 1, startedAt: new Date().toISOString(), elapsedSeconds: 0, sources: next.questions.map(q => q.source) });
    setConfirm(false); navigate(`${exam.path}/mock/exam`);
  };
  const requestStart = () => {
    if (store.readMock('exam', rounds)) setConfirm(true);
    else start();
  };
  const confirmation = confirm && <Modal label="새 모의고사 만들기 확인" close={() => setConfirm(false)}><p>진행 중인 모의고사를 지우고 새로 만들까요?</p><div className="round-actions"><button className="secondary" onClick={() => setConfirm(false)}>취소</button><button onClick={start}>새 모의고사 만들기</button></div></Modal>;
  const setMatch = /^\/sets\/([1-9]\d*)(\/[a-z]+)?$/.exec(mode);
  if (setMatch) {
    const summary = sets.find(s => s.round === MOCK_SET_BASE + Number(setMatch[1]));
    const setMode = setMatch[2] ?? '';
    if (!summary || !SET_MODES.includes(setMode)) return <Navigate to={`${exam.path}/mock`} replace />;
    return <MockSetPage summary={summary} mode={setMode} />;
  }
  if (mode) {
    if (!data || !['/exam', '/result', '/review'].includes(mode)) return <Navigate to={`${exam.path}/mock`} replace />;
    return <RecordStoreContext.Provider value={adapted}>{mode === '/exam' ? <ExamRound data={data} /> : mode === '/result' ? <ResultRound data={data} startMock={requestStart} /> : <ReviewRound data={data} />}{confirmation}</RecordStoreContext.Provider>;
  }
  const pool = mockPool(rounds, exam, overrides);
  const perSubject = exam.subjects.map((s, i) => Math.min(s.questionCount, pool[i].length));
  const count = perSubject.reduce((sum, n) => sum + n, 0);
  const numbers = rounds.map(r => r.round);
  return <section className="overview-panel mock-overview">
    <h1 className="page-title">{exam.name} 실전 모의고사</h1>
    <p className="page-lead">{overrides ? '2027년 출제기준의 과목 구성에 맞춰 ' : ''}여러 회차에서 과목 비율대로 문항을 무작위로 뽑아 {exam.timeLimitMinutes}분 동안 풉니다. 제출 전에는 정답이 보이지 않습니다.</p>
    <dl className="home-facts mock-facts"><div><dt>문항</dt><dd>{count}문항</dd></div><div><dt>시간</dt><dd>{exam.timeLimitMinutes}분</dd></div>
      <div><dt>과목별 문항 수</dt><dd>{exam.subjects.map((s, i) => `${s.id}과목 ${perSubject[i]}`).join(' · ')}</dd></div>
      <div><dt>출제 범위</dt><dd>{Math.min(...numbers) === Math.max(...numbers) ? `${numbers[0]}회` : `${Math.min(...numbers)} ~ ${Math.max(...numbers)}회`} {rounds.reduce((n, r) => n + r.questions.length, 0)}문항</dd></div>
    </dl>
    <p>총점 60점 이상, 과목별 40% 이상이면 합격입니다.</p>
    {!store.canPersist() && <p className="notice">이 브라우저에서는 풀이 기록을 저장할 수 없습니다.</p>}
    {progress && <p>푼 문제 {Object.keys(progress.answers).length} / {progress.sources.length} · 남은 시간 {formatRemainingTime(getTiming(progress.elapsedSeconds, exam.timeLimitMinutes).remainingSeconds)}</p>}
    <div className="round-actions">{progress ? <><Link className="button" to={`${exam.path}/mock/exam`}>이어서 풀기</Link><button className="secondary" onClick={() => setConfirm(true)}>새 모의고사 만들기</button></> : <button onClick={start}>새 모의고사 시작</button>}</div>
    {result && <p>최근 결과 {result.score}점 · {result.passed ? '합격' : '불합격'} · {new Date(result.submittedAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })} <Link to={`${exam.path}/mock/result`}>결과 보기</Link></p>}
    {confirmation}
    {sets.length > 0 && <MockSetList sets={sets} />}
  </section>;
}
function MockSetList({ sets }: { sets: RoundSummary[] }) {
  const exam = useExam();
  const store = useRecordStore();
  return <section className="mock-sets" aria-labelledby="mock-sets-title">
    <h2 id="mock-sets-title">출제기준 모의고사</h2>
    <p>2027년 출제기준에 맞춰 새로 만든 모의고사입니다. 연습과 시험으로 풀고 PDF로도 볼 수 있습니다.</p>
    <ul className="round-list">{sets.map(set => {
      const record = cardRecord(set, { exam: store.read(set.round, 'exam', set.questionCount), practice: store.read(set.round, 'practice', set.questionCount), result: store.read(set.round, 'result', set.questionCount) });
      return <li key={set.round}><Link className={`round-card ${record.kind === 'exam' ? 'in-progress' : ''}`} to={roundBase(exam, set.round)} aria-label={`${roundLabel(set.round)}, ${set.questionCount}문항 ${set.timeLimitMinutes}분, ${record.text}`}>
        <div><div className="round-heading"><strong className="round-number">{roundLabel(set.round)}</strong></div><p className="round-meta">{set.questionCount}문항 · {set.timeLimitMinutes}분</p></div><div className="card-status"><span className={`record-${record.kind}`}>{record.text}</span><span className="card-open" aria-hidden="true">열기 ›</span></div>
      </Link></li>;
    })}</ul>
  </section>;
}
