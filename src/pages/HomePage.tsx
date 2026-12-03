import { useExam } from '../components/ExamContext';
import { Link } from 'react-router';
import { LoadingState, type PageProps } from '../components/LoadingState';
import { ResumePanel, useResume } from '../components/ResumePanel';
import { PASS_SCORE, SUBJECT_PASS_PERCENT, evaluatePassExample } from '../domain/passRule';
import { useDownloads } from '../components/DownloadsContext';
export function HomePage({ state, retry }: PageProps) {
  const activeExam = useExam();
  const EXAM_SUBJECTS = activeExam.subjects;
  const questionCount = EXAM_SUBJECTS.reduce((sum, subject) => sum + subject.questionCount, 0);
  const pointsPerQuestion = 100 / questionCount;
  const PASS_EXAMPLES = activeExam.examples;
  const downloads = useDownloads();
  const hasPDF = downloads.state.status === 'success' && (!!downloads.state.data.subjects?.length || Object.values(downloads.state.data.rounds).some(files => files.type1 || files.type2));
  const rounds = state.status === 'success' ? state.rounds : [];
  const numbers = rounds.map(round => round.round);
  const latest = numbers.length ? Math.max(...numbers) : null;
  const first = numbers.length ? Math.min(...numbers) : null;
  const latestSummary = rounds.find(round => round.round === latest);
  const timeLimit = latestSummary?.timeLimitMinutes ?? activeExam.timeLimitMinutes;
  const selection = useResume(rounds);
  const { resume } = selection;
  return <>
    <div className={`home-hero${resume ? ' with-resume' : ''}`}><div>
      <h1 className="page-title">{activeExam.name} 기출 문제를 회차별로 풀어 보세요</h1>
      <p className="page-lead">{latest !== null && `${activeExam.fullName}(${activeExam.name}) ${first === latest ? `${latest}회` : `${first}회부터 ${latest}회까지의`} 기출 문제를 실제 시험처럼 풀고, 정답과 해설을 바로 확인합니다. `}가입 없이 무료로 씁니다.</p>
      <div className="overview-actions"><Link className="button" to={`${activeExam.path}/rounds`}>회차 고르기</Link>{activeExam.hasMock && <Link className="button secondary" to={`${activeExam.path}/mock`}>실전 모의고사</Link>}{latest !== null && <Link className="button secondary" to={`${activeExam.path}/rounds/${latest}`}>최신 {latest}회 풀기</Link>}</div>
      {state.status !== 'success' ? <LoadingState state={state} retry={retry} /> : rounds.length === 0 ? <p role="status" className="state-panel">아직 등록된 회차가 없습니다.</p> : <dl className="home-facts"><div><dt>회차</dt><dd>{rounds.length}개</dd></div><div><dt>문제</dt><dd>{rounds.reduce((sum, round) => sum + round.questionCount, 0)}문항</dd></div><div><dt>과목</dt><dd>{activeExam.subjectCount}개</dd></div><div><dt>합격 기준</dt><dd>60점 이상</dd></div></dl>}
    </div><ResumePanel selection={selection} exam={activeExam} /></div>
    <section className="how-section"><h2>이렇게 풉니다</h2><div className="how-grid">
      <section className="overview-panel"><span className="step-number" aria-hidden="true">1</span><h3>연습</h3><p>한 문제씩 풀고 정답 확인을 누르면 정답과 해설이 바로 나옵니다. 시간 제한이 없습니다.</p></section>
      <section className="overview-panel"><span className="step-number" aria-hidden="true">2</span><h3>시험</h3><p>{questionCount}문항을 {timeLimit}분 안에 풉니다. 제출하기 전에는 정답이 보이지 않습니다.</p></section>
      <section className="overview-panel"><span className="step-number" aria-hidden="true">3</span><h3>결과와 다시 보기</h3><p>총점과 과목별 점수, 합격 여부를 보고 틀린 문제만 골라 해설을 다시 읽습니다.</p></section>
    </div></section>
    {activeExam.hasMock && <section className="overview-panel home-mock-panel"><h2>실전 모의고사</h2><p>여러 회차에서 과목 비율대로 {questionCount}문항을 무작위로 뽑아 {timeLimit}분 동안 풉니다.{activeExam.mockSetsFile ? ' 2027년 출제기준에 맞춘 모의고사도 있습니다.' : ''}</p><Link className="home-resource-link" to={`${activeExam.path}/mock`}>모의고사 보기 ›</Link></section>}
    {activeExam.hasPDF && hasPDF && <p className="home-download-link"><Link to={`${activeExam.path}/downloads`}>PDF로 공부하고 싶다면 PDF 자료 ›</Link></p>}
    <section className="pass-rule-section" aria-labelledby="pass-rule-title">
      <h2 id="pass-rule-title">합격 기준</h2>
      <p className="pass-rule-lead">두 조건을 모두 만족해야 합격입니다.</p>
      <div className="pass-rule-grid">
        <div className="overview-panel">
          <div className="pass-condition"><span className="step-number" aria-hidden="true">1</span><div><h3>총점 {PASS_SCORE}점 이상</h3><p>문항당 {pointsPerQuestion}점입니다. {questionCount}문항 중 {Math.ceil(PASS_SCORE / pointsPerQuestion)}문항 이상 맞혀야 합니다.</p></div></div>
          <div className="pass-condition"><span className="step-number" aria-hidden="true">2</span><div><h3>과목마다 {SUBJECT_PASS_PERCENT}% 이상</h3><p>한 과목이라도 40%에 못 미치면 과락으로 불합격입니다. 총점이 높아도 마찬가지입니다.</p></div></div>
          <table className="pass-rule-table">
            <thead><tr>{['과목', '문항', '배점', '최소 정답'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{EXAM_SUBJECTS.map(subject => <tr key={subject.id}><th scope="row">{subject.id}과목 {subject.name}</th><td>{subject.questionCount}</td><td>{subject.questionCount * pointsPerQuestion}점</td><td>{Math.ceil(subject.questionCount * SUBJECT_PASS_PERCENT / 100)}문항</td></tr>)}</tbody>
          </table>
        </div>
        <div className="overview-panel">
          <h3>점수로 보는 예</h3>
          <ul className="pass-examples">{PASS_EXAMPLES.map(example => {
            const result = evaluatePassExample(example.correctCounts, activeExam);
            return <li key={example.correctCounts.join('-')}><div className="pass-example-heading"><strong>{example.correctCounts.join(' · ')}문항 → {result.score}점</strong><span className={result.passed ? 'record-pass' : 'record-fail'}>{result.passed ? '합격' : '불합격'}</span></div><p>{example.reason}</p></li>;
          })}</ul>
          <p>숫자는 {activeExam.subjects.map(s => `${s.id}과목`).join(' · ')}의 정답 수입니다. 안 푼 문제는 틀린 것으로 채점합니다.</p>
        </div>
      </div>
    </section>
  </>;
}
