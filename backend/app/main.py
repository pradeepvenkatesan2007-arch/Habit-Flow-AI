import importlib
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - ensures all ORM tables are registered with Base
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine, get_db
from app.routers import admin, auth, notifications, profile
from app.seed import run_startup_seed


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        run_startup_seed(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="One Person. One Personalized Schedule. Better Habits. A Better Life.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Core routers
app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(notifications.router)
app.include_router(admin.router)

# Feature routers (mounted dynamically when present)
for _feature_mod_name in ("schedules", "habits", "tasks", "ai", "analytics", "wellness"):
    try:
        _mod = importlib.import_module(f"app.routers.{_feature_mod_name}")
        if hasattr(_mod, "router"):
            app.include_router(_mod.router)
    except ImportError:
        pass


@app.get("/api/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "ok" if db_ok else "error",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
    }
