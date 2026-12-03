import { MockPage } from './pages/MockPage';
import { exams, examAtPath } from './domain/exams';
import { ExamContext } from './components/ExamContext';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { AppShell } from './components/AppShell';
import { RoundList } from './pages/RoundList';
import { ReviewPage } from './pages/ReviewPage';
import { PracticePage } from './pages/PracticePage';
import { useState } from 'react';
import { createRecordStore } from './storage/records';
import { RecordStoreContext } from './storage/RecordStoreContext';
import { ExamPage } from './pages/ExamPage';
import { ResultPage } from './pages/ResultPage';
import { HomePage } from './pages/HomePage';
import { RoundInfoPage } from './pages/RoundInfoPage';
import { SetsPage } from './pages/SetsPage';
import { TopicsProvider } from './components/TopicsContext';
import { DownloadsProvider } from './components/DownloadsContext';
import { DownloadsPage } from './pages/DownloadsPage';
import { NotesPage } from './pages/NotesPage';
import { ExamHub } from './pages/ExamHub';
function LegacyRoute() {
  const { pathname, search } = useLocation();
  const legacy = /^\/(rounds|sets|downloads|notes)(\/|$)/.test(pathname);
  return <Navigate to={legacy ? `/adsp${pathname}${search}` : examAtPath(pathname)?.path ? examAtPath(pathname)!.path : '/'} replace />;
}
export default function App() {
  return <HashRouter><ExamApp /></HashRouter>;
}
function ExamApp() {
  const { pathname } = useLocation();
  const exam = examAtPath(pathname) ?? exams[0];
  const [stores] = useState(() => Object.fromEntries(exams.map(e => [e.id, createRecordStore(undefined, e)])));
  const store = stores[exam.id];
  return <ExamContext.Provider value={exam}><RecordStoreContext.Provider value={store}><DownloadsProvider key={exam.id}><AppShell key={exam.id}>{props => <TopicsProvider summaries={props.state.status === 'success' ? props.state.rounds : []}><Routes>
    <Route path="/" element={<ExamHub {...props} stores={stores} />} />
    {exams.flatMap(e => [
      e.hasMock && <Route key={`${e.id}-mock`} path={`${e.path}/mock/*`} element={<MockPage {...props} />} />,
      <Route key={`${e.id}-home`} path={e.path} element={<HomePage {...props} />} />,
      e.hasNotes && <Route key={`${e.id}-notes`} path={`${e.path}/notes/:id`} element={<NotesPage />} />,
      e.hasPDF && <Route key={`${e.id}-downloads`} path={`${e.path}/downloads`} element={<DownloadsPage {...props} />} />,
      <Route key={`${e.id}-rounds`} path={`${e.path}/rounds`} element={<RoundList {...props} />} />,
      e.hasSets && <Route key={`${e.id}-sets`} path={`${e.path}/sets/*`} element={<SetsPage {...props} />} />,
      <Route key={`${e.id}-round`} path={`${e.path}/rounds/:round`} element={<RoundInfoPage {...props} />} />,
      <Route key={`${e.id}-practice`} path={`${e.path}/rounds/:round/practice`} element={<PracticePage {...props} />} />,
      <Route key={`${e.id}-exam`} path={`${e.path}/rounds/:round/exam`} element={<ExamPage {...props} />} />,
      <Route key={`${e.id}-result`} path={`${e.path}/rounds/:round/result`} element={<ResultPage {...props} />} />,
      <Route key={`${e.id}-review`} path={`${e.path}/rounds/:round/review`} element={<ReviewPage {...props} />} />,
    ].filter(Boolean))}
    <Route path="*" element={<LegacyRoute />} />
  </Routes></TopicsProvider>}</AppShell></DownloadsProvider></RecordStoreContext.Provider></ExamContext.Provider>;
}
