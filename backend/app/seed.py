"""Donnees de base : categories, tags et quelques contenus d'exemple.
Usage : python -m app.seed   (idempotent)
"""
from sqlalchemy import select

from .database import SessionLocal
from .models import Category, Content, Tag

CATEGORIES = ["Cardio", "Force", "Technique", "Souplesse", "Programme complet", "Nutrition"]
TAGS = ["sans materiel", "maison", "hiit", "abdos", "jambes", "dribble", "endurance",
        "etirements", "debutant", "perte de poids", "prise de masse", "5km"]

# (type, titre, description, sport, niveau, duree_min, categorie, tags)
CONTENTS = [
    ("video", "Full body sans materiel", "Seance complete pour travailler tout le corps a la maison, sans equipement.", "Fitness", "beginner", 20, "Cardio", ["sans materiel", "maison", "debutant"]),
    ("video", "Cardio HIIT 15 minutes", "Entrainement fractionne intense pour bruler des calories rapidement.", "Fitness", "intermediate", 15, "Cardio", ["hiit", "perte de poids", "maison"]),
    ("video", "Abdos express", "Routine courte et efficace pour renforcer les abdominaux.", "Fitness", "beginner", 10, "Force", ["abdos", "sans materiel", "debutant"]),
    ("program", "Programme Fitness debutant 4 semaines", "Programme progressif de 4 semaines pour debuter le fitness avec 3 seances par semaine.", "Fitness", "beginner", 120, "Programme complet", ["debutant", "perte de poids", "maison"]),
    ("video", "Seance jambes", "Squats, fentes et exercices de force pour developper le bas du corps.", "Musculation", "intermediate", 45, "Force", ["jambes", "prise de masse"]),
    ("video", "Developpe couche : technique", "Apprendre la bonne technique du developpe couche en securite.", "Musculation", "beginner", 12, "Technique", ["prise de masse", "debutant"]),
    ("program", "Prise de masse 8 semaines", "Programme de musculation pour gagner du muscle, avec progression de charges.", "Musculation", "advanced", 480, "Programme complet", ["prise de masse"]),
    ("video", "Dribbles et controle de balle", "Exercices de dribble et de controle pour ameliorer sa technique au football.", "Football", "beginner", 35, "Technique", ["dribble", "debutant"]),
    ("video", "Endurance et vitesse du footballeur", "Circuits de course et de vitesse adaptes aux joueurs de football.", "Football", "intermediate", 40, "Cardio", ["endurance", "hiit"]),
    ("program", "Du canape au 5 km", "Programme de course a pied progressif pour courir 5 km en 8 semaines.", "Running", "beginner", 240, "Programme complet", ["5km", "endurance", "debutant"]),
    ("video", "Fractionne pour coureurs", "Seance de fractionne pour progresser en vitesse et en endurance.", "Running", "advanced", 30, "Cardio", ["endurance", "hiit"]),
    ("video", "Etirements de recuperation", "Sequence d'etirements et de yoga doux pour recuperer apres l'effort.", "Yoga", "beginner", 15, "Souplesse", ["etirements", "debutant"]),
]


def run() -> None:
    with SessionLocal() as db:
        cats = {}
        for name in CATEGORIES:
            obj = db.scalar(select(Category).where(Category.name == name)) or Category(name=name)
            db.add(obj)
            cats[name] = obj
        tags = {}
        for name in TAGS:
            obj = db.scalar(select(Tag).where(Tag.name == name)) or Tag(name=name)
            db.add(obj)
            tags[name] = obj
        db.flush()

        created = 0
        for ctype, title, desc, sport, level, minutes, cat, tag_names in CONTENTS:
            if db.scalar(select(Content).where(Content.title == title)):
                continue
            db.add(Content(
                type=ctype, title=title, description=desc, sport=sport, level=level,
                duration_sec=minutes * 60, category=cats[cat], source="manual",
                tags=[tags[t] for t in tag_names],
            ))
            created += 1
        db.commit()
        print(f"Seed OK : {created} contenus crees")


if __name__ == "__main__":
    run()