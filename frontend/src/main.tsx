import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './styles/v4.css'
import './styles/app.css'
import { AdminPage } from './pages/AdminPage'
import { AspectsPage } from './pages/AspectsPage'
import { DetailPage } from './pages/DetailPage'
import { GameLayout } from './pages/GameLayout'
import { ProsConsPage } from './pages/ProsConsPage'
import { RecommendationPage } from './pages/RecommendationPage'
import { SituationsPage } from './pages/SituationsPage'
import { SummaryPage } from './pages/SummaryPage'
import { StatusMessage } from './components/StatusMessage'
import { Shell } from './components/Shell'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/" element={<RecommendationPage />} />
          <Route path="/games/:appId" element={<GameLayout />}>
            <Route index element={<SummaryPage />} />
            <Route path="aspects" element={<AspectsPage />} />
            <Route path="situations" element={<SituationsPage />} />
            <Route path="detail" element={<DetailPage />} />
            <Route path="proscons" element={<ProsConsPage />} />
          </Route>
          <Route path="*" element={<StatusMessage title="페이지를 찾을 수 없어요" />} />
        </Route>
        {/* 관리자 화면은 사용자 화면의 머리줄 없이 자기 머리줄을 쓴다(v22) */}
        <Route path="/admin" element={<AdminPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
