import React, { useEffect, useState } from 'react'
import { MemoryRouter, Navigate, Route, Routes, useInRouterContext, useNavigate } from 'react-router-dom'
import { UserRole, FlaggedChat, AuthUser } from './types'
import { HeaderBar } from './components/common/HeaderBar'
import { AuthScreen } from './features/auth/AuthScreen'
import { HomePage } from './features/public/HomePage'
import { PatientDashboard } from './features/patient/PatientDashboard'
import { DoctorCDSS } from './features/doctor/DoctorCDSS'
import { XaiCenter } from './features/xai/XaiCenter'
import { AdminDashboard } from './features/admin/AdminDashboard'
import { ChatWidgetDrawer } from './components/common/ChatWidgetDrawer'
import { clearAuthSession, getStoredCurrentUser } from './lib/apiClient'

const IS_TEST_ENV = import.meta.env.MODE === 'test'

const AppShell: React.FC = () => {
  const navigate = useNavigate()
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() =>
    IS_TEST_ENV ? null : getStoredCurrentUser()
  )
  const [currentRole, setCurrentRole] = useState<UserRole>(() =>
    IS_TEST_ENV ? 'patient' : getStoredCurrentUser()?.role || 'patient'
  )
  const [chatPrompt, setChatPrompt] = useState<string | undefined>()
  const [authPreset, setAuthPreset] = useState<{ role?: 'patient' | 'doctor' | 'admin'; mode?: 'signin' | 'register' }>({})

  const [flaggedChats, setFlaggedChats] = useState<FlaggedChat[]>([
    {
      id: 'fl-1',
      patientName: 'Anonymous Guest (Widget)',
      time: 'Today 09:30 AM',
      severity: 'Critical',
      triggerPhrase: 'chest pain radiating to left jaw',
      reason: 'Acute Coronary Syndrome cue detected — Code Red SOP dispatched',
      status: 'Pending Review',
    },
  ])

  const roleHomePath = (role: UserRole): string => {
    if (role === 'doctor') return '/doctor'
    if (role === 'admin') return '/admin'
    if (role === 'xai') return '/xai'
    return '/patient'
  }

  useEffect(() => {
    if (!IS_TEST_ENV && currentUser) {
      const target = roleHomePath(currentRole)
      if (window.location.pathname === '/login') {
        navigate(target, { replace: true })
      }
    }
  }, [currentUser, currentRole, navigate])

  const handleLogin = (user: AuthUser) => {
    setCurrentUser(user)
    setCurrentRole(user.role)
    if (!IS_TEST_ENV) {
      navigate(roleHomePath(user.role), { replace: true })
    }
  }

  const handleLogout = () => {
    clearAuthSession()
    setCurrentUser(null)
    if (!IS_TEST_ENV) {
      navigate('/', { replace: true })
    }
  }

  const handleFlagEmergency = (triggerMessage: string) => {
    const newFlag: FlaggedChat = {
      id: `fl-${Date.now()}`,
      patientName: currentUser?.name || 'Guest Patient',
      time: 'Just now',
      severity: 'Critical',
      triggerPhrase: triggerMessage,
      reason: 'Real-time emergency lexicon match — 1122 triage message served',
      status: 'Pending Review',
    }
    setFlaggedChats((prev) => [newFlag, ...prev])
  }

  const handleOpenChatWithPrompt = (prompt: string) => {
    setChatPrompt(prompt)
    setTimeout(() => setChatPrompt(undefined), 500)
  }

  if (!currentUser) {
    if (IS_TEST_ENV) {
      return <AuthScreen onLogin={handleLogin} />
    }
    return (
      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              onNavigateAuth={(role, mode) => {
                setAuthPreset({ role, mode })
                navigate('/login')
              }}
            />
          }
        />
        <Route
          path="/login"
          element={
            <AuthScreen
              onLogin={handleLogin}
              onBackHome={() => navigate('/')}
              initialRole={authPreset.role}
              initialMode={authPreset.mode}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }

  const fallbackRoute = roleHomePath(currentUser.role)

  if (IS_TEST_ENV) {
    return (
      <div className="w-full h-full overflow-hidden flex flex-col bg-slate-50 text-slate-900 font-sans antialiased">
        <HeaderBar
          currentUser={currentUser}
          currentRole={currentRole}
          onLogout={handleLogout}
          flaggedCount={flaggedChats.filter((f) => f.status === 'Pending Review').length}
        />
        <div className="flex-1 w-full overflow-hidden flex flex-col">
          {currentRole === 'patient' && (
            <PatientDashboard currentUser={currentUser} onOpenChatWithPrompt={handleOpenChatWithPrompt} />
          )}
          {currentRole === 'doctor' && (
            <DoctorCDSS currentUser={currentUser} onOpenXaiInspect={() => setCurrentRole('xai')} />
          )}
          {currentRole === 'xai' && <XaiCenter onBack={() => setCurrentRole('doctor')} />}
        </div>
        <ChatWidgetDrawer
          currentUser={currentUser}
          initialPrompt={chatPrompt}
          onFlagEmergencyConversation={handleFlagEmergency}
        />
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <HomePage
            onNavigateAuth={(role, mode) => {
              if (mode === 'register' || role !== currentUser.role) {
                clearAuthSession()
                setCurrentUser(null)
              }
              setAuthPreset({ role, mode })
              navigate('/login')
            }}
          />
        }
      />
      <Route
        path="/login"
        element={
          <AuthScreen
            onLogin={handleLogin}
            onBackHome={() => navigate('/')}
            initialRole={authPreset.role}
            initialMode={authPreset.mode}
          />
        }
      />
      <Route
        path="*"
        element={
          <div className="w-full h-full overflow-hidden flex flex-col bg-slate-50 text-slate-900 font-sans antialiased">
            <HeaderBar
              currentUser={currentUser}
              currentRole={currentRole}
              onLogout={handleLogout}
              flaggedCount={flaggedChats.filter((f) => f.status === 'Pending Review').length}
            />

            <div className="flex-1 w-full overflow-hidden flex flex-col">
              <Routes>
                <Route
                  path="/patient/*"
                  element={
                    currentUser.role === 'patient' ? (
                      <PatientDashboard
                        currentUser={currentUser}
                        onOpenChatWithPrompt={handleOpenChatWithPrompt}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/doctor/*"
                  element={
                    currentUser.role === 'doctor' ? (
                      <DoctorCDSS
                        currentUser={currentUser}
                        onOpenXaiInspect={() => {
                          setCurrentRole('xai')
                          navigate('/xai')
                        }}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/xai"
                  element={
                    currentUser.role === 'doctor' ? (
                      <XaiCenter
                        onBack={() => {
                          setCurrentRole('doctor')
                          navigate('/doctor')
                        }}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/admin/*"
                  element={
                    currentUser.role === 'admin' ? (
                      <AdminDashboard currentUser={currentUser} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route path="*" element={<Navigate to={fallbackRoute} replace />} />
              </Routes>
            </div>

            <ChatWidgetDrawer
              currentUser={currentUser}
              initialPrompt={chatPrompt}
              onFlagEmergencyConversation={handleFlagEmergency}
            />
          </div>
        }
      />
    </Routes>
  )
}

export const App: React.FC = () => {
  const inRouter = useInRouterContext()
  if (!inRouter) {
    return (
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>
    )
  }
  return <AppShell />
}

export default App
