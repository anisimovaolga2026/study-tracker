import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/client'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'
const empty = { name: '', description: '', credits: 3, semester: '', is_shared: false }
export default function SubjectsPage() {
  const { isAdmin } = useAuth()
  const [items, setItems] = useState([])
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(empty)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const set = k => e => setForm({...form,[k]:e.target.value})
  const load = () => api.get('/subjects').then(r => setItems(r.data)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])
  const shared = items.filter(i => i.is_shared)
  const personal = items.filter(i => !i.is_shared)
  const save = async e => {
    e.preventDefault()
    const body = {...form, credits: Number(form.credits), semester: form.semester?Number(form.semester):null}
    if (modal === 'add') await api.post('/subjects', body)
    else await api.put(`/subjects/${modal.id}`, body)
    setModal(null); load()
  }
  const del = async (id, e) => { e.stopPropagation(); if (!confirm('Видалити?')) return; await api.delete(`/subjects/${id}`); load() }
  const Grid = ({ subjects, canEdit }) => (
    subjects.length === 0
      ? <p style={{color:'#94a3b8',padding:'12px'}}>Немає предметів</p>
      : <div className="subjects-grid">{subjects.map(item => (
          <div key={item.id} className={`subject-card${item.is_shared?' shared':''}`} onClick={() => navigate(`/subjects/${item.id}`)}>
            <div className="subject-card-header">
              <h3>{item.name}</h3>
              {canEdit && <div className="subject-card-actions" onClick={e=>e.stopPropagation()}>
                <button className="btn btn-secondary btn-sm" onClick={() => { setForm({name:item.name,description:item.description||'',credits:item.credits,semester:item.semester||'',is_shared:item.is_shared}); setModal(item) }}>✏️</button>
                <button className="btn btn-danger btn-sm" onClick={e=>del(item.id,e)}>🗑️</button>
              </div>}
            </div>
            {item.description && <p className="subject-desc">{item.description}</p>}
            <div className="subject-meta">
              {item.credits && <span>📊 {item.credits} кредити</span>}
              {item.semester && <span>📅 Семестр {item.semester}</span>}
            </div>
            {item.teacher && <div className="subject-teacher">👨‍🏫 {item.teacher.name}</div>}
            <div className="subject-counts">
              <span>📝 {item.assignments?.length||0} завдань</span>
              <span>🗒️ {item.notes?.length||0} нотаток</span>
              <span>📁 {item.files?.length||0} файлів</span>
            </div>
            <div className="subject-open">Відкрити →</div>
          </div>
        ))}</div>
  )
  return (
    <div className="page-content">
      <div className="page-header"><h1>📚 Предмети</h1></div>
      <div className="section-header">
        <div className="section-title">📢 Загальні предмети групи</div>
        {isAdmin && <button className="btn btn-primary btn-sm" onClick={() => { setForm({...empty,is_shared:true}); setModal('add') }}>+ Додати загальний</button>}
      </div>
      {loading ? <div className="loading">...</div> : <Grid subjects={shared} canEdit={isAdmin} />}
      <div className="section-header" style={{marginTop:24}}>
        <div className="section-title">👤 Мої предмети</div>
        <button className="btn btn-secondary btn-sm" onClick={() => { setForm(empty); setModal('add') }}>+ Додати особистий</button>
      </div>
      <Grid subjects={personal} canEdit={true} />
      {modal && <Modal title={modal==='add'?'Новий предмет':'Редагувати'} onClose={() => setModal(null)}>
        <form onSubmit={save}>
          {isAdmin && <div className="form-group"><label>Тип</label>
            <div className="radio-group">
              <label className="radio-label"><input type="radio" checked={!form.is_shared} onChange={() => setForm({...form,is_shared:false})} /> 👤 Особистий</label>
              <label className="radio-label"><input type="radio" checked={form.is_shared} onChange={() => setForm({...form,is_shared:true})} /> 📢 Загальний</label>
            </div>
          </div>}
          <div className="form-group"><label>Назва *</label><input className="form-control" value={form.name} onChange={set('name')} required /></div>
          <div className="form-group"><label>Опис</label><textarea className="form-control" value={form.description} onChange={set('description')} /></div>
          <div className="form-row">
            <div className="form-group"><label>Кредити</label><input className="form-control" type="number" value={form.credits} onChange={set('credits')} /></div>
            <div className="form-group"><label>Семестр</label><input className="form-control" type="number" value={form.semester} onChange={set('semester')} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Скасувати</button>
            <button type="submit" className="btn btn-primary">Зберегти</button>
          </div>
        </form>
      </Modal>}
    </div>
  )
}
