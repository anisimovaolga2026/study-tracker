import io, uuid
from urllib.parse import quote
from datetime import datetime
from typing import Optional
from bson import ObjectId
from bson.errors import InvalidId
from pymongo.errors import DocumentTooLarge
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from database.mongo import get_db
from dependencies import get_current_username

router = APIRouter()

class SubjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    credits: Optional[int] = 3
    semester: Optional[int] = None
    is_shared: Optional[bool] = False

class TeacherData(BaseModel):
    name: str
    email: Optional[str] = None
    department: Optional[str] = None
    position: Optional[str] = None

class AssignmentCreate(BaseModel):
    title: str
    description: Optional[str] = None
    due_date: Optional[str] = None
    status: Optional[str] = "pending"
    grade: Optional[int] = None

class NoteCreate(BaseModel):
    title: str
    content: Optional[str] = None


MAX_FILE_SIZE = 15 * 1024 * 1024       # один файл
MAX_SUBJECT_FILES = 15 * 1024 * 1024   # усі файли предмету (документ MongoDB <= 16 МБ)


async def get_user(username: str, db):
    user = await db.users.find_one({"username": username})
    if not user: raise HTTPException(401, "User not found")
    return user

def oid(sid: str) -> ObjectId:
    try: return ObjectId(sid)
    except (InvalidId, TypeError): raise HTTPException(400, "Invalid ID")

async def load_subject(sid: str, db, projection=None):
    doc = await db.subjects.find_one({"_id": oid(sid)}, projection)
    if not doc: raise HTTPException(404, "Subject not found")
    return doc

def can_read(doc, username: str) -> bool:
    return bool(doc.get("is_shared")) or doc.get("owner") == username

def can_manage(doc, user) -> bool:
    """Керувати предметом: загальним — тільки адмін, особистим — тільки власник."""
    if doc.get("is_shared"): return bool(user.get("is_admin"))
    return doc.get("owner") == user["username"]

def require_read(doc, username: str):
    if not can_read(doc, username): raise HTTPException(403, "Access denied")

def require_manage(doc, user):
    if not can_read(doc, user["username"]): raise HTTPException(403, "Access denied")
    if not can_manage(doc, user):
        raise HTTPException(403, "Тільки адмін" if doc.get("is_shared") else "Access denied")

def require_author_or_manager(doc, user, author: Optional[str]):
    require_read(doc, user["username"])
    if author != user["username"] and not can_manage(doc, user):
        raise HTTPException(403, "Можна змінювати лише власні записи")

def fmt(doc):
    doc["id"] = str(doc.pop("_id"))
    if "files" in doc:
        doc["files"] = [{"id": f["id"], "filename": f["filename"],
                         "content_type": f.get("content_type"), "size": f.get("size"),
                         "uploader": f.get("uploader"),
                         "uploaded_at": f.get("uploaded_at")} for f in doc["files"]]
    return doc


@router.get("/")
async def list_subjects(username: str = Depends(get_current_username), db=Depends(get_db)):
    docs = []
    async for doc in db.subjects.find({"$or": [{"is_shared": True}, {"owner": username}]}, {"files.data": 0}):
        docs.append(fmt(doc))
    return docs

