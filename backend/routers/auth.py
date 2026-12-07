from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime
from database.mongo import get_db
from utils.auth import get_password_hash, verify_password, create_access_token
from dependencies import get_current_username

router = APIRouter()

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    full_name: Optional[str] = None
    password: str

class LoginRequest(BaseModel):
    username: str
    password: str

@router.post("/register", status_code=201)
async def register(data: UserCreate, db=Depends(get_db)):
    if await db.users.find_one({"username": data.username}):
        raise HTTPException(400, "Username already taken")
    if await db.users.find_one({"email": data.email}):
        raise HTTPException(400, "Email already registered")
    is_first = await db.users.count_documents({}) == 0
    user = {"username": data.username, "email": data.email, "full_name": data.full_name,
            "hashed_password": get_password_hash(data.password), "is_admin": is_first, "created_at": datetime.utcnow()}
    await db.users.insert_one(user)
    return {"username": data.username, "email": data.email, "full_name": data.full_name, "is_admin": is_first}

@router.post("/login")
async def login(data: LoginRequest, db=Depends(get_db)):
    user = await db.users.find_one({"username": data.username})
    if not user or not verify_password(data.password, user["hashed_password"]):
        raise HTTPException(401, "Incorrect username or password")
    return {"access_token": create_access_token({"sub": user["username"]}), "token_type": "bearer"}

@router.get("/me")
async def me(username: str = Depends(get_current_username), db=Depends(get_db)):
    user = await db.users.find_one({"username": username})
    if not user: raise HTTPException(404, "Not found")
    return {"username": user["username"], "email": user["email"], "full_name": user.get("full_name"), "is_admin": user.get("is_admin", False)}
