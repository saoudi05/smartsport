"""Cree des articles, des programmes et des exercices ecrits pour SmartSport, de facon que
chaque combinaison type x sport x niveau existe (les filtres ne tombent jamais sur du vide).

Usage :
  python -m app.scripts.seed_content            # ajoute ce qui manque (idempotent)
  python -m app.scripts.seed_content --report   # affiche seulement le tableau de couverture
"""
import argparse

from sqlalchemy import func, select, update

from ..database import SessionLocal
from ..models import Content
from .common import get_category, get_tags

LEVELS = ["beginner", "intermediate", "advanced"]
LEVEL_FR = {"beginner": "débutant", "intermediate": "intermédiaire", "advanced": "avancé"}
LEVEL_TAG = {"beginner": "debutant", "intermediate": "intermediaire", "advanced": "avance"}
CATEGORY = {"Fitness": "Cardio", "Musculation": "Force", "Football": "Technique",
            "Running": "Cardio", "Yoga": "Souplesse", "Natation": "Technique"}

# (nom, comment faire, dose, minutes)
SPORTS: dict[str, dict] = {
    "Fitness": {
        "goal": "gagner en énergie, en force et en endurance sans matériel",
        "warmup": "5 minutes de mobilité des épaules et des hanches, puis 20 sauts légers",
        "recovery": "étirements doux des jambes et du dos, hydratation et une nuit de sommeil complète",
        "drills": {
            "beginner": [
                ("Squats au poids du corps", "Pieds à largeur d'épaules, descends comme pour t'asseoir sur une chaise en gardant le dos droit et les talons au sol.", "3 séries de 10", 6),
                ("Pompes sur les genoux", "Mains sous les épaules, corps aligné de la tête aux genoux, descends la poitrine près du sol puis pousse.", "3 séries de 6 à 8", 6),
                ("Planche sur les avant-bras", "Coudes sous les épaules, abdominaux serrés, bassin dans l'axe du dos sans se creuser.", "3 fois 20 secondes", 5),
            ],
            "intermediate": [
                ("Burpees sans saut", "Descends en appui, recule les pieds, fais une pompe, ramène les pieds et lève-toi.", "4 séries de 8", 10),
                ("Fentes marchées", "Avance d'un grand pas, genou arrière près du sol, genou avant au-dessus de la cheville.", "3 séries de 12 par jambe", 10),
                ("Mountain climbers", "En position de planche haute, ramène les genoux vers la poitrine en alternance à bon rythme.", "4 fois 30 secondes", 8),
            ],
            "advanced": [
                ("Pompes explosives", "Descends de façon contrôlée puis pousse assez fort pour décoller les mains du sol.", "5 séries de 6", 12),
                ("Pistol squat assisté", "Squat sur une jambe en te tenant à un support, jambe libre tendue devant toi.", "4 séries de 5 par jambe", 14),
                ("Burpees avec pompe et saut", "Enchaîne appui, pompe complète, retour des pieds et saut vertical bras tendus.", "5 séries de 10", 15),
            ],
        },
        "mistakes": [
            ("Négliger l'échauffement", "Prends 5 minutes pour mobiliser les articulations avant la première série."),
            ("Faire trop vite des répétitions bâclées", "Ralentis la descente : une répétition propre vaut mieux que deux approximatives."),
            ("S'entraîner tous les jours sans repos", "Alterne séances intenses et jours de récupération pour que le corps progresse."),
            ("Sauter la respiration", "Expire pendant l'effort, inspire pendant le retour."),
        ],
    },
    "Musculation": {
        "goal": "développer la force et le volume musculaire de façon durable",
        "warmup": "5 minutes de rameur ou de vélo, puis deux séries légères du premier exercice",
        "recovery": "7 à 9 heures de sommeil, des protéines à chaque repas et un jour de repos entre deux séances sur les mêmes muscles",
        "drills": {
            "beginner": [
                ("Squat goblet", "Tiens un haltère contre la poitrine, descends en gardant le torse haut et les genoux dans l'axe des pieds.", "3 séries de 10", 8),
                ("Développé couché à la barre à vide", "Omoplates serrées, descends la barre au milieu de la poitrine puis pousse sans décoller le dos.", "3 séries de 8", 8),
                ("Rowing haltère à un bras", "Une main et un genou sur le banc, tire le coude vers la hanche en gardant le dos plat.", "3 séries de 10 par bras", 8),
            ],
            "intermediate": [
                ("Soulevé de terre roumain", "Hanches en arrière, jambes presque tendues, barre contre les cuisses, dos neutre.", "4 séries de 8", 12),
                ("Développé militaire", "Debout, abdominaux gainés, pousse la barre au-dessus de la tête sans cambrer.", "4 séries de 8", 12),
                ("Tractions assistées", "Tire la poitrine vers la barre en contrôlant la descente.", "4 séries de 6", 10),
            ],
            "advanced": [
                ("Squat arrière lourd", "Barre sur les trapèzes, descends sous la parallèle en gardant la tension abdominale.", "5 séries de 5", 18),
                ("Soulevé de terre conventionnel", "Barre près des tibias, dos gainé, pousse le sol avec les jambes puis verrouille les hanches.", "5 séries de 3 à 5", 18),
                ("Dips lestés", "Penche légèrement le buste, descends jusqu'à 90 degrés aux coudes puis pousse fort.", "4 séries de 6", 12),
            ],
        },
        "mistakes": [
            ("Charger trop lourd trop vite", "Augmente la charge seulement quand toutes les répétitions sont propres."),
            ("Ne pas suivre sa progression", "Note tes charges et tes répétitions pour surcharger progressivement."),
            ("Arrondir le dos au soulevé", "Garde le dos neutre et la barre collée aux jambes."),
            ("Ne travailler que les muscles qu'on voit", "Équilibre poussée, tirage et jambes dans la semaine."),
        ],
    },
    "Football": {
        "goal": "améliorer la technique, la lecture du jeu et l'endurance de match",
        "warmup": "5 minutes de trot et de mobilité, puis des passes courtes à deux touches",
        "recovery": "retour au calme au trot, étirements des ischio-jambiers et des adducteurs, repas riche en glucides après l'effort",
        "drills": {
            "beginner": [
                ("Conduite de balle en slalom", "Dribble entre des plots avec l'intérieur puis l'extérieur du pied, tête levée dès que possible.", "6 allers-retours", 8),
                ("Passes contre un mur", "À 5 mètres du mur, passe de l'intérieur du pied et contrôle de la balle au retour, alternant les deux pieds.", "3 séries de 20 passes", 8),
                ("Jonglerie du pied fort", "Fais des touches douces sur le cou-de-pied pour garder le ballon en l'air le plus longtemps possible.", "10 minutes", 10),
            ],
            "intermediate": [
                ("Un contre un avec feintes", "Face à un défenseur, enchaîne un crochet ou un passement de jambes puis accélère.", "10 duels", 12),
                ("Frappe enroulée", "Place le pied d'appui à côté du ballon et frappe avec l'intérieur du cou-de-pied vers le second poteau.", "3 séries de 8", 12),
                ("Passes en triangle en mouvement", "Trois joueurs se passent le ballon en se déplaçant après chaque passe, deux touches maximum.", "5 minutes", 10),
            ],
            "advanced": [
                ("Enchaînement feinte puis frappe", "Reçois dos au jeu, pivote, feinte puis conclus en une touche sous pression.", "4 séries de 6", 15),
                ("Pressing et transitions", "Après une perte de balle, presse pendant 6 secondes puis repars en contre-attaque rapide.", "6 séquences de 3 minutes", 20),
                ("Coups de pied arrêtés précis", "Travaille corners et coups francs avec une cible précise dans la surface.", "20 tirs", 15),
            ],
        },
        "mistakes": [
            ("Regarder toujours le ballon", "Lève la tête entre deux touches pour repérer ses partenaires et l'espace."),
            ("Ne travailler que son bon pied", "Consacre une séance par semaine au mauvais pied."),
            ("Courir sans variation de rythme", "Alterne sprints, trot et marche comme dans un vrai match."),
            ("Oublier la préparation physique", "Ajoute du gainage et des sprints courts pour tenir 90 minutes."),
        ],
    },
    "Running": {
        "goal": "courir plus longtemps et plus vite sans se blesser",
        "warmup": "10 minutes de footing très lent, puis 3 accélérations progressives de 80 mètres",
        "recovery": "marche de retour au calme, hydratation, étirements des mollets et des quadriceps, et un jour de repos après les sorties dures",
        "drills": {
            "beginner": [
                ("Alternance marche et course", "Cours 1 minute à allure facile puis marche 2 minutes, et répète en allongeant peu à peu la course.", "8 cycles", 24),
                ("Gammes de course", "Montées de genoux, talons-fesses et pas chassés pour installer une foulée économique.", "3 fois 20 mètres chacune", 8),
                ("Footing lent en aisance respiratoire", "Cours à une allure où tu peux encore parler normalement.", "25 minutes", 25),
            ],
            "intermediate": [
                ("Fractionné 8 fois 400 mètres", "Cours chaque 400 mètres à allure soutenue avec 1 minute 30 de trot de récupération.", "8 répétitions", 35),
                ("Sortie tempo", "Après l'échauffement, tiens une allure confortablement difficile pendant 20 minutes.", "20 minutes", 40),
                ("Côtes courtes", "Monte 45 secondes à bonne intensité, redescends en marchant, répète.", "6 répétitions", 30),
            ],
            "advanced": [
                ("Fractionné 5 fois 1000 mètres", "Chaque kilomètre à allure 10 km avec 2 minutes de récupération trottée.", "5 répétitions", 45),
                ("Sortie longue progressive", "Termine les 20 dernières minutes plus vite que le début, sans forcer.", "1 h 30", 90),
                ("VMA 30/30", "Alterne 30 secondes rapides et 30 secondes lentes sans jamais t'arrêter.", "2 blocs de 10 répétitions", 40),
            ],
        },
        "mistakes": [
            ("Partir trop vite", "Les premiers kilomètres doivent paraître trop faciles."),
            ("Augmenter le volume trop brutalement", "Ne dépasse pas 10 % de kilomètres en plus d'une semaine à l'autre."),
            ("Courir toujours à la même allure", "Mélange footings lents, tempo et fractionné."),
            ("Négliger les chaussures et le renforcement", "Change de paires régulièrement et ajoute du gainage deux fois par semaine."),
        ],
    },
    "Yoga": {
        "goal": "gagner en souplesse, en équilibre et en calme mental",
        "warmup": "quelques minutes de respiration profonde et de rotations douces du cou, des épaules et du bassin",
        "recovery": "posture de l'enfant, torsion allongée et cinq minutes de respiration lente en position de repos",
        "drills": {
            "beginner": [
                ("Salutation au soleil simplifiée", "Enchaîne montagne, flexion avant, planche, chien tête en bas puis reviens, une respiration par mouvement.", "5 cycles", 10),
                ("Chat-vache et posture de l'enfant", "À quatre pattes, arrondis puis creuse le dos, termine assis sur les talons bras tendus devant toi.", "2 minutes", 6),
                ("Respiration abdominale", "Allonge-toi, une main sur le ventre, inspire par le nez en gonflant le ventre puis expire lentement.", "5 minutes", 5),
            ],
            "intermediate": [
                ("Guerrier I, II et III", "Enchaîne les trois guerriers de chaque côté en ancrant le pied arrière et en gardant le bassin stable.", "5 respirations par posture", 15),
                ("Chien tête en bas et planche", "Alterne les deux postures en poussant le sol avec les mains et en allongeant le dos.", "8 enchaînements", 10),
                ("Torsions assises", "Assis, grandis la colonne puis tourne le buste à chaque expiration sans forcer.", "1 minute de chaque côté", 6),
            ],
            "advanced": [
                ("Posture du corbeau", "Pose les genoux sur les triceps, bascule le poids vers l'avant et décolle les pieds.", "5 essais de 10 secondes", 12),
                ("Chaturanga contrôlé", "Descends de la planche en gardant les coudes près du corps jusqu'à 90 degrés.", "4 séries de 5", 10),
                ("Préparation à l'équilibre sur la tête", "Avant-bras au sol, monte les hanches puis les genoux contre la poitrine.", "6 essais", 12),
            ],
        },
        "mistakes": [
            ("Chercher à aller trop loin dans la posture", "Reste dans l'étirement sans douleur et respire."),
            ("Bloquer sa respiration", "Une respiration fluide par le nez guide chaque mouvement."),
            ("Comparer sa souplesse à celle des autres", "Ton corps a ses propres limites : progresse par rapport à toi."),
            ("Pratiquer sans régularité", "Dix minutes tous les jours valent mieux qu'une heure par mois."),
        ],
    },
    "Natation": {
        "goal": "nager plus efficacement, plus longtemps et avec moins de fatigue",
        "warmup": "200 mètres souples en alternant crawl et dos, puis 4 fois 25 mètres progressifs",
        "recovery": "100 mètres de retour au calme en dos, étirements des épaules et du dos, collation riche en glucides",
        "drills": {
            "beginner": [
                ("Battements de jambes avec planche", "Tiens la planche bras tendus et bats des jambes depuis les hanches, chevilles souples.", "6 fois 25 mètres", 10),
                ("Respiration latérale", "Expire dans l'eau et tourne la tête de côté pour inspirer sans lever le menton.", "6 fois 25 mètres", 10),
                ("Glisse sur le ventre", "Pousse sur le mur, bras tendus devant, corps aligné, et glisse le plus loin possible.", "10 répétitions", 6),
            ],
            "intermediate": [
                ("Crawl 8 fois 50 mètres", "Nage à allure régulière avec 20 secondes de récupération entre chaque 50.", "8 répétitions", 20),
                ("Éducatif du rattrapé", "Une main attend l'autre devant avant de tirer, pour allonger la glisse.", "4 fois 50 mètres", 10),
                ("Coulée et virage culbute", "Pousse fort sur le mur en position profilée puis enchaîne la nage sans respirer pendant 3 mouvements.", "10 virages", 10),
            ],
            "advanced": [
                ("10 fois 100 mètres au seuil", "Nage chaque 100 mètres à allure soutenue avec 15 secondes de repos.", "10 répétitions", 30),
                ("Pull-buoy bras 6 fois 200 mètres", "Place le pull-buoy entre les cuisses pour isoler la traction des bras.", "6 répétitions", 30),
                ("Départ plongé et 25 mètres maximum", "Plonge, coulée courte, puis sprint complet jusqu'au mur.", "8 répétitions", 12),
            ],
        },
        "mistakes": [
            ("Lever la tête pour respirer", "Garde la tête dans l'axe et tourne seulement la bouche hors de l'eau."),
            ("Nager uniquement avec les bras", "Les battements de jambes viennent des hanches et stabilisent le corps."),
            ("Retenir son souffle sous l'eau", "Expire en continu par le nez et la bouche."),
            ("Négliger la glisse", "Allonge chaque mouvement avant de tirer pour dépenser moins d'énergie."),
        ],
    },
}

