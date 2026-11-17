"""Importe des exercices depuis free-exercise-db (licence tres permissive, domaine public).
Usage : python -m app.scripts.import_exercises [--per-sport 40]
"""
import argparse
import json
import random
import urllib.request

from sqlalchemy import select

from ..database import SessionLocal
from ..models import Content
from .common import get_category, get_tags

BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main"
DATA_URL = f"{BASE}/dist/exercises.json"
LEVELS = {"beginner": "beginner", "intermediate": "intermediate", "expert": "advanced"}


def classify(ex: dict) -> tuple[str, str]:
    """Retourne (sport, categorie)."""
    cat = ex.get("category")
    if cat == "stretching":
        return "Yoga", "Souplesse"
    if cat in ("plyometrics", "cardio"):
        return "Fitness", "Cardio"
    if cat == "strength" and ex.get("equipment") == "body only":
        return "Fitness", "Force"
    return "Musculation", "Force"


def run(per_sport: int, seed: int = 42) -> None:
    print("Telechargement de free-exercise-db ...")
    with urllib.request.urlopen(DATA_URL, timeout=60) as resp:
        exercises = json.load(resp)

    groups: dict[str, list[dict]] = {}
    for ex in exercises:
        groups.setdefault(classify(ex)[0], []).append(ex)

    rng = random.Random(seed)
    created = 0
    with SessionLocal() as db:
        for sport, items in groups.items():
            rng.shuffle(items)
            for ex in items[:per_sport]:
                exists = db.scalar(select(Content.id).where(
                    Content.source == "free-exercise-db", Content.external_id == ex["id"]))
                if exists:
                    continue
                _, cat_name = classify(ex)
                primary = ex.get("primaryMuscles", [])
                equipment = ex.get("equipment") or "none"
                steps = " ".join(ex.get("instructions", [])[:3])[:700]
                images = ex.get("images") or []
                db.add(Content(
                    type="exercise",
                    title=ex["name"][:255],
                    description=f"Exercise targeting {', '.join(primary)}. Equipment: {equipment}. {steps}",
                    sport=sport,
                    level=LEVELS.get(ex.get("level"), "beginner"),
                    duration_sec=0,  # inconnue pour un exercice
                    category=get_category(db, cat_name),
                    source="free-exercise-db",
                    external_id=ex["id"],
                    thumbnail_url=f"{BASE}/exercises/{images[0]}" if images else None,
                    language="en",
                    tags=get_tags(db, primary + [equipment, ex.get("category") or ""]),
                ))
                created += 1
        db.commit()
    print(f"Import OK : {created} exercices crees")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-sport", type=int, default=40)
    args = parser.parse_args()
    run(args.per_sport)