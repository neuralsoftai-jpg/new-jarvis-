import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import Login from './pages/Login'
import Home from './pages/Home'
import Chat from './pages/Chat'
import Connectors from './pages/Connectors'
import Skills from './pages/Skills'
import Logs from './pages/Logs'
import Settings from './pages/Settings'
import Personality from './pages/Personality'
import Updates from './pages/Updates'

/* ============================================================
   Main Layout with Protected Routes & Authentication Gate
   ============================================================ */

function AppContent() {
  const { isAuthenticated } = useAuth()

  if (!isAuthenticated) {
    return <Login />
  }

  return (
    <div className="flex min-h-screen bg-jarvis-bg">
      {/* Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:ml-60 min-h-screen pb-16 md:pb-0">
        <TopBar />

        <main className="flex-1 relative overflow-hidden">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/connectors" element={<Connectors />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/updates" element={<Updates />} />
            <Route path="/logs" element={<Logs />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/personality" element={<Personality />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
