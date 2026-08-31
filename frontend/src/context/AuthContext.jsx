import React, { createContext, useContext, useState, useEffect } from 'react'

const AuthContext = createContext(null)

const VALID_USERNAME = 'golu'
const VALID_PASSWORD = 'golu0000'

export function AuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    const localAuth = localStorage.getItem('jarvis_auth') === 'true'
    const sessionAuth = sessionStorage.getItem('jarvis_auth') === 'true'
    return localAuth || sessionAuth
  })

  const [savedUser, setSavedUser] = useState(() => {
    return localStorage.getItem('jarvis_remember_user') || ''
  })

  const [rememberMe, setRememberMe] = useState(() => {
    return localStorage.getItem('jarvis_remember_me') === 'true'
  })

  const login = (username, password, remember) => {
    if (username === VALID_USERNAME && password === VALID_PASSWORD) {
      setIsAuthenticated(true)
      if (remember) {
        localStorage.setItem('jarvis_auth', 'true')
        localStorage.setItem('jarvis_remember_user', username)
        localStorage.setItem('jarvis_remember_me', 'true')
      } else {
        sessionStorage.setItem('jarvis_auth', 'true')
        localStorage.removeItem('jarvis_auth')
        localStorage.removeItem('jarvis_remember_user')
        localStorage.setItem('jarvis_remember_me', 'false')
      }
      return { success: true }
    } else {
      let message = 'Invalid credentials. Access Denied.'
      if (username !== VALID_USERNAME && password !== VALID_PASSWORD) {
        message = 'Invalid Username & Password'
      } else if (username !== VALID_USERNAME) {
        message = 'Username not recognized'
      } else {
        message = 'Incorrect Password'
      }
      return { success: false, message }
    }
  }

  const logout = () => {
    setIsAuthenticated(false)
    localStorage.removeItem('jarvis_auth')
    sessionStorage.removeItem('jarvis_auth')
  }

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        login,
        logout,
        savedUser,
        rememberMe,
        setRememberMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
