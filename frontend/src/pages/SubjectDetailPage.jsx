import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../api/client'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'

const MAX_FILE_SIZE = 15 * 1024 * 1024
const statusLabels = { pending: 'Очікує', in_progress: 'В процесі', completed: 'Виконано', overdue: 'Прострочено' }

export default function SubjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin, user } = useAuth()
  const [dragOver, setDragOver] = useState(false)
  const [subject, setSubject] = useState(null)
  const [progress, setProgress] = useState({})
  const [tab, setTab] = useState('info')
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState({})
  const [progressModal, setProgressModal] = useState(null)
  const [progressForm, setProgressForm] = useState({ status: 'pending', grade: '' })
  const fileRef = useRef()
  const set = k => e => setForm({...form,[k]:e.target.value})

  const load = async () => {
    const [s, p] = await Promise.all([api.get(`/subjects/${id}`), api.get('/progress')])
    setSubject(s.data)
    const pm = {}; p.data.forEach(x => { pm[x.assignment_id] = x }); setProgress(pm)
    setLoading(false)
  }
  useEffect(() => { load() }, [id])

  if (loading) return <div className="loading">Завантаження...</div>
  if (!subject) return <div className="page-content"><h1>Не знайдено</h1></div>

  const canEdit = isAdmin || !subject.is_shared
  // власні нотатки/файли може змінювати автор; усі — той, хто керує предметом
  const canModify = author => canEdit || author === user?.username

  const saveTeacher = async e => { e.preventDefault(); await api.put(`/subjects/${id}/teacher`, form); setModal(null); load() }
  const deleteTeacher = async () => { if (!confirm('Видалити викладача?')) return; await api.delete(`/subjects/${id}/teacher`); load() }

  const saveAssignment = async e => {
    e.preventDefault()
    const body = {...form, grade: form.grade?Number(form.grade):null, due_date: form.due_date||null}
    if (modal?.type==='add-assignment') await api.post(`/subjects/${id}/assignments`, body)
    else await api.put(`/subjects/${id}/assignments/${modal.id}`, body)
    setModal(null); load()
  }
  const deleteAssignment = async aid => { if (!confirm('Видалити?')) return; await api.delete(`/subjects/${id}/assignments/${aid}`); load() }

  const saveNote = async e => {
    e.preventDefault()
    if (modal?.type==='add-note') await api.post(`/subjects/${id}/notes`, form)
    else await api.put(`/subjects/${id}/notes/${modal.id}`, form)
    setModal(null); load()
  }
  const deleteNote = async nid => { if (!confirm('Видалити?')) return; await api.delete(`/subjects/${id}/notes/${nid}`); load() }

  const saveProgress = async e => {
    e.preventDefault()
    await api.put(`/progress/${id}/${progressModal.id}`, { subject_id: id, assignment_id: progressModal.id, status: progressForm.status, grade: progressForm.grade?Number(progressForm.grade):null })
    setProgressModal(null); load()
  }

  const uploadFile = async file => {
    if (!file) return
    if (file.size > MAX_FILE_SIZE) { alert('Файл завеликий: максимум 15 МБ'); return }
    const fd = new FormData(); fd.append('file', file)
    try { await api.post(`/subjects/${id}/files`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }) }
    catch (err) { alert(err.response?.data?.detail || 'Не вдалося завантажити файл') }
    finally { if (fileRef.current) fileRef.current.value = '' }
    load()
  }
  const downloadFile = async f => {
    const res = await api.get(`/subjects/${id}/files/${f.id}/download`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a'); a.href=url; a.download=f.filename; a.click(); URL.revokeObjectURL(url)
  }
  const deleteFile = async fid => { if (!confirm('Видалити?')) return; await api.delete(`/subjects/${id}/files/${fid}`); load() }

  const fmt = bytes => bytes<1048576?(bytes/1024).toFixed(1)+' KB':(bytes/1048576).toFixed(1)+' MB'
  const fileIcon = ct => ct?.includes('pdf')?'📕':ct?.includes('image')?'🖼️':ct?.includes('word')?'📘':'📄'
  const myStatus = aid => progress[aid]?.status || 'pending'

  return (
    <div className="page-content">
      <button className="btn btn-secondary btn-sm" onClick={() => navigate('/subjects')} style={{marginBottom:16}}>← Назад</button>
      <div className="page-header">
        <h1>📚 {subject.name}</h1>
        <div className="subject-badges">
          {subject.is_shared && <span className="badge-info">📢 Загальний</span>}
          {subject.credits && <span className="badge-info">{subject.credits} кредити</span>}
          {subject.semester && <span className="badge-info">Семестр {subject.semester}</span>}
        </div>
      </div>
      <div className="tabs">
        {[['info','ℹ️ Інфо'],['teacher','👨‍🏫 Викладач'],['assignments','📝 Завдання'],['notes','🗒️ Нотатки'],['files','📁 Файли']].map(([key,label]) => (
          <button key={key} className={`tab${tab===key?' active':''}`} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {tab==='info' && <div className="card">
        <h3>Про предмет</h3>
        <p style={{marginTop:8,color:'#64748b'}}>{subject.description||'Опис не вказано'}</p>
        <div className="mongo-hint">💡 В MongoDB всі дані предмету зберігаються в одному документі. Один запит = вся інформація.</div>
      </div>}

      {tab==='teacher' && <div className="card">
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
          <h3>Викладач</h3>
          {canEdit && <button className="btn btn-primary" onClick={() => { setForm(subject.teacher||{name:'',email:'',department:'',position:''}); setModal({type:'teacher'}) }}>{subject.teacher?'✏️ Змінити':'+ Додати'}</button>}
        </div>
        {subject.teacher
          ? <div className="teacher-info">
              <div className="teacher-name">👨‍🏫 {subject.teacher.name}</div>
              {subject.teacher.email && <div>📧 {subject.teacher.email}</div>}
              {subject.teacher.department && <div>🏛️ {subject.teacher.department}</div>}
              {subject.teacher.position && <div>💼 {subject.teacher.position}</div>}
              {canEdit && <button className="btn btn-danger btn-sm" style={{marginTop:12}} onClick={deleteTeacher}>Видалити</button>}
            </div>
          : <div className="empty-state"><div className="empty-icon">👨‍🏫</div><h3>Викладача не додано</h3></div>}
      </div>}

      {tab==='assignments' && <div>
        {canEdit && <div style={{display:'flex',justifyContent:'flex-end',marginBottom:16}}>
          <button className="btn btn-primary" onClick={() => { setForm({title:'',description:'',due_date:'',status:'pending',grade:''}); setModal({type:'add-assignment'}) }}>+ Додати завдання</button>
        </div>}
        {subject.assignments?.length===0
          ? <div className="empty-state"><div className="empty-icon">📝</div><h3>Завдань поки немає</h3></div>
          : <div className="table-container"><table>
              <thead><tr><th>Назва</th><th>{subject.is_shared?'📊 Мій прогрес':'Статус'}</th><th>Дедлайн</th><th>Дії</th></tr></thead>
              <tbody>{subject.assignments?.map(a => (
                <tr key={a.id}>
                  <td><strong>{a.title}</strong></td>
                  {subject.is_shared
                    ? <td>
                        <span className={`badge badge-${myStatus(a.id)}`}>{statusLabels[myStatus(a.id)]}</span>{' '}
                        <button className="btn btn-secondary btn-sm" onClick={() => { setProgressForm({status:myStatus(a.id),grade:progress[a.id]?.grade||''}); setProgressModal(a) }}>✏️</button>
                      </td>
                    : <td><span className={`badge badge-${a.status}`}>{statusLabels[a.status]}</span></td>}
                  <td>{a.due_date||'—'}</td>
                  <td>{canEdit && <>
                    <button className="btn btn-secondary btn-sm" onClick={() => { setForm({title:a.title,description:a.description||'',due_date:a.due_date||'',status:a.status,grade:a.grade||''}); setModal({type:'edit-assignment',id:a.id}) }}>✏️</button>{' '}
                    <button className="btn btn-danger btn-sm" onClick={() => deleteAssignment(a.id)}>🗑️</button>
                  </>}</td>
                </tr>
              ))}</tbody>
            </table></div>}
      </div>}

      {tab==='notes' && <div>
        <div style={{display:'flex',justifyContent:'flex-end',marginBottom:16}}>
          <button className="btn btn-primary" onClick={() => { setForm({title:'',content:''}); setModal({type:'add-note'}) }}>+ Нова нотатка</button>
        </div>
        {subject.notes?.length===0
          ? <div className="empty-state"><div className="empty-icon">🗒️</div><h3>Нотаток поки немає</h3></div>
          : <div className="notes-grid">{subject.notes?.map(n => (
              <div key={n.id} className="note-card">
                <div className="note-title">{n.title}</div>
                <div className="note-content">{n.content||<em>Немає вмісту</em>}</div>
                <div className="note-footer">
                  <small>{n.created_at?.slice(0,10)}</small>
                  <div>
                    {canModify(n.author) && <>
                    <button className="btn btn-secondary btn-sm" onClick={() => { setForm({title:n.title,content:n.content||''}); setModal({type:'edit-note',id:n.id}) }}>✏️</button>{' '}
                    <button className="btn btn-danger btn-sm" onClick={() => deleteNote(n.id)}>🗑️</button>
                    </>}
                  </div>
                </div>
              </div>
            ))}</div>}
      </div>}

      {tab==='files' && <div>
        <div className="card" style={{marginBottom:16}}>
          <div className="upload-area" style={dragOver ? {borderColor:'#22c55e'} : undefined}
            onClick={() => fileRef.current.click()}
            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => { e.preventDefault(); setDragOver(false); uploadFile(e.dataTransfer.files[0]) }}>
            <div className="upload-icon">📂</div>
            <div>Клікніть або перетягніть файл сюди</div>
            <div className="upload-hint">PDF, DOCX, PPTX та інші (макс. 15 MB на файл, 15 MB на предмет)</div>
          </div>
          <input ref={fileRef} type="file" style={{display:'none'}} onChange={e => uploadFile(e.target.files[0])} />
        </div>
        {subject.files?.length===0
          ? <div className="empty-state"><div className="empty-icon">📁</div><h3>Файлів поки немає</h3></div>
          : <div className="file-grid">{subject.files?.map(f => (
              <div key={f.id} className="file-card">
                <div className="file-icon">{fileIcon(f.content_type)}</div>
                <div className="file-name">{f.filename}</div>
                <div className="file-meta">{fmt(f.size)}</div>
                <div className="file-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => downloadFile(f)}>⬇️ Скачати</button>
                  {canModify(f.uploader) && <button className="btn btn-danger btn-sm" onClick={() => deleteFile(f.id)}>🗑️</button>}
                </div>
              </div>
            ))}</div>}
      </div>}

      {modal?.type==='teacher' && <Modal title="Викладач" onClose={() => setModal(null)}>
        <form onSubmit={saveTeacher}>
          <div className="form-group"><label>ПІБ *</label><input className="form-control" value={form.name||''} onChange={set('name')} required /></div>
          <div className="form-group"><label>Email</label><input className="form-control" value={form.email||''} onChange={set('email')} /></div>
          <div className="form-group"><label>Кафедра</label><input className="form-control" value={form.department||''} onChange={set('department')} /></div>
          <div className="form-group"><label>Посада</label><input className="form-control" value={form.position||''} onChange={set('position')} /></div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Скасувати</button>
            <button type="submit" className="btn btn-primary">Зберегти</button>
          </div>
        </form>
      </Modal>}

      {(modal?.type==='add-assignment'||modal?.type==='edit-assignment') && <Modal title={modal.type==='add-assignment'?'Нове завдання':'Редагувати'} onClose={() => setModal(null)}>
        <form onSubmit={saveAssignment}>
          <div className="form-group"><label>Назва *</label><input className="form-control" value={form.title||''} onChange={set('title')} required /></div>
          <div className="form-group"><label>Опис</label><textarea className="form-control" value={form.description||''} onChange={set('description')} /></div>
          <div className="form-row">
            <div className="form-group"><label>Статус</label>
              <select className="form-control" value={form.status||'pending'} onChange={set('status')}>
                {Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="form-group"><label>Оцінка</label><input className="form-control" type="number" value={form.grade||''} onChange={set('grade')} /></div>
          </div>
          <div className="form-group"><label>Дедлайн (необов'язково)</label><input className="form-control" type="date" value={form.due_date||''} onChange={set('due_date')} /></div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Скасувати</button>
            <button type="submit" className="btn btn-primary">Зберегти</button>
          </div>
        </form>
      </Modal>}

      {(modal?.type==='add-note'||modal?.type==='edit-note') && <Modal title={modal.type==='add-note'?'Нова нотатка':'Редагувати'} onClose={() => setModal(null)}>
        <form onSubmit={saveNote}>
          <div className="form-group"><label>Заголовок *</label><input className="form-control" value={form.title||''} onChange={set('title')} required /></div>
          <div className="form-group"><label>Вміст</label><textarea className="form-control" rows="5" value={form.content||''} onChange={set('content')} /></div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Скасувати</button>
            <button type="submit" className="btn btn-primary">Зберегти</button>
          </div>
        </form>
      </Modal>}

      {progressModal && <Modal title={`Мій прогрес: ${progressModal.title}`} onClose={() => setProgressModal(null)}>
        <form onSubmit={saveProgress}>
          <div className="form-group"><label>Мій статус</label>
            <select className="form-control" value={progressForm.status} onChange={e => setProgressForm({...progressForm,status:e.target.value})}>
              {Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="form-group"><label>Моя оцінка</label>
            <input className="form-control" type="number" min="0" max="100" value={progressForm.grade} onChange={e => setProgressForm({...progressForm,grade:e.target.value})} />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setProgressModal(null)}>Скасувати</button>
            <button type="submit" className="btn btn-primary">Зберегти прогрес</button>
          </div>
        </form>
      </Modal>}
    </div>
  )
}