SESSIONS = {"beginner": (4, 3, 25), "intermediate": (6, 4, 40), "advanced": (8, 4, 55)}  # semaines, seances/sem, minutes
PHASES = ["prise de repères", "montée en charge", "consolidation", "intensité", "volume", "affûtage", "pic de forme", "bilan"]
DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
DAY_PLAN = {3: [0, 2, 4], 4: [0, 1, 3, 5]}


def drill_lines(sport: str, level: str) -> str:
    return "\n".join(f"• {n} : {how} ({dose}.)" for n, how, dose, _ in SPORTS[sport]["drills"][level])


def article_guide(sport: str, level: str) -> tuple[str, str, int]:
    d = SPORTS[sport]
    lvl = LEVEL_FR[level]
    text = (
        f"Objectif : {d['goal']}. Ce guide s'adresse aux pratiquants de niveau {lvl}.\n\n"
        f"Avant de commencer\nPrévois {d['warmup']}. Cette étape prépare les articulations, réveille le système nerveux et limite les blessures.\n\n"
        f"Les exercices clés en {sport.lower()}\n{drill_lines(sport, level)}\n\n"
        f"Comment progresser\nCommence avec la dose indiquée, puis ajoute une répétition ou quelques secondes par semaine. "
        f"Quand une séance paraît facile deux fois de suite, passe à la variante suivante. Note tes séances pour mesurer tes progrès.\n\n"
        f"Récupération\nAprès l'effort : {d['recovery']}."
    )
    return f"{sport} niveau {lvl} : le guide pour progresser", text, len(text.split())


