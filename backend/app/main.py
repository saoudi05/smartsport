from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from .api import (admin, admin_accounts, admin_contents, analytics, auth, calibration, contents,
                  dashboard, engagement, evaluation, events, exports, imports, recsys, segments)
from .database import get_db

app = FastAPI(title="SmartSport API", version="0.12.0")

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
app.include_router(exports.router)
app.include_router(calibration.router)
app.include_router(evaluation.router)
app.include_router(segments.router)
app.include_router(dashboard.router)
app.include_router(admin_contents.router)
app.include_router(admin_accounts.router)
app.include_router(admin.router)


@app.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}