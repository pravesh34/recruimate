import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import ChatbotWidget from './components/ChatbotWidget'
import { AuthProvider, useAuth } from './services/auth'
import { ConfirmProvider, LoadingBlock } from './components/ui'

const Auth = lazy(() => import('./pages/Auth'))
const Landing = lazy(() => import('./pages/Landing'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ResumeAnalysis = lazy(() => import('./pages/ResumeAnalysis'))
const JobSearch = lazy(() => import('./pages/JobSearch'))
const Profile = lazy(() => import('./pages/Profile'))
const JobCompatibility = lazy(() => import('./pages/JobCompatibility'))
const SkillGap = lazy(() => import('./pages/SkillGap'))
const Tailor = lazy(() => import('./pages/Tailor'))
const InterviewPrep = lazy(() => import('./pages/InterviewPrep'))
const MockInterview = lazy(() => import('./pages/MockInterview'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Settings = lazy(() => import('./pages/Settings'))

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      requestAnimationFrame(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' }))
      return
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])
  return null
}

// The assistant belongs to the workspace, not the public pages.
function AppChatbot() {
  const { pathname } = useLocation()
  if (['/welcome', '/login', '/signup'].includes(pathname)) return null
  return <ChatbotWidget openByDefault={false} />
}

function RequireAuth({ children }) {
  const { user, loading, authEnabled, authCheckFailed } = useAuth()
  if (loading) return <LoadingBlock label="Checking your session…" />
  if (authCheckFailed) return <div className="mx-auto mt-16 max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">RecruiMate could not reach the backend. Start the backend and refresh this page.</div>
  // When auth is off the app runs in trusted-local mode, so let everyone in.
  if (!authEnabled) return children
  if (!user) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <ConfirmProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={<LoadingBlock label="Loading page" />}>
        <Routes>
          <Route path="welcome" element={<Landing />} />
          <Route path="login" element={<Auth mode="login" />} />
          <Route path="signup" element={<Auth mode="signup" />} />
          <Route
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="jobs" element={<JobSearch />} />
            <Route path="pipeline" element={<Navigate to="/#application-pipeline" replace />} />
            <Route path="tailor/:jobId" element={<Tailor />} />
            <Route path="resume" element={<ResumeAnalysis />} />
            <Route path="profile" element={<Profile />} />
            <Route path="compatibility" element={<JobCompatibility />} />
            <Route path="skill-gap" element={<SkillGap />} />
            <Route path="interview-prep" element={<InterviewPrep />} />
            <Route path="mock-interview" element={<MockInterview />} />
            <Route path="mock-interview/:id" element={<MockInterview />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </Suspense>
        <AppChatbot />
      </BrowserRouter>
      </ConfirmProvider>
    </AuthProvider>
  )
}