def article_mistakes(sport: str, level: str) -> tuple[str, str, int]:
    d = SPORTS[sport]
    lvl = LEVEL_FR[level]
    shift = LEVELS.index(level)
    chosen = (d["mistakes"] * 2)[shift: shift + 3]
    body = "\n\n".join(f"{i}. {m}\n{fix}" for i, (m, fix) in enumerate(chosen, 1))
    text = (
        f"Les erreurs les plus fréquentes en {sport.lower()} chez les pratiquants de niveau {lvl} sont simples à corriger.\n\n{body}\n\n"
        f"Pour t'entraîner sans te blesser, commence toujours par {d['warmup']} et termine par un retour au calme."
    )
    return f"{sport} : 3 erreurs à éviter ({LEVEL_FR[level]})", text, len(text.split())


def article_recovery(sport: str) -> tuple[str, str, int]:
    d = SPORTS[sport]
    text = (
        f"La progression en {sport.lower()} se fait pendant la récupération, pas seulement pendant l'effort.\n\n"
        f"Après la séance\nPrévois {d['recovery']}.\n\n"
        f"Prévenir les blessures\nÉchauffe-toi toujours : {d['warmup']}. Augmente la charge d'entraînement progressivement et écoute les signaux d'alerte : douleur vive, gêne qui persiste plus de deux jours, fatigue inhabituelle.\n\n"
        f"Quand consulter\nSi une douleur dure, revient à chaque séance ou t'empêche de bouger normalement, demande l'avis d'un professionnel de santé avant de reprendre."
    )
    return f"Récupération et prévention des blessures en {sport.lower()}", text, len(text.split())


