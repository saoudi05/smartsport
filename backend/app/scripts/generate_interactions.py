"""Genere des utilisateurs et des interactions synthetiques a partir de profils (personas).
Usage :
  python -m app.scripts.generate_interactions --users 600
  python -m app.scripts.generate_interactions --users 600 --reset   # regenere tout
Les comptes generes : user<N>@synth-smartsport.com  /  mot de passe : password123
"""
import argparse
import csv
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import delete, insert, select

from ..database import SessionLocal
from ..models import Content, Favorite, Interaction, Rating, User, VideoProgress
from ..security import hash_password

DOMAIN = "@synth-smartsport.com"
# sports/levels = poids de preference (None = uniforme) ; items = (min, max) contenus vus ;
# engage = parametres Beta du % regarde (a eleve = regarde longtemps)
PERSONAS = {
    "fitness_debutant": dict(share=.22, sports={"Fitness": .65, "Yoga": .2, "Running": .15},
                             levels={"beginner": .75, "intermediate": .25}, items=(10, 35), engage=(5, 2)),
    "footballeur": dict(share=.18, sports={"Football": .8, "Fitness": .1, "Running": .1},
                        levels={"beginner": .4, "intermediate": .5, "advanced": .1}, items=(15, 40), engage=(5, 2)),
    "muscu": dict(share=.18, sports={"Musculation": .8, "Fitness": .2},
                  levels={"intermediate": .5, "advanced": .4, "beginner": .1}, items=(20, 50), engage=(6, 2)),
    "coureur": dict(share=.15, sports={"Running": .7, "Yoga": .15, "Fitness": .15},
                    levels={"beginner": .4, "intermediate": .4, "advanced": .2}, items=(12, 35), engage=(5, 2)),
    "occasionnel": dict(share=.15, sports=None, levels=None, items=(2, 8), engage=(1.5, 3)),
    "curieux": dict(share=.12, sports=None, levels=None, items=(8, 25), engage=(3, 3)),
}
NOISE = 0.12      # part d'interactions hors profil
DAYS = 75         # fenetre de temps


def pref(weights: dict | None, key: str) -> float:
    """Preference relative de 0 a 1 (poids / poids max)."""
    if weights is None:
        return 1.0
    return weights.get(key, 0.03) / max(weights.values())


def reset(db) -> None:
    ids = select(User.id).where(User.email.like(f"%{DOMAIN}"))
    for model in (Interaction, Favorite, Rating, VideoProgress):
        db.execute(delete(model).where(model.user_id.in_(ids)))
    db.execute(delete(User).where(User.email.like(f"%{DOMAIN}")))
    db.commit()


