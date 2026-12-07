import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', full_name: '' })
  const [error, setError] = useState('')
  const set = k => e => setForm({...form,[k]:e.target.value})
  const handleSubmit = async e => {
    e.preventDefault()
    try { await register(form.username, form.email, form.password, form.full_name); navigate('/dashboard') }
    catch (err) { setError(err.response?.data?.detail || 'Помилка реєстрації') }
  }
  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-logo">🍃</div>
        <h1>Реєстрація</h1>
        <p>StudyTracker V2 — MongoDB</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group"><label>Повне імʼя</label><input className="form-control" value={form.full_name} onChange={set('full_name')} /></div>
          <div className="form-group"><label>Імʼя користувача *</label><input className="form-control" value={form.username} onChange={set('username')} required /></div>
          <div className="form-group"><label>Email *</label><input className="form-control" type="email" value={form.email} onChange={set('email')} required /></div>
          <div className="form-group"><label>Пароль *</label><input className="form-control" type="password" value={form.password} onChange={set('password')} required /></div>
          <button className="btn btn-primary btn-block">Зареєструватись</button>
        </form>
        <div className="auth-link">Вже є акаунт? <Link to="/login">Увійти</Link></div>
      </div>
    </div>
  )
}
