"""Importe des videos YouTube (metadonnees uniquement) via YouTube Data API v3.
Les videos restent sur YouTube : on les affiche avec le lecteur integre (embed).

Usage :
  python -m app.scripts.import_youtube --dry-run                 # affiche sans ecrire en base
  python -m app.scripts.import_youtube --mode short              # videos de 3 a 30 min
  python -m app.scripts.import_youtube --mode long --per-query 4 # videos de plus de 30 min (jusqu'a 90 min)
  python -m app.scripts.import_youtube --mode all
Chaque recherche coute 100 unites de quota (10 000 par jour et par cle).
"""
import argparse
import json
import re
import urllib.error
import urllib.parse
import urllib.request

from sqlalchemy import select

from ..config import settings
from ..database import SessionLocal
from ..models import Content
from .common import get_category, get_tags

API = "https://www.googleapis.com/youtube/v3"
LEVEL_TAG = {"beginner": "debutant", "intermediate": "intermediaire", "advanced": "avance"}

# (sport, niveau, categorie, langue, requete)  -> adapte-les a ton goût
QUERIES = [
    ("Fitness", "beginner", "Cardio", "en", "beginner full body workout no equipment"),
    ("Fitness", "beginner", "Cardio", "fr", "séance fitness débutant à la maison"),
    ("Fitness", "beginner", "Force", "en", "beginner abs workout 10 minutes"),
    ("Fitness", "intermediate", "Cardio", "en", "HIIT workout 20 minutes at home"),
    ("Fitness", "intermediate", "Force", "en", "intermediate bodyweight workout"),
    ("Fitness", "advanced", "Force", "en", "advanced calisthenics workout"),
    ("Musculation", "beginner", "Technique", "en", "how to squat properly beginner"),
    ("Musculation", "beginner", "Technique", "fr", "musculation débutant technique squat développé couché"),
    ("Musculation", "intermediate", "Force", "en", "push pull legs workout gym"),
    ("Musculation", "intermediate", "Force", "fr", "séance jambes musculation salle"),
    ("Musculation", "advanced", "Force", "en", "advanced hypertrophy training"),
    ("Football", "beginner", "Technique", "en", "football dribbling drills for beginners"),
    ("Football", "beginner", "Technique", "fr", "entraînement football dribbles débutant"),
    ("Football", "intermediate", "Technique", "en", "football passing and shooting drills"),
    ("Football", "intermediate", "Cardio", "en", "football fitness conditioning training"),
    ("Football", "advanced", "Technique", "en", "advanced football skills tutorial"),
    ("Running", "beginner", "Programme complet", "en", "couch to 5k running plan"),
    ("Running", "beginner", "Technique", "fr", "courir débutant conseils technique de course"),
    ("Running", "intermediate", "Cardio", "en", "interval running workout"),
    ("Running", "advanced", "Cardio", "en", "marathon training tips"),
    ("Yoga", "beginner", "Souplesse", "en", "yoga for beginners 20 minutes"),
    ("Yoga", "beginner", "Souplesse", "fr", "yoga débutant séance complète"),
    ("Yoga", "intermediate", "Souplesse", "en", "stretching routine for athletes"),
    ("Natation", "beginner", "Technique", "en", "swimming technique for beginners"),
    ("Natation", "intermediate", "Technique", "en", "freestyle swimming drills"),
    ("Natation", "advanced", "Cardio", "en", "swimming interval training workout"),
    ("Yoga", "advanced", "Souplesse", "en", "advanced yoga flow"),
]

# Videos longues (> 30 min) : seances completes, une par sport et par niveau
LONG_QUERIES = [
    ("Fitness", "beginner", "Cardio", "en", "full body workout for beginners 45 minutes"),
    ("Fitness", "intermediate", "Cardio", "en", "full body HIIT workout 40 minutes"),
    ("Fitness", "advanced", "Force", "en", "advanced full body workout 1 hour"),
    ("Musculation", "beginner", "Force", "en", "full gym workout for beginners 45 minutes"),
    ("Musculation", "intermediate", "Force", "en", "full body gym workout hypertrophy 1 hour"),
    ("Musculation", "advanced", "Force", "en", "advanced powerbuilding workout full session"),
    ("Football", "beginner", "Technique", "en", "football training session full 45 minutes"),
    ("Football", "intermediate", "Cardio", "en", "football fitness full training session"),
    ("Football", "advanced", "Technique", "en", "professional football training session full"),
    ("Running", "beginner", "Cardio", "en", "running workout for beginners 45 minutes follow along"),
    ("Running", "intermediate", "Cardio", "en", "treadmill interval workout 40 minutes"),
    ("Running", "advanced", "Cardio", "en", "marathon training treadmill long run workout"),
    ("Yoga", "beginner", "Souplesse", "en", "yoga for beginners full class 45 minutes"),
    ("Yoga", "intermediate", "Souplesse", "en", "yoga flow full class 1 hour"),
    ("Yoga", "advanced", "Souplesse", "en", "advanced vinyasa yoga full class"),
    ("Natation", "beginner", "Technique", "en", "learn to swim freestyle full lesson"),
    ("Natation", "intermediate", "Technique", "en", "swimming workout full session intermediate"),
    ("Natation", "advanced", "Cardio", "en", "advanced swim workout full session"),
]


