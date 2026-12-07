import { useEffect, useState } from 'react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { Link } from 'react-router-dom'
export default function DashboardPage() {
  const { user, isAdmin } = useAuth()
  const [subjects, setSubjects] = useState([])
  useEffect(() => { api.get('/subjects').then(r => setSubjects(r.data)).catch(()=>{}) }, [])
  const total = {
    assignments: subjects.reduce((a,s) => a+(s.assignments?.length||0), 0),
    notes: subjects.reduce((a,s) => a+(s.notes?.length||0), 0),
    files: subjects.reduce((a,s) => a+(s.files?.length||0), 0)
  }
  return (
    <div className="page-content">
      <div className="page-header">
        <h1>Привіт, {user?.full_name || user?.username}! 👋</h1>
        {isAdmin && <span className="admin-tag">👑 Ви адмін</span>}
      </div>
      <div className="db-banner mongo-banner">
        <span className="db-icon">🍃</span>
        <div><strong>Версія 2 — MongoDB</strong><div>Документна модель: предмет містить все всередині — викладача, завдання, нотатки, файли.</div></div>
      </div>
      <div className="stats-grid">
        {[
          { label: 'Предмети', val: subjects.length, icon: '📚', to: '/subjects', color: '#10b981' },
          { label: 'Завдання', val: total.assignments, icon: '📝', to: '/subjects', color: '#f59e0b' },
          { label: 'Нотатки', val: total.notes, icon: '🗒️', to: '/subjects', color: '#6366f1' },
          { label: 'Файли', val: total.files, icon: '📁', to: '/subjects', color: '#ec4899' },
        ].map(s => (
          <Link to={s.to} key={s.label} className="stat-card" style={{ textDecoration: 'none' }}>
            <div style={{ fontSize: 28 }}>{s.icon}</div>
            <div className="stat-number" style={{ color: s.color }}>{s.val}</div>
            <div className="stat-label">{s.label}</div>
          </Link>
        ))}
      </div>
      <div className="mongo-schema-box">
        <h3 style={{marginBottom:12}}>📄 Структура документу MongoDB</h3>
        <pre className="mongo-doc">{`{
  "_id": ObjectId("..."),
  "name": "Теорія мов програмування",
  "is_shared": true,
  "teacher": { "name": "Іванов І.І.", "department": "Кафедра ОТ" },
  "assignments": [{ "title": "ЛР 1", "status": "pending" }],
  "notes": [{ "title": "Конспект", "content": "..." }],
  "files": [{ "filename": "lecture.pdf", "data": BinData(...) }]
}`}</pre>
      </div>
    </div>
  )
}
