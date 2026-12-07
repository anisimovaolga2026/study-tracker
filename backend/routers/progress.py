from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from database.mongo import get_db
from dependencies import get_current_username

router = APIRouter()

class ProgressSet(BaseModel):
    subject_id: str
    assignment_id: str
    status: str = "pending"
    grade: Optional[int] = None

@router.get("/")
async def get_my_progress(username: str = Depends(get_current_username), db=Depends(get_db)):
    docs = []
    async for doc in db.user_progress.find({"username": username}):
        doc["id"] = str(doc.pop("_id"))
        docs.append(doc)
    return docs

@router.put("/{subject_id}/{assignment_id}")
async def set_progress(subject_id: str, assignment_id: str, body: ProgressSet,
                       username: str = Depends(get_current_username), db=Depends(get_db)):
    await db.user_progress.update_one(
        {"username": username, "subject_id": subject_id, "assignment_id": assignment_id},
        {"$set": {"status": body.status, "grade": body.grade, "updated_at": datetime.utcnow()}},
        upsert=True)
    return {"message": "Progress saved"}
