"""Segmentation des utilisateurs par K-Means, et moteur "populaires dans ton segment".

1. Chaque utilisateur devient un vecteur : part de chaque sport et de chaque niveau dans ses
   interets, nombre de contenus touches (log) et intensite moyenne de ses interactions.
2. Les variables sont standardisees, sinon la plus grande echelle domine la distance.
3. K-Means regroupe les vecteurs proches ; k est choisi par le meilleur score de silhouette.
"""
from dataclasses import dataclass

import numpy as np
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score

from .base import Algorithm, Param, Scored, top_k
from .data import Dataset

LEVELS = ["beginner", "intermediate", "advanced"]
LEVEL_FR = {"beginner": "débutant", "intermediate": "intermédiaire", "advanced": "avancé"}
MIN_ITEMS = 3        # un utilisateur doit avoir touche au moins 3 contenus pour etre segmente
MIN_USERS = 12       # en dessous, des groupes n'ont pas de sens
K_RANGE = range(2, 9)
# Ecart-type minimal par variable. Sans ce plancher, une variable presque constante (tout le monde
# a le meme nombre de contenus) transforme un petit ecart en distance enorme et isole l'utilisateur.
MIN_STD_SHARE, MIN_STD_ITEMS, MIN_STD_INTENSITY = 0.1, 0.5, 0.1
SEED = 42


@dataclass
class Profiles:
    users: np.ndarray        # lignes de ds.matrix retenues
    sports: list[str]
    sport_share: np.ndarray  # utilisateurs x sports (somme = 1)
    level_share: np.ndarray  # utilisateurs x niveaux (somme = 1)
    items: np.ndarray        # nombre de contenus touches
    intensity: np.ndarray    # interet moyen par contenu (0 a 1)
    x: np.ndarray            # variables standardisees


def build_profiles(ds: Dataset) -> Profiles:
    counts = (ds.matrix > 0).sum(axis=1) if len(ds.user_ids) else np.zeros(0, dtype=int)
    users = np.flatnonzero(counts >= MIN_ITEMS)
    m = ds.matrix[users]
    sports = sorted(set(ds.sports))
    total = np.maximum(m.sum(axis=1, keepdims=True), 1e-9)

    def shares(labels: list[str], values: list[str]) -> np.ndarray:
        onehot = np.array([[label == v for v in values] for label in labels], dtype=float)
        return (m @ onehot) / total

    sport_share, level_share = shares(ds.sports, sports), shares(ds.levels, LEVELS)
    items = counts[users].astype(float)
    intensity = m.sum(axis=1) / np.maximum(items, 1)
    raw = np.column_stack([sport_share, level_share, np.log1p(items), intensity])
    floor = np.array([MIN_STD_SHARE] * (len(sports) + len(LEVELS)) + [MIN_STD_ITEMS, MIN_STD_INTENSITY])
    x = (raw - raw.mean(axis=0)) / np.maximum(raw.std(axis=0), floor) if len(users) else raw
    return Profiles(users, sports, sport_share, level_share, items, intensity, x)


def fit(x: np.ndarray, k: int) -> np.ndarray:
    return KMeans(n_clusters=k, n_init=10, random_state=SEED).fit_predict(x)


