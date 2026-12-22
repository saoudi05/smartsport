"""Trouve les videos et programmes inutilisables du catalogue, et les masque si on le demande.

Quatre cas :
  - sans plan     : programme sans le detail des seances (exemples du debut du projet) ;
  - sans lien     : contenu de type "video" sans adresse YouTube (exemples du debut du projet) ;
  - illisible     : YouTube repond que la video est supprimee, privee ou non integrable ;
  - signalee      : refusee par le lecteur dans TON navigateur (droits, pays). YouTube ne le dit
                    pas toujours au serveur : on donne alors les identifiants avec --hide.

Masquer = is_published a false. Rien n'est supprime, les interactions restent en base.

Usage :
  python -m app.scripts.check_videos                          # rapport seulement
  python -m app.scripts.check_videos --unpublish              # masque sans plan + sans lien + illisibles
  python -m app.scripts.check_videos --unpublish --hide 12 34 # masque aussi ces identifiants
  python -m app.scripts.check_videos --show 12                # remet ces identifiants en ligne
"""
import argparse
import re
import time
import urllib.error
import urllib.parse
import urllib.request

from sqlalchemy import select

from ..database import SessionLocal
from ..models import Content

MIN_PLAN = 300      # un vrai programme detaille ses semaines : bien plus de 300 caracteres
ID_RE = re.compile(r"(?:[?&]v=|youtu\.be/)([\w-]{11})")


def probe(video_id: str) -> str:
    """Interroge oEmbed (YouTube, sans cle) : ok, illisible ou inconnu (reseau, limite de debit)."""
    page = f"https://www.youtube.com/watch?v={video_id}"
    url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(page, safe="")
    try:
        with urllib.request.urlopen(url, timeout=10):
            return "ok"
    except urllib.error.HTTPError as err:
        return "illisible" if err.code in (400, 401, 403, 404) else "inconnu"
    except Exception:
        return "inconnu"


def run(unpublish: bool, hide: list[int], show: list[int]) -> None:
    with SessionLocal() as db:
        for c in db.scalars(select(Content).where(Content.id.in_(show))):
            c.is_published = True
            print(f"  remise en ligne : #{c.id} {c.title[:60]}")

        programs = db.scalars(select(Content).where(Content.type == "program", Content.is_published.is_(True),
                                                    Content.id.not_in(show)).order_by(Content.id)).all()
        empty = [c for c in programs if len(c.description or "") < MIN_PLAN]
        for c in empty:
            print(f"  ✗ #{c.id} {c.title[:60]} — sans plan")
            if unpublish:
                c.is_published = False
        print(f"{len(empty)} programme(s) sans plan sur {len(programs)}\n")

        videos = db.scalars(select(Content).where(Content.type == "video", Content.is_published.is_(True),
                                                  Content.id.not_in(show)).order_by(Content.id)).all()
        print(f"{len(videos)} vidéos publiées à vérifier…")
        bad, unknown = [], 0
        for n, c in enumerate(videos, 1):
            match = ID_RE.search(c.video_url or "")
            if c.id in hide:
                status = "signalée"
            elif not match:
                status = "sans lien"
            else:
                status = probe(match.group(1))
                time.sleep(0.05)
            if status == "inconnu":
                unknown += 1
            elif status != "ok":
                bad.append(c)
                print(f"  ✗ #{c.id} {c.title[:60]} — {status}")
            if n % 50 == 0:
                print(f"  … {n}/{len(videos)}")

        if unpublish:
            for c in bad:
                c.is_published = False
        db.commit()
        print(f"\n{len(bad)} vidéo(s) à problème sur {len(videos)}",
              "→ masquées" if unpublish else "→ rien modifié (ajoute --unpublish pour les masquer)")
        if unknown:
            print(f"{unknown} vidéo(s) non vérifiée(s) (réseau) : laissées telles quelles.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--unpublish", action="store_true", help="masquer les videos a probleme")
    parser.add_argument("--hide", type=int, nargs="*", default=[], help="identifiants refuses par le lecteur")
    parser.add_argument("--show", type=int, nargs="*", default=[], help="identifiants a remettre en ligne")
    args = parser.parse_args()
    run(args.unpublish, args.hide, args.show)