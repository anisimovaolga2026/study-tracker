import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const handleSubmit = async e => {
    e.preventDefault(); setError('')
    try { await login(form.username, form.password); navigate('/dashboard') }
    catch { setError('Невірне імʼя або пароль') }
  }
  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-logo">🍃</div>
        <h1>StudyTracker V2</h1>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group"><label>Імʼя користувача</label><input className="form-control" value={form.username} onChange={e => setForm({...form,username:e.target.value})} required /></div>
          <div className="form-group"><label>Пароль</label><input className="form-control" type="password" value={form.password} onChange={e => setForm({...form,password:e.target.value})} required /></div>
          <button className="btn btn-primary btn-block">Увійти</button>
        </form>
        <div className="auth-link">Немає акаунту? <Link to="/register">Зареєструватись</Link></div>
      </div>
    </div>
  )
}
