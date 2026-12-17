import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { profileApi, TOKEN_STORAGE_KEY } from '../lib/api'

const THEME_STORAGE_KEY = 'habitflow_theme'

const ThemeContext = createContext({
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
  syncThemeFromServer: () => {},
})

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark'
    }
    return 'light'
  })

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const syncThemeFromServer = useCallback((serverTheme) => {
    if (serverTheme === 'dark' || serverTheme === 'light') {
      setThemeState(serverTheme)
    }
  }, [])

  const setTheme = useCallback(async (nextTheme, persistBackend = true) => {
    if (nextTheme !== 'dark' && nextTheme !== 'light') return
    setThemeState(nextTheme)
    if (persistBackend && localStorage.getItem(TOKEN_STORAGE_KEY)) {
      try {
        await profileApi.updatePreferences({ theme: nextTheme })
      } catch {
        // Non-blocking: local preference still persists cleanly
      }
    }
  }, [])

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next, true)
  }, [theme, setTheme])

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
        syncThemeFromServer,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
