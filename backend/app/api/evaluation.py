"""Evaluation offline des moteurs (admin)."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import DATA_SOURCES, current_data_source, get_setting, set_setting
from ..deps import require_admin
from ..recsys import registry
from ..recsys.data import load_dataset
from ..recsys.evaluation import EvalConfig, evaluate

router = APIRouter(prefix="/admin/evaluation", tags=["admin-evaluation"],
                   dependencies=[Depends(require_admin)])


class RunIn(BaseModel):
    data: str | None = None
    k: int = Field(default=10, ge=1, le=30)
    threshold: float = Field(default=0.5, ge=0.1, le=1.0)
    max_users: int = Field(default=150, ge=10, le=400)
    seed: int = 42


@router.post("/run")
def run(body: RunIn, db: Session = Depends(get_db)):
    data = body.data or current_data_source(db)
    if data not in DATA_SOURCES:
        raise HTTPException(422, "data doit valoir real, synthetic ou all")
    algorithms = [a for a in registry.ALGORITHMS.values() if a.available()[0]]
    result = evaluate(load_dataset(db, data), algorithms,
                      EvalConfig(k=body.k, threshold=body.threshold, max_users=body.max_users, seed=body.seed))
    result["config"]["data"] = data
    result["ran_at"] = datetime.now(timezone.utc).isoformat()
    set_setting(db, "last_evaluation", result)
    return result


@router.get("/last")
def last(db: Session = Depends(get_db)):
    return get_setting(db, "last_evaluation", None)