def article_dossier(sport: str) -> tuple[str, str, int]:
    d = SPORTS[sport]
    parts = [f"Ce dossier complet te guide en {sport.lower()}, de tes premières séances jusqu'au niveau avancé. Objectif : {d['goal']}.\n\n"
             f"Échauffement commun à tous les niveaux\n{d['warmup']}.\n"]
    for level in LEVELS:
        parts.append(f"\nNiveau {LEVEL_FR[level]}\n{drill_lines(sport, level)}\n")
        parts.append(f"Ce qu'il faut viser : maîtriser la technique de ces exercices avant d'augmenter la difficulté, "
                     f"puis passer au niveau suivant quand chaque série est réalisée proprement et avec de la marge.\n")
    parts.append("\nErreurs classiques\n" + "\n".join(f"• {m} — {fix}" for m, fix in d["mistakes"]) + "\n")
    parts.append(f"\nRécupération\nAprès chaque séance : {d['recovery']}. " + "Planifie au moins un jour de repos complet par semaine. " * 2)
    text = "".join(parts)
    return f"Dossier complet {sport} : de zéro à confirmé", text, len(text.split())


def program(sport: str, level: str) -> tuple[str, str, int]:
    d = SPORTS[sport]
    weeks, per_week, minutes = SESSIONS[level]
    drills = d["drills"][level]
    days = [DAYS[i] for i in DAY_PLAN[per_week]]
    lines = [f"Programme de {weeks} semaines en {sport.lower()}, niveau {LEVEL_FR[level]}.",
             f"Objectif : {d['goal']}.",
             f"Rythme : {per_week} séances par semaine, environ {minutes} minutes chacune ({', '.join(days)}).",
             f"Avant chaque séance : {d['warmup']}.", ""]
    for w in range(1, weeks + 1):
        deload = w == weeks and weeks >= 6 or (w == 4 and weeks == 8)
        phase = "semaine allégée" if deload else PHASES[(w - 1) % len(PHASES)]
        lines.append(f"Semaine {w} — {phase}")
        for s in range(per_week):
            name, how, dose, _ = drills[(w + s) % len(drills)]
            second = drills[(w + s + 1) % len(drills)][0]
            bonus = "" if (deload or w == 1) else f" Volume : +{(w - 1) * 5} % par rapport à la semaine 1."
            lines.append(f"• {days[s].capitalize()} : {name} ({dose}), puis {second.lower()}.{bonus}")
        lines.append("")
    lines.append(f"Après chaque semaine : {d['recovery']}.")
    text = "\n".join(lines)
    return f"{sport} : programme {weeks} semaines ({LEVEL_FR[level]})", text, minutes * 60