def api_get(path: str, params: dict) -> dict:
    params = {**params, "key": settings.youtube_api_key}
    url = f"{API}/{path}?{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(url, timeout=30) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Erreur API YouTube {e.code} : {e.read().decode()[:400]}")


def parse_duration(iso: str) -> int:
    """'PT12M30S' -> 750 secondes."""
    m = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso or "")
    if not m:
        return 0
    h, mi, s = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + s


def search_ids(query: str, lang: str, bucket: str = "medium", max_results: int = 25) -> list[str]:
    """bucket : 'medium' (4 a 20 min) ou 'long' (plus de 20 min)."""
    data = api_get("search", {
        "part": "snippet", "type": "video", "q": query, "maxResults": max_results,
        "videoEmbeddable": "true", "videoDuration": bucket, "relevanceLanguage": lang,
        "safeSearch": "strict",
    })
    return [item["id"]["videoId"] for item in data.get("items", [])]


def video_details(ids: list[str]) -> list[dict]:
    if not ids:
        return []
    data = api_get("videos", {"part": "snippet,contentDetails,status,statistics", "id": ",".join(ids)})
    return data.get("items", [])


SHORT_RANGE = (180, 1799)      # 3 a 30 min
LONG_RANGE = (1800, 5400)      # 30 a 90 min


def is_valid(item: dict, bounds: tuple[int, int]) -> bool:
    duration = parse_duration(item["contentDetails"].get("duration", ""))
    status = item.get("status", {})
    return (status.get("embeddable") is True and status.get("privacyStatus") == "public"
            and bounds[0] <= duration <= bounds[1])


def run(per_query: int, dry_run: bool, mode: str) -> None:
    if not settings.youtube_api_key:
        raise SystemExit("Renseigne YOUTUBE_API_KEY dans .env (voir les etapes Google Cloud)")
    plan = []
    if mode in ("short", "all"):
        plan += [(q, "medium", SHORT_RANGE) for q in QUERIES]
    if mode in ("long", "all"):
        plan += [(q, "long", LONG_RANGE) for q in LONG_QUERIES]
    created = 0
    with SessionLocal() as db:
        for (sport, level, cat_name, lang, query), bucket, bounds in plan:
            items = [i for i in video_details(search_ids(query, lang, bucket)) if is_valid(i, bounds)]
            items.sort(key=lambda i: int(i.get("statistics", {}).get("viewCount", 0)), reverse=True)
            kept = 0
            for item in items:
                if kept >= per_query:
                    break
                vid = item["id"]
                if db.scalar(select(Content.id).where(Content.source == "youtube", Content.external_id == vid)):
                    continue
                snip = item["snippet"]
                title = snip["title"][:255]
                minutes = parse_duration(item["contentDetails"]["duration"]) // 60
                print(f"[{sport}/{level}] {title}  ({vid}, {minutes} min)")
                kept += 1
                if dry_run:
                    continue
                thumbs = snip.get("thumbnails", {})
                thumb = (thumbs.get("high") or thumbs.get("medium") or thumbs.get("default") or {}).get("url")
                db.add(Content(
                    type="video", title=title, description=snip.get("description", "")[:1000],
                    sport=sport, level=level, category=get_category(db, cat_name),
                    duration_sec=parse_duration(item["contentDetails"]["duration"]),
                    source="youtube", external_id=vid,
                    video_url=f"https://www.youtube.com/watch?v={vid}", thumbnail_url=thumb,
                    language=lang,
                    tags=get_tags(db, snip.get("tags", [])[:6] + [sport, LEVEL_TAG[level]]),
                ))
                created += 1
            if not dry_run:
                db.commit()
    print(f"Termine : {created} videos ajoutees" + (" (dry-run : rien ecrit)" if dry_run else ""))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-query", type=int, default=8)
    parser.add_argument("--mode", choices=["short", "long", "all"], default="all")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    run(args.per_query, args.dry_run, args.mode)