from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config import settings
from database.mongo import connect, disconnect
from routers import auth, subjects, progress

@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect()
    yield
    await disconnect()

app = FastAPI(title="StudyTracker V2 — MongoDB", version="2.1.0", lifespan=lifespan)

app.add_middleware(CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

app.include_router(auth.router,     prefix="/api/auth",     tags=["Auth"])
app.include_router(subjects.router, prefix="/api/subjects", tags=["Subjects"])
app.include_router(progress.router, prefix="/api/progress", tags=["Progress"])

@app.get("/")
def root():
    return {"version": "V2", "db": "MongoDB", "docs": "/docs"}