def build() -> list[dict]:
    items = []
    for sport in SPORTS:
        cat = CATEGORY[sport]
        for level in LEVELS:
            tags = [sport, LEVEL_TAG[level]]
            for kind, fn in (("guide", article_guide), ("erreurs", article_mistakes)):
                title, text, words = fn(sport, level)
                items.append(dict(type="article", title=title, description=text, sport=sport, level=level,
                                  duration_sec=max(180, round(words / 150) * 60), category=cat,
                                  slug=f"article-{kind}-{sport}-{level}".lower(), tags=tags + ["article", kind]))
            title, text, secs = program(sport, level)
            items.append(dict(type="program", title=title, description=text, sport=sport, level=level,
                              duration_sec=secs, category="Programme complet",
                              slug=f"programme-{sport}-{level}".lower(), tags=tags + ["programme"]))
            for i, (name, how, dose, minutes) in enumerate(SPORTS[sport]["drills"][level]):
                items.append(dict(type="exercise", title=f"{name} ({sport.lower()})",
                                  description=f"{how} Dose conseillée : {dose}. Niveau {LEVEL_FR[level]}.",
                                  sport=sport, level=level, duration_sec=minutes * 60, category=cat,
                                  slug=f"exercice-{sport}-{level}-{i}".lower(), tags=tags + ["exercice"]))
        title, text, words = article_recovery(sport)
        items.append(dict(type="article", title=title, description=text, sport=sport, level="beginner",
                          duration_sec=max(180, round(words / 150) * 60), category=cat,
                          slug=f"article-recuperation-{sport}".lower(), tags=[sport, "recuperation", "article"]))
        title, text, words = article_dossier(sport)
        items.append(dict(type="article", title=title, description=text, sport=sport, level="intermediate",
                          duration_sec=max(180, round(words / 150) * 60), category=cat,
                          slug=f"article-dossier-{sport}".lower(), tags=[sport, "dossier", "article"]))
    return items


