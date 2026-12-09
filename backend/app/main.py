from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from .api import admin, analytics, auth, contents, engagement, events, imports, recsys
from .database import get_db

app = FastAPI(title="SmartSport API", version="0.6.0")

# Angular en dev tourne sur le port 4200
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4200"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(contents.router)
app.include_router(engagement.router)
app.include_router(events.router)
app.include_router(recsys.router)
app.include_router(recsys.admin)
app.include_router(analytics.router)
app.include_router(imports.router)
app.include_router(admin.router)


@app.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}