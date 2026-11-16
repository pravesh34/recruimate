import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, { tokens } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authEnabled, setAuthEnabled] = useState(false)
  const [authCheckFailed, setAuthCheckFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const status = await api.authStatus()
        if (cancelled) return
        setAuthEnabled(Boolean(status?.auth_enabled))
        if (status?.auth_enabled && tokens.access) {
          try {
            const me = await api.me()
            if (!cancelled) setUser(me)
          } catch {
            tokens.clear()
          }
        }
      } catch (error) {
        // Only a transport failure means the backend is unreachable. An HTTP
        // error (e.g. a missing API token) is a different problem and must not
        // be reported as "backend down".
        const noResponse = !error?.response
        if (!cancelled && noResponse) setAuthCheckFailed(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await api.login({ email, password })
    tokens.set(data)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (email, password, display_name) => {
    const data = await api.register({ email, display_name, password })
    if (data.verification_required) return data
    tokens.set(data)
    setUser(data.user)
    return data.user
  }, [])

  const completeRegistration = useCallback(async (email, code, password, display_name) => {
    const data = await api.completeRegistration({ email, code, password, display_name })
    tokens.set(data)
    setUser(data.user)
    return data.user
  }, [])

  const verifyRegistration = useCallback(async (email, channel, code) => {
    const data = await api.verifyRegistration({ email, channel, code })
    if (data.verification_required) return data
    tokens.set(data)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    await api.logout()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, authEnabled, authCheckFailed, login, register, completeRegistration, verifyRegistration, logout, setUser }),
    [user, loading, authEnabled, authCheckFailed, login, register, completeRegistration, verifyRegistration, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside an AuthProvider')
  return ctx
}
