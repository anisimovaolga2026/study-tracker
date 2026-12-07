import { createContext, useContext, useState, useEffect } from 'react'
import api from '../api/client'
const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (localStorage.getItem('token')) {
      api.get('/auth/me').then(r => setUser(r.data)).catch(() => localStorage.removeItem('token')).finally(() => setLoading(false))
    } else setLoading(false)
  }, [])
  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password })
    localStorage.setItem('token', data.access_token)
    const me = await api.get('/auth/me')
    setUser(me.data)
  }
  const register = async (username, email, password, full_name) => {
    await api.post('/auth/register', { username, email, password, full_name })
    await login(username, password)
  }
  const logout = () => { localStorage.removeItem('token'); setUser(null) }
  return <AuthContext.Provider value={{ user, login, register, logout, loading, isAdmin: user?.is_admin }}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