def silhouettes(x: np.ndarray) -> dict[int, float]:
    """Score de silhouette pour chaque k possible (proche de 1 = groupes bien separes)."""
    limit = min(max(K_RANGE), len(x) // 4)
    out = {}
    for k in range(min(K_RANGE), limit + 1):
        labels = fit(x, k)
        if len(set(labels)) > 1:
            out[k] = float(silhouette_score(x, labels))
    return out


def describe(p: Profiles, members: np.ndarray, median_items: float) -> str:
    share = p.sport_share[members].mean(axis=0)
    order = np.argsort(-share)
    if share[order[0]] >= 0.5:
        name = p.sports[order[0]]
    elif share[order[0]] + share[order[1]] >= 0.6:
        name = f"{p.sports[order[0]]} et {p.sports[order[1]]}"
    else:
        name = "Multisport"
    activity = p.items[members].mean()
    if activity >= 1.4 * median_items:
        name += ", très actifs"
    elif activity <= 0.6 * median_items:
        name += ", peu actifs"
    return name


def unique_names(p: Profiles, groups: list[np.ndarray], median_items: float) -> list[str]:
    """Deux segments au meme nom sont distingues par leur niveau dominant, puis par un numero."""
    names = [describe(p, g, median_items) for g in groups]
    for i, g in enumerate(groups):
        if names.count(names[i]) > 1 or any(n.startswith(names[i] + " (") for n in names[:i]):
            level = LEVELS[int(np.argmax(p.level_share[g].mean(axis=0)))]
            names[i] = f"{names[i]} ({LEVEL_FR[level]})"
    seen: dict[str, int] = {}
    for i, n in enumerate(names):
        seen[n] = seen.get(n, 0) + 1
        if seen[n] > 1:
            names[i] = f"{n} {seen[n]}"
    return names


def segment(ds: Dataset, k: int | None = None) -> dict:
    p = build_profiles(ds)
    n = len(p.users)
    base = {"ready": n >= MIN_USERS, "users_segmented": n, "users_total": len(ds.user_ids),
            "min_users": MIN_USERS, "min_items": MIN_ITEMS}
    if n < MIN_USERS:
        return base

    sil = silhouettes(p.x)
    best = max(sil, key=sil.get) if sil else 2
    chosen = min(max(k, 2), n // 4) if k else best
    labels = fit(p.x, chosen)
    # segment 1 = le plus grand
    groups = sorted((np.flatnonzero(labels == c) for c in set(labels)), key=len, reverse=True)
    names = unique_names(p, groups, float(np.median(p.items)))

    pca = PCA(n_components=2, random_state=SEED)
    xy = pca.fit_transform(p.x)
    touched = ds.matrix[p.users] > 0
    overall = touched.mean(axis=0)

    segments, points = [], []
    for i, g in enumerate(groups):
        reach = touched[g].mean(axis=0)
        # contenus typiques : beaucoup vus dans le segment ET plus que dans la moyenne generale
        top = [int(j) for j in np.argsort(-(reach * np.maximum(reach - overall, 0))) if reach[j] > overall[j]][:5]
        segments.append({
            "id": i + 1, "name": names[i], "size": len(g), "share": round(len(g) / n, 4),
            "sports": {s: round(float(v), 4) for s, v in zip(p.sports, p.sport_share[g].mean(axis=0))},
            "levels": {s: round(float(v), 4) for s, v in zip(LEVELS, p.level_share[g].mean(axis=0))},
            "avg_items": round(float(p.items[g].mean()), 1),
            "avg_intensity": round(float(p.intensity[g].mean()), 3),
            "top_contents": [{"content_id": ds.content_ids[j], "title": ds.titles[j],
                              "reach": round(float(reach[j]), 4), "overall": round(float(overall[j]), 4)}
                             for j in top],
        })
        points += [{"user_id": ds.user_ids[int(p.users[r])], "segment": i + 1,
                    "x": round(float(xy[r, 0]), 3), "y": round(float(xy[r, 1]), 3)} for r in g]
    return {**base, "k": len(groups), "k_auto": best, "auto": k is None,
            "silhouette": round(float(silhouette_score(p.x, labels)), 4),
            "silhouettes": [{"k": key, "score": round(v, 4)} for key, v in sil.items()],
            "explained": round(float(pca.explained_variance_ratio_.sum()), 4),
            "segments": segments, "points": points}


class SegmentPopularity(Algorithm):
    id = "segment_kmeans"
    name = "K-Means : populaires dans ton segment"
    family = "collaboratif"
    summary = "Regroupe les utilisateurs par profil, puis propose ce qui plaît le plus dans ton groupe."
    steps = [
        "Décrire chaque utilisateur par ses sports, ses niveaux, son activité et son intensité.",
        "Standardiser ces variables et former k groupes avec K-Means.",
        "Score d'un contenu = intérêt moyen des autres membres de ton segment.",
        "Retirer les contenus que tu as déjà terminés, aimés ou notés.",
    ]
    limits = [
        "Moins personnel que le CF : deux membres du même segment reçoivent presque la même liste.",
        f"Il faut au moins {MIN_ITEMS} contenus par utilisateur et {MIN_USERS} utilisateurs.",
    ]
    params = [Param("k", "Nombre de segments", 6, 2, 12)]

    def rank(self, ds, u, params, limit):
        if u is None:
            return []
        p = build_profiles(ds)
        row = np.flatnonzero(p.users == u)
        if len(p.users) < MIN_USERS or not len(row):
            return []
        k = min(int(params.get("k", 6)), len(p.users) // 4)
        labels = KMeans(n_clusters=k, n_init=3, random_state=SEED).fit_predict(p.x)
        peers = p.users[(labels == labels[row[0]]) & (p.users != u)]
        if not len(peers):
            return []
        scores = ds.matrix[peers].mean(axis=0)
        reach = (ds.matrix[peers] > 0).mean(axis=0)
        return [Scored(j, float(scores[j]),
                       f"Apprécié par {round(100 * reach[j])} % des {len(peers)} utilisateurs de ton segment.")
                for j in top_k(scores, ds.seen[u], limit)]