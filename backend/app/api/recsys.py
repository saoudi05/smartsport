"""Recommandations pour l'utilisateur + pilotage du moteur par l'admin."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import (DATA_SOURCES, current_data_source, get_setting,
                          is_synthetic_email, set_setting)
from ..deps import get_current_user, require_admin
from ..models import Interaction, User
from ..recsys import registry
from ..recsys.service import recommend
from ..schemas import ContentOut

router = APIRouter(tags=["recommendations"])
admin = APIRouter(prefix="/admin", tags=["admin-recsys"], dependencies=[Depends(require_admin)])


class RecoItem(ContentOut):
    score: float
    reason: str


class RecoOut(BaseModel):
    algorithm: str
    algorithm_name: str
    reason: str
    fallback: bool
    items: list[RecoItem]
    data_source: str
    users_in_matrix: int


def active_algorithm(db: Session) -> str:
    value = get_setting(db, "active_algorithm", registry.DEFAULT_ACTIVE)
    return value if value in registry.ALGORITHMS else registry.DEFAULT_ACTIVE


@router.get("/recommendations", response_model=RecoOut)
def my_recommendations(limit: int = Query(8, ge=1, le=30), algorithm: str | None = None,
                       user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if algorithm is not None and user.role != "admin":
        raise HTTPException(403, "Seul l'admin choisit l'algorithme")
    return recommend(db, user.id, algorithm or active_algorithm(db), limit, current_data_source(db))


# ---------------- admin ----------------
def algorithm_info(algo, active: str) -> dict:
    ok, why = algo.available()
    return {
        "id": algo.id, "name": algo.name, "family": algo.family, "summary": algo.summary,
        "steps": algo.steps, "limits": algo.limits, "needs_user": algo.needs_user,
        "params": [p.__dict__ for p in algo.params],
        "available": ok, "unavailable_reason": why, "active": algo.id == active,
    }


@admin.get("/algorithms")
def list_algorithms(db: Session = Depends(get_db)):
    active = active_algorithm(db)
    return {"active": active, "data_source": current_data_source(db),
            "algorithms": [algorithm_info(a, active) for a in registry.ALGORITHMS.values()]}


class ActiveIn(BaseModel):
    algorithm: str


@admin.put("/algorithms/active")
def set_active(body: ActiveIn, db: Session = Depends(get_db)):
    algo = registry.get(body.algorithm)
    if algo is None:
        raise HTTPException(404, "Algorithme inconnu")
    ok, why = algo.available()
    if not ok:
        raise HTTPException(409, why)
    set_setting(db, "active_algorithm", algo.id)
    return {"active": algo.id}


@admin.get("/algorithms/{algorithm_id}/preview", response_model=RecoOut)
def preview(algorithm_id: str, user_id: int, limit: int = Query(8, ge=1, le=30),
            data: str | None = None, db: Session = Depends(get_db)):
    if registry.get(algorithm_id) is None:
        raise HTTPException(404, "Algorithme inconnu")
    if db.get(User, user_id) is None:
        raise HTTPException(404, "Utilisateur inconnu")
    if data is not None and data not in DATA_SOURCES:
        raise HTTPException(422, "data doit valoir real, synthetic ou all")
    return recommend(db, user_id, algorithm_id, limit, data or current_data_source(db))


class SettingsIn(BaseModel):
    data_source: str


@admin.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    return {"data_source": current_data_source(db), "active_algorithm": active_algorithm(db),
            "data_sources": list(DATA_SOURCES)}


@admin.put("/settings")
def put_settings(body: SettingsIn, db: Session = Depends(get_db)):
    if body.data_source not in DATA_SOURCES:
        raise HTTPException(422, "data_source doit valoir real, synthetic ou all")
    set_setting(db, "data_source", body.data_source)
    return {"data_source": body.data_source}


@admin.get("/users")
def list_users(q: str | None = None, data: str = "all", limit: int = Query(50, ge=1, le=200),
               db: Session = Depends(get_db)):
    """Utilisateurs avec leur nombre d'interactions (pour choisir qui previsualiser)."""
    counts = (select(Interaction.user_id, func.count().label("n")).group_by(Interaction.user_id).subquery())
    stmt = select(User, counts.c.n).outerjoin(counts, counts.c.user_id == User.id)
    if q:
        stmt = stmt.where(User.email.ilike(f"%{q}%") | User.name.ilike(f"%{q}%"))
    rows = db.execute(stmt.order_by(counts.c.n.desc().nulls_last(), User.id).limit(limit * 4)).all()
    out = []
    for user, n in rows:
        synthetic = is_synthetic_email(user.email)
        if (data == "real" and synthetic) or (data == "synthetic" and not synthetic):
            continue
        out.append({"id": user.id, "email": user.email, "name": user.name, "role": user.role,
                    "synthetic": synthetic, "interactions": n or 0})
    return out[:limit]