def run(n_users: int, seed: int, do_reset: bool) -> None:
    rng = random.Random(seed)
    with SessionLocal() as db:
        if do_reset:
            reset(db)
        elif db.scalar(select(User.id).where(User.email.like(f"%{DOMAIN}")).limit(1)):
            raise SystemExit("Des utilisateurs synthetiques existent deja. Utilise --reset pour regenerer.")

        contents = db.scalars(select(Content).where(Content.is_published.is_(True))).all()
        if len(contents) < 20:
            raise SystemExit("Pas assez de contenus : lance d'abord seed, import_exercises et import_youtube.")

        # popularite de type Zipf : quelques contenus tres populaires, longue traine
        order = list(range(len(contents)))
        rng.shuffle(order)
        popularity = {contents[i].id: 1 / (rank + 1) ** 0.7 for rank, i in enumerate(order)}

        # evite qu'un sport avec beaucoup de contenus (ex: exercices) ecrase les autres
        sport_count = {}
        for c in contents:
            sport_count[c.sport] = sport_count.get(c.sport, 0) + 1

        pw_hash = hash_password("password123")  # un seul hash pour tous (bcrypt est lent)
        names = list(PERSONAS)
        personas = rng.choices(names, weights=[PERSONAS[n]["share"] for n in names], k=n_users)

        users = []
        for i, pname in enumerate(personas, start=1):
            p = PERSONAS[pname]
            top = sorted(p["sports"], key=p["sports"].get, reverse=True)[:2] if p["sports"] else []
            level = max(p["levels"], key=p["levels"].get) if p["levels"] else None
            users.append(User(email=f"user{i}{DOMAIN}", password_hash=pw_hash, name=f"{pname} {i}",
                              role="user", level=level, preferred_sports=top))
        db.add_all(users)
        db.flush()

        now = datetime.now(timezone.utc)
        inter_rows, fav_rows, rating_rows, prog_rows, persona_rows = [], [], [], [], []

        for user, pname in zip(users, personas):
            p = PERSONAS[pname]
            aff = {c.id: pref(p["sports"], c.sport) * pref(p["levels"], c.level) for c in contents}
            k = min(rng.randint(*p["items"]), len(contents))
            # tirage pondere sans remise (Efraimidis-Spirakis)
            keys = {c.id: rng.random() ** (1 / (popularity[c.id] * (0.02 + aff[c.id]) / sport_count[c.sport]))
                    for c in contents}
            chosen = sorted(keys, key=keys.get, reverse=True)[:k]
            chosen_set = set(chosen)
            for idx, cid in enumerate(chosen):          # bruit : contenu hors profil
                if rng.random() < NOISE:
                    other = rng.choice(contents).id
                    if other not in chosen_set:
                        chosen_set.discard(cid)
                        chosen_set.add(other)
                        chosen[idx] = other
            by_id = {c.id: c for c in contents}
            persona_rows.append((user.id, user.email, pname, len(chosen)))

            for cid in chosen:
                c = by_id[cid]
                a = aff.get(cid, 0.03)
                t = now - timedelta(days=rng.uniform(0, DAYS), hours=rng.uniform(0, 12))
                percent = round(rng.betavariate(*p["engage"]) * 100, 1)
                inter_rows.append(dict(user_id=user.id, content_id=cid, type="click", value=0, watch_percent=0, created_at=t))
                if percent >= 8:
                    prog_rows.append(dict(user_id=user.id, content_id=cid,
                                          last_position_sec=int(c.duration_sec * percent / 100),
                                          percent=percent, updated_at=t + timedelta(minutes=5)))
                if percent >= 50:
                    inter_rows.append(dict(user_id=user.id, content_id=cid, type="view", value=0,
                                           watch_percent=percent, created_at=t + timedelta(minutes=5)))
                if percent >= 90:
                    inter_rows.append(dict(user_id=user.id, content_id=cid, type="complete", value=0,
                                           watch_percent=percent, created_at=t + timedelta(minutes=10)))
                if rng.random() < 0.03 + 0.45 * a * percent / 100:
                    fav_rows.append(dict(user_id=user.id, content_id=cid, created_at=t + timedelta(minutes=11)))
                    inter_rows.append(dict(user_id=user.id, content_id=cid, type="favorite", value=0,
                                           watch_percent=0, created_at=t + timedelta(minutes=11)))
                if rng.random() < (0.55 if percent >= 50 else 0.04):
                    stars = max(1, min(5, round(2.4 + 2.4 * a + rng.gauss(0, 0.7))))
                    rating_rows.append(dict(user_id=user.id, content_id=cid, stars=stars, created_at=t + timedelta(minutes=12)))
                    inter_rows.append(dict(user_id=user.id, content_id=cid, type="rating", value=stars,
                                           watch_percent=0, created_at=t + timedelta(minutes=12)))

        for model, rows in ((Interaction, inter_rows), (Favorite, fav_rows),
                            (Rating, rating_rows), (VideoProgress, prog_rows)):
            if rows:
                db.execute(insert(model), rows)
        db.commit()

    Path("data").mkdir(exist_ok=True)
    with open("data/synthetic_personas.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["user_id", "email", "persona", "n_contents"])
        w.writerows(persona_rows)
    print(f"OK : {n_users} utilisateurs, {len(inter_rows)} interactions, {len(fav_rows)} favoris, "
          f"{len(rating_rows)} notes, {len(prog_rows)} progressions")
    print("Verite terrain des profils : data/synthetic_personas.csv")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--users", type=int, default=600)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--reset", action="store_true")
    args = parser.parse_args()
    run(args.users, args.seed, args.reset)