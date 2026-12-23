"""Segmentation K-Means des utilisateurs (admin)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import DATA_SOURCES, current_data_source
from ..deps import require_admin
from ..recsys.data import load_dataset
from ..recsys.segments import segment

router = APIRouter(prefix="/admin/segments", tags=["admin-segments"], dependencies=[Depends(require_admin)])


@router.get("")
def get_segments(data: str | None = None, k: int | None = Query(None, ge=2, le=8),
                 db: Session = Depends(get_db)):
    """k absent : choisi automatiquement par le score de silhouette."""
    data = data or current_data_source(db)
    if data not in DATA_SOURCES:
        raise HTTPException(422, "data doit valoir real, synthetic ou all")
    return {"data_source": data, **segment(load_dataset(db, data), k)}