def report(db) -> None:
    print("\nCouverture (nombre de contenus) :")
    rows = db.execute(select(Content.type, Content.sport, func.count()).where(Content.is_published.is_(True))
                      .group_by(Content.type, Content.sport)).all()
    table = {(t, s): n for t, s, n in rows}
    types = ["video", "exercise", "program", "article"]
    print(f"{'sport':<12}" + "".join(f"{t:>10}" for t in types))
    for sport in SPORTS:
        print(f"{sport:<12}" + "".join(f"{table.get((t, sport), 0):>10}" for t in types))
    print("\nPar durée :")
    buckets = {"< 10 min": (0, 600), "10-30 min": (600, 1800), "> 30 min": (1800, 10 ** 9)}
    print(f"{'':<12}" + "".join(f"{b:>12}" for b in buckets))
    for t in types:
        counts = []
        for lo, hi in buckets.values():
            counts.append(db.scalar(select(func.count()).where(Content.type == t, Content.is_published.is_(True),
                                                               Content.duration_sec >= lo, Content.duration_sec < hi)))
        print(f"{t:<12}" + "".join(f"{c:>12}" for c in counts))
        if t == "video" and counts[2] == 0:
            print("  -> aucune vidéo > 30 min : lance  python -m app.scripts.import_youtube --mode long")


def run(report_only: bool) -> None:
    with SessionLocal() as db:
        if not report_only:
            created = 0
            for it in build():
                if db.scalar(select(Content.id).where(Content.source == "editorial", Content.external_id == it["slug"])):
                    continue
                db.add(Content(type=it["type"], title=it["title"][:255], description=it["description"],
                               sport=it["sport"], level=it["level"], duration_sec=it["duration_sec"],
                               category=get_category(db, it["category"]), source="editorial",
                               external_id=it["slug"], language="fr", tags=get_tags(db, it["tags"])))
                created += 1
            # les exercices importes n'ont pas de duree : on met 5 minutes pour que les filtres les voient
            db.execute(update(Content).where(Content.type == "exercise", Content.duration_sec == 0)
                       .values(duration_sec=300))
            db.commit()
            print(f"{created} contenus créés (articles, programmes, exercices)")
        report(db)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", action="store_true")
    run(parser.parse_args().report)