@router.post("/", status_code=201)
async def create_subject(body: SubjectCreate, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    if body.is_shared and not user.get("is_admin"):
        raise HTTPException(403, "Тільки адмін може створювати загальні предмети")
    doc = {**body.model_dump(), "owner": username, "teacher": None,
           "assignments": [], "notes": [], "files": [], "created_at": datetime.utcnow()}
    result = await db.subjects.insert_one(doc)
    doc["id"] = str(result.inserted_id); doc.pop("_id", None)
    return doc

@router.get("/{sid}")
async def get_subject(sid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    doc = await load_subject(sid, db, {"files.data": 0})
    require_read(doc, username)
    return fmt(doc)

@router.put("/{sid}")
async def update_subject(sid: str, body: SubjectCreate, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("is_shared") and not user.get("is_admin"):
        raise HTTPException(403, "Тільки адмін може робити предмет загальним")
    await db.subjects.update_one({"_id": doc["_id"]}, {"$set": changes})
    return fmt(await load_subject(sid, db, {"files.data": 0}))

@router.delete("/{sid}", status_code=204)
async def delete_subject(sid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    await db.subjects.delete_one({"_id": doc["_id"]})
    await db.user_progress.delete_many({"subject_id": sid})

@router.put("/{sid}/teacher")
async def set_teacher(sid: str, body: TeacherData, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    await db.subjects.update_one({"_id": doc["_id"]}, {"$set": {"teacher": body.model_dump()}})
    return fmt(await load_subject(sid, db, {"files.data": 0}))

@router.delete("/{sid}/teacher", status_code=204)
async def delete_teacher(sid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    await db.subjects.update_one({"_id": doc["_id"]}, {"$set": {"teacher": None}})

@router.post("/{sid}/assignments", status_code=201)
async def add_assignment(sid: str, body: AssignmentCreate, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    item = {**body.model_dump(), "id": str(uuid.uuid4()), "created_at": datetime.utcnow().isoformat()}
    await db.subjects.update_one({"_id": doc["_id"]}, {"$push": {"assignments": item}})
    return item

@router.put("/{sid}/assignments/{aid}")
async def update_assignment(sid: str, aid: str, body: AssignmentCreate, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    if not any(a["id"] == aid for a in doc.get("assignments", [])):
        raise HTTPException(404, "Assignment not found")
    update = {f"assignments.$.{k}": v for k, v in body.model_dump(exclude_unset=True).items()}
    if update:
        await db.subjects.update_one({"_id": doc["_id"], "assignments.id": aid}, {"$set": update})
    return {"message": "Updated"}

@router.delete("/{sid}/assignments/{aid}", status_code=204)
async def delete_assignment(sid: str, aid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_manage(doc, user)
    await db.subjects.update_one({"_id": doc["_id"]}, {"$pull": {"assignments": {"id": aid}}})
    await db.user_progress.delete_many({"subject_id": sid, "assignment_id": aid})

@router.post("/{sid}/notes", status_code=201)
async def add_note(sid: str, body: NoteCreate, username: str = Depends(get_current_username), db=Depends(get_db)):
    doc = await load_subject(sid, db, {"files.data": 0})
    require_read(doc, username)
    item = {**body.model_dump(), "id": str(uuid.uuid4()), "author": username, "created_at": datetime.utcnow().isoformat()}
    await db.subjects.update_one({"_id": doc["_id"]}, {"$push": {"notes": item}})
    return item

def find_note(doc, nid):
    note = next((n for n in doc.get("notes", []) if n["id"] == nid), None)
    if not note: raise HTTPException(404, "Note not found")
    return note

@router.put("/{sid}/notes/{nid}")
async def update_note(sid: str, nid: str, body: NoteCreate, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_author_or_manager(doc, user, find_note(doc, nid).get("author"))
    update = {f"notes.$.{k}": v for k, v in body.model_dump(exclude_unset=True).items()}
    if update:
        await db.subjects.update_one({"_id": doc["_id"], "notes.id": nid}, {"$set": update})
    return {"message": "Updated"}

@router.delete("/{sid}/notes/{nid}", status_code=204)
async def delete_note(sid: str, nid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    require_author_or_manager(doc, user, find_note(doc, nid).get("author"))
    await db.subjects.update_one({"_id": doc["_id"]}, {"$pull": {"notes": {"id": nid}}})

@router.post("/{sid}/files", status_code=201)
async def upload_file(sid: str, file: UploadFile = File(...), username: str = Depends(get_current_username), db=Depends(get_db)):
    doc = await load_subject(sid, db, {"files.data": 0})
    require_read(doc, username)
    content = await file.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "Файл завеликий: максимум 15 МБ")
    used = sum(f.get("size", 0) for f in doc.get("files", []))
    if used + len(content) > MAX_SUBJECT_FILES:
        raise HTTPException(413, f"Перевищено ліміт файлів предмету (15 МБ). Вільно: {max(0, MAX_SUBJECT_FILES - used) / 1048576:.1f} МБ")
    item = {"id": str(uuid.uuid4()), "filename": file.filename,
            "content_type": file.content_type or "application/octet-stream",
            "data": content, "size": len(content), "uploader": username,
            "uploaded_at": datetime.utcnow().isoformat()}
    try:
        await db.subjects.update_one({"_id": doc["_id"]}, {"$push": {"files": item}})
    except DocumentTooLarge:
        raise HTTPException(413, "Документ предмету перевищить ліміт MongoDB 16 МБ")
    return {"id": item["id"], "filename": file.filename, "size": len(content)}

@router.get("/{sid}/files/{fid}/download")
async def download_file(sid: str, fid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    doc = await load_subject(sid, db, {"files": 1, "is_shared": 1, "owner": 1})
    require_read(doc, username)
    f = next((f for f in doc.get("files", []) if f["id"] == fid), None)
    if not f: raise HTTPException(404, "File not found")
    # filename* дозволяє кирилицю в імені файлу (звичайний заголовок — лише latin-1)
    disposition = f"attachment; filename=\"file\"; filename*=UTF-8''{quote(f['filename'])}"
    return StreamingResponse(io.BytesIO(f["data"]), media_type=f["content_type"],
        headers={"Content-Disposition": disposition})

@router.delete("/{sid}/files/{fid}", status_code=204)
async def delete_file(sid: str, fid: str, username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await get_user(username, db)
    doc = await load_subject(sid, db, {"files.data": 0})
    f = next((f for f in doc.get("files", []) if f["id"] == fid), None)
    if not f: raise HTTPException(404, "File not found")
    require_author_or_manager(doc, user, f.get("uploader"))
    await db.subjects.update_one({"_id": doc["_id"]}, {"$pull": {"files": {"id": fid}}})
