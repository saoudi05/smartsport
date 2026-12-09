from sqlalchemy.orm import Session

from ..api.contents import content_query, to_out
from ..models import Content
from . import registry
from .base import Algorithm
from .data import load_dataset


def merged_params(algo: Algorithm, given: dict | None) -> dict:
    given = given or {}
    out = {}
    for p in algo.params:
        value = float(given.get(p.key, p.default))
        out[p.key] = min(max(value, p.min), p.max)
    return out


def recommend(db: Session, user_id: int | None, algorithm_id: str, limit: int, data: str,
              params: dict | None = None) -> dict:
    """Retourne les recommandations d'un utilisateur ; repli sur 'Populaires' si pas d'historique."""
    algo = registry.get(algorithm_id) or registry.ALGORITHMS[registry.DEFAULT_ACTIVE]
    ds = load_dataset(db, data)
    u = ds.uidx.get(user_id) if user_id is not None else None

    fallback, note = False, ""
    available, why = algo.available()
    scored = []
    if available:
        scored = algo.rank(ds, u, merged_params(algo, params), limit)
        if not scored and algo.needs_user:
            note = "Pas encore assez d'interactions pour toi : voici les contenus populaires."
    else:
        note = f"{algo.name} indisponible ({why}) : contenus populaires."
    if not scored:
        popular = registry.ALGORITHMS["popularity"]
        scored = popular.rank(ds, u, merged_params(popular, None), limit)
        fallback = algo.needs_user or not available

    ids = [ds.content_ids[s.idx] for s in scored]
    rows = db.execute(content_query().where(Content.id.in_(ids))).all() if ids else []
    by_id = {c.id: to_out(c, a, n) for c, a, n in rows}
    items = [{**by_id[cid].model_dump(), "score": round(s.score, 4), "reason": s.reason}
             for cid, s in zip(ids, scored) if cid in by_id]
    return {
        "algorithm": algo.id, "algorithm_name": algo.name if not fallback else f"{algo.name} (repli : populaires)",
        "reason": note, "fallback": fallback, "items": items,
        "data_source": data, "users_in_matrix": len(ds.user_ids),
    }