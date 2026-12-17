import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { authApi, TOKEN_STORAGE_KEY } from '../lib/api'
import { useTheme } from './ThemeContext'

const AuthContext = createContext({
  user: null,
  profile: null,
  preferences: null,
  isAuthenticated: false,
  isLoading: true,
  login: async () => {},
  register: async () => {},
  loginWithGoogle: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
  updateLocalState: () => {},
})

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [preferences, setPreferences] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const { syncThemeFromServer } = useTheme()

  const applyMePayload = useCallback(
    (data) => {
      if (!data) return
      // Support both { user, profile, preferences } and flat user object
      const userObj = data.user || data
      const profileObj = data.profile ?? userObj.profile ?? null
      const prefsObj = data.preferences ?? userObj.preferences ?? null
      setUser(userObj)
      setProfile(profileObj)
      setPreferences(prefsObj)
      if (prefsObj?.theme) {
        syncThemeFromServer(prefsObj.theme)
      }
    },
    [syncThemeFromServer]
  )

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) {
      setUser(null)
      setProfile(null)
      setPreferences(null)
      setIsLoading(false)
      return null
    }
    try {
      const data = await authApi.me()
      applyMePayload(data)
      return data
    } catch {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      setUser(null)
      setProfile(null)
      setPreferences(null)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [applyMePayload])

  useEffect(() => {
    refreshMe()
  }, [refreshMe])

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
      setProfile(null)
      setPreferences(null)
    }
    window.addEventListener('habitflow:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('habitflow:unauthorized', handleUnauthorized)
  }, [])

  const completeAuth = useCallback(
    async (authResponse) => {
      if (authResponse?.access_token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, authResponse.access_token)
      }
      if (authResponse?.user) {
        setUser(authResponse.user)
      }
      const me = await refreshMe()
      return me || authResponse
    },
    [refreshMe]
  )

  const login = useCallback(
    async (email, password) => {
      const res = await authApi.login({ email, password })
      return completeAuth(res)
    },
    [completeAuth]
  )

  const register = useCallback(
    async (fullName, email, password) => {
      const res = await authApi.register({
        full_name: fullName,
        email,
        password,
      })
      return completeAuth(res)
    },
    [completeAuth]
  )

  const loginWithGoogle = useCallback(
    async (payload) => {
      const res = await authApi.googleLogin(payload)
      return completeAuth(res)
    },
    [completeAuth]
  )

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(TOKEN_STORAGE_KEY)) {
        await authApi.logout()
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      setUser(null)
      setProfile(null)
      setPreferences(null)
    }
  }, [])

  const updateLocalState = useCallback(
    ({ user: nextUser, profile: nextProfile, preferences: nextPreferences }) => {
      if (nextUser) setUser((prev) => ({ ...prev, ...nextUser }))
      if (nextProfile) setProfile(nextProfile)
      if (nextPreferences) {
        setPreferences(nextPreferences)
        if (nextPreferences.theme) syncThemeFromServer(nextPreferences.theme)
      }
    },
    [syncThemeFromServer]
  )

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        preferences,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        loginWithGoogle,
        logout,
        refreshMe,
        updateLocalState,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
