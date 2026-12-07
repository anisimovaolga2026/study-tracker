import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
const nav = [
  { to: '/dashboard', icon: '🏠', label: 'Дашборд' },
  { to: '/subjects',  icon: '📚', label: 'Предмети' },
]
export default function Layout() {
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo"><span>🍃</span><span className="logo-text">StudyTracker V2</span></div>
        <div className="sidebar-badge mongo">MongoDB</div>
        <nav className="sidebar-nav">
          {nav.map(item => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <span>{item.icon}</span><span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-user">
          <div className="user-info">
            <div className="user-avatar">{user?.username?.[0]?.toUpperCase()}</div>
            <div>
              <div className="user-name">{user?.full_name || user?.username}{isAdmin && <span className="admin-badge"> 👑</span>}</div>
              <div className="user-email">{user?.email}</div>
            </div>
          </div>
          <button className="btn-logout" onClick={() => { logout(); navigate('/login') }}>Вийти</button>
        </div>
      </aside>
      <main className="main-content"><Outlet /></main>
    </div>
  )
}
