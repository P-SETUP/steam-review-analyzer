import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './index.css'
import { AnalysisLayout } from './pages/AnalysisLayout'
import { BeginnerGuidePage } from './pages/BeginnerGuidePage'
import { ComplaintsPage } from './pages/ComplaintsPage'
import { GameHomePage } from './pages/GameHomePage'
import { GameLayout } from './pages/GameLayout'
import { RecommendationPage } from './pages/RecommendationPage'
import { StatusMessage } from './components/StatusMessage'
import { Shell } from './components/Shell'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/" element={<RecommendationPage />} />
          <Route path="/games/:appId" element={<GameLayout />}>
            <Route index element={<GameHomePage />} />
            <Route path="beginner-guide" element={<BeginnerGuidePage />} />
            <Route path="complaints" element={<ComplaintsPage />} />
            <Route path="analysis" element={<AnalysisLayout />}>
              <Route index element={null} />
              <Route path="playtime" element={null} />
            </Route>
          </Route>
          <Route path="*" element={<StatusMessage title="페이지를 찾을 수 없어요" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
