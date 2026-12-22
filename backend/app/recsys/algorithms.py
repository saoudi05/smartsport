"""Les moteurs de recommandation. Tous partent des interactions reelles de l'utilisateur."""
from dataclasses import replace
from functools import lru_cache

import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

from .base import Algorithm, Param, Scored, top_k


# ---------- briques communes (mises en cache : le catalogue change rarement) ----------
@lru_cache(maxsize=4)
def tfidf_matrix(texts: tuple[str, ...]):
    vec = TfidfVectorizer(sublinear_tf=True, ngram_range=(1, 2), strip_accents="unicode")
    return vec.fit_transform(texts)  # lignes normalisees (norme L2)


@lru_cache(maxsize=4)
def tfidf_similarity(texts: tuple[str, ...]) -> np.ndarray:
    x = tfidf_matrix(texts)
    return (x @ x.T).toarray()


@lru_cache(maxsize=4)
def lsa_similarity(texts: tuple[str, ...], dims: int) -> np.ndarray:
    x = tfidf_matrix(texts)
    k = max(2, min(dims, x.shape[0] - 1, x.shape[1] - 1))
    z = normalize(TruncatedSVD(n_components=k, random_state=0).fit_transform(x))
    return z @ z.T


def item_similarity_scores(sim: np.ndarray, weights: np.ndarray):
    """score(j) = moyenne ponderee des similarites entre j et les contenus de l'utilisateur."""
    s = sim.copy()
    np.fill_diagonal(s, 0.0)  # un contenu ne se recommande pas lui-meme
    total = weights.sum()
    return (s @ weights) / total if total > 0 else np.zeros(len(weights)), s


def explain_from(sim0: np.ndarray, weights: np.ndarray, titles: list[str], j: int, template: str) -> str:
    contrib = sim0[j] * weights
    i = int(np.argmax(contrib))
    return template.format(title=titles[i]) if contrib[i] > 0 else "Proche de tes derniers contenus."


class ContentSimilarity(Algorithm):
    family = "contenu"
    sim_fn = None  # defini par les sous-classes
    reason_template = "Proche de « {title} », que tu as consulté."

    def similarity(self, ds, params) -> np.ndarray:
        raise NotImplementedError

    def rank(self, ds, u, params, limit):
        if u is None:
            return []
        w = ds.matrix[u]
        if w.sum() <= 0:
            return []
        scores, sim0 = item_similarity_scores(self.similarity(ds, params), w)
        excluded = ds.seen[u] if params.get("exclude_seen", 1) >= 0.5 else None
        return [Scored(j, float(scores[j]), explain_from(sim0, w, ds.titles, j, self.reason_template))
                for j in top_k(scores, excluded, limit)]


EXCLUDE = Param("exclude_seen", "Exclure les contenus déjà terminés / aimés (1 = oui)", 1, 0, 1)


class Popularity(Algorithm):
    id, name, family, needs_user = "popularity", "Populaires", "baseline", False
    summary = "Classe les contenus selon le nombre d'utilisateurs qui ont interagi avec eux."
    steps = ["Compter, pour chaque contenu, les utilisateurs distincts qui ont interagi.",
             "Trier par ce nombre (égalités : ordre du catalogue).",
             "Retirer les contenus déjà terminés ou aimés par l'utilisateur."]
    limits = ["Identique pour tout le monde.", "Favorise les contenus déjà populaires."]
    params = [EXCLUDE]

    def rank(self, ds, u, params, limit):
        pop = ds.popularity
        excluded = ds.seen[u] if (u is not None and params.get("exclude_seen", 1) >= 0.5) else None
        scores = pop / pop.max() if pop.max() > 0 else pop
        return [Scored(j, float(scores[j]), f"Populaire : {int(pop[j])} personne(s) l'ont consulté.")
                for j in top_k(scores, excluded, limit, strict=False)]


class TfidfCosine(ContentSimilarity):
    id, name = "tfidf_cosine", "Contenu : TF-IDF + cosinus"
    summary = "Recommande des contenus au texte proche de ceux que l'utilisateur a consultés."
    steps = ["Représenter chaque contenu (titre, description, sport, niveau, tags) par un vecteur TF-IDF.",
             "Calculer la similarité cosinus entre tous les contenus.",
             "Pour un utilisateur : moyenne des similarités avec ses contenus, pondérée par son intérêt (clic < vue < favori < note).",
             "Exclure ce qu'il a déjà terminé ou aimé."]
    limits = ["Ne voit que le texte : deux contenus proches mais décrits autrement ne sont pas reliés.",
              "Tend à enfermer l'utilisateur dans ses habitudes."]
    params = [EXCLUDE]

    def similarity(self, ds, params):
        return tfidf_similarity(tuple(ds.texts))


class LsaEmbedding(ContentSimilarity):
    id, name = "embedding_lsa", "Contenu : embeddings latents (LSA)"
    summary = "Comme TF-IDF, mais dans un espace latent appris (SVD) qui relie des mots proches."
    steps = ["Construire la matrice TF-IDF des contenus.",
             "La projeter dans un espace de dimension réduite (SVD tronquée) : l'embedding de chaque contenu.",
             "Similarité cosinus dans cet espace, puis même profil utilisateur que TF-IDF."]
    limits = ["Embeddings appris sur le catalogue seulement (petit) : moins riches qu'un modèle de langage.",
              "Dimension à régler selon la taille du catalogue."]
    params = [EXCLUDE, Param("dims", "Dimension de l'embedding", 48, 8, 128)]

    def similarity(self, ds, params):
        return lsa_similarity(tuple(ds.texts), int(params.get("dims", 48)))


def item_cf_similarity(matrix: np.ndarray, shrink: float) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=0)
    norms[norms == 0] = 1.0
    unit = matrix / norms
    sim = unit.T @ unit
    binary = (matrix > 0).astype(float)
    co = binary.T @ binary                      # nombre d'utilisateurs en commun
    sim = sim * co / (co + shrink)              # on se mefie des similarites peu soutenues
    np.fill_diagonal(sim, 0.0)
    return sim


class ItemCF(Algorithm):
    id, name, family = "item_cf", "Collaboratif : item-item", "collaboratif"
    summary = "« Les personnes qui ont aimé A ont aussi aimé B » : similarité entre contenus selon les utilisateurs communs."
    steps = ["Construire la matrice utilisateurs × contenus (poids : clic, vue, fin, favori, note).",
             "Similarité cosinus entre colonnes (contenus), atténuée quand peu d'utilisateurs les partagent.",
             "Score d'un contenu = somme des similarités avec les contenus de l'utilisateur, pondérées par son intérêt."]
    limits = ["Demande assez d'utilisateurs qui se recoupent : faible avec peu de données.",
              "Ne peut pas recommander un contenu que personne n'a encore consulté."]
    params = [EXCLUDE, Param("shrink", "Atténuation (utilisateurs communs)", 3, 0, 20)]

    def scores(self, ds, u, params):
        w = ds.matrix[u]
        sim = item_cf_similarity(ds.matrix, float(params.get("shrink", 3)))
        return sim @ w, sim, w

    def rank(self, ds, u, params, limit):
        if u is None or ds.matrix[u].sum() <= 0:
            return []
        scores, sim, w = self.scores(ds, u, params)
        excluded = ds.seen[u] if params.get("exclude_seen", 1) >= 0.5 else None
        out = []
        for j in top_k(scores, excluded, limit):
            i = int(np.argmax(sim[j] * w))
            out.append(Scored(j, float(scores[j]),
                              f"Les personnes qui ont aimé « {ds.titles[i]} » ont aussi apprécié ce contenu."))
        return out


class UserCF(Algorithm):
    id, name, family = "user_cf", "Collaboratif : utilisateur-utilisateur", "collaboratif"
    summary = "Cherche les utilisateurs aux goûts proches et recommande ce qu'ils ont apprécié."
    steps = ["Similarité cosinus entre l'utilisateur et tous les autres (lignes de la matrice).",
             "Garder les k voisins les plus proches.",
             "Score d'un contenu = moyenne de l'intérêt des voisins, pondérée par leur similarité."]
    limits = ["Très sensible au manque de données.", "Coûteux quand le nombre d'utilisateurs grandit."]
    params = [EXCLUDE, Param("k", "Nombre de voisins", 20, 3, 100)]

    def rank(self, ds, u, params, limit):
        if u is None or ds.matrix[u].sum() <= 0 or len(ds.matrix) < 2:
            return []
        m = ds.matrix
        norms = np.linalg.norm(m, axis=1)
        norms[norms == 0] = 1.0
        sims = (m / norms[:, None]) @ (m[u] / norms[u])
        sims[u] = 0.0
        k = int(params.get("k", 20))
        neighbours = np.argsort(-sims)[:k]
        neighbours = neighbours[sims[neighbours] > 0]
        if len(neighbours) == 0:
            return []
        weights = sims[neighbours]
        scores = (weights @ m[neighbours]) / weights.sum()
        excluded = ds.seen[u] if params.get("exclude_seen", 1) >= 0.5 else None
        return [Scored(j, float(scores[j]),
                       f"{int((m[neighbours, j] > 0).sum())} utilisateur(s) aux goûts proches des tiens l'ont apprécié.")
                for j in top_k(scores, excluded, limit)]


def normalised(v: np.ndarray) -> np.ndarray:
    m = v.max()
    return v / m if m > 0 else v


class Hybrid(Algorithm):
    id, name, family = "hybrid", "Hybride : contenu + collaboratif", "hybride"
    summary = "Combine TF-IDF et item-item ; plus l'utilisateur a d'historique, plus le collaboratif pèse."
    steps = ["Calculer le score TF-IDF et le score item-item de chaque contenu.",
             "Normaliser chaque score entre 0 et 1.",
             "Poids collaboratif = min(max_cf, n / rampe), où n = nombre de contenus avec lesquels l'utilisateur a interagi.",
             "Score final = (1 − poids_cf) × contenu + poids_cf × collaboratif."]
    limits = ["Les poids sont des hypothèses à valider par l'évaluation.",
              "Avec peu de données, le résultat se rapproche du contenu seul (voulu)."]
    params = [EXCLUDE, Param("max_cf", "Poids maximum du collaboratif", 0.7, 0, 1),
              Param("ramp", "Interactions pour atteindre ce poids", 30, 1, 100)]

    def rank(self, ds, u, params, limit):
        if u is None or ds.matrix[u].sum() <= 0:
            return []
        w = ds.matrix[u]
        content, content_sim0 = item_similarity_scores(tfidf_similarity(tuple(ds.texts)), w)
        cf_sim = item_cf_similarity(ds.matrix, 3.0)
        cf = cf_sim @ w
        n = int((w > 0).sum())
        cf_weight = float(min(params.get("max_cf", 0.7), n / max(1.0, params.get("ramp", 30))))
        c_part, f_part = (1 - cf_weight) * normalised(content), cf_weight * normalised(cf)
        scores = c_part + f_part
        excluded = ds.seen[u] if params.get("exclude_seen", 1) >= 0.5 else None
        out = []
        for j in top_k(scores, excluded, limit):
            if f_part[j] > c_part[j]:
                i = int(np.argmax(cf_sim[j] * w))
                reason = f"Les personnes qui ont aimé « {ds.titles[i]} » ont aussi apprécié ce contenu."
            else:
                reason = explain_from(content_sim0, w, ds.titles, j, "Proche de « {title} », que tu as consulté.")
            out.append(Scored(j, float(scores[j]), reason))
        return out


class MatrixFactorization(Algorithm):
    id, name, family = "matrix_factorization", "Collaboratif : factorisation matricielle (SVD)", "collaboratif"
    summary = "Résume les goûts de tous les utilisateurs en quelques facteurs latents, puis projette l'utilisateur dessus."
    steps = ["Construire la matrice utilisateurs × contenus (poids : clic, vue, fin, favori, note, calibrage).",
             "La factoriser par SVD : R ≈ U · Σ · Vᵀ en gardant les k facteurs les plus forts.",
             "Projeter l'historique de l'utilisateur dans l'espace des facteurs (fold-in) : p = w · V.",
             "Score d'un contenu = p · Vᵀ ; on retire ce que l'utilisateur a déjà terminé ou aimé."]
    limits = ["Demande plusieurs utilisateurs aux historiques variés : peu fiable avec peu de données.",
              "Les facteurs ne sont pas directement interprétables ; l'explication reste approximative.",
              "Ne peut pas recommander un contenu que personne n'a encore consulté."]
    params = [EXCLUDE, Param("factors", "Nombre de facteurs latents (k)", 20, 2, 64)]

    def rank(self, ds, u, params, limit):
        if u is None or ds.matrix[u].sum() <= 0 or len(ds.matrix) < 2:
            return []
        m, w = ds.matrix, ds.matrix[u]
        k = int(min(params.get("factors", 20), min(m.shape) - 1))
        if k < 1:
            return []
        _, s, vt = np.linalg.svd(m, full_matrices=False)
        v = vt[:k].T                                   # contenus x facteurs
        scores = v @ (w @ v)                           # projection de l'utilisateur puis reconstruction
        emb = normalize(v * s[:k])                     # embeddings latents des contenus (pour expliquer)
        sim = emb @ emb.T
        np.fill_diagonal(sim, 0.0)
        excluded = ds.seen[u] if params.get("exclude_seen", 1) >= 0.5 else None
        return [Scored(j, float(scores[j]),
                       explain_from(sim, w, ds.titles, j, "Mêmes goûts latents que « {title} », que tu as consulté."))
                for j in top_k(scores, excluded, limit)]


class HybridAuto(Algorithm):
    id, name, family = "hybrid_auto", "Hybride automatique (choisit le meilleur moteur)", "hybride"
    summary = ("Pour chaque utilisateur, teste plusieurs moteurs sur son propre historique (on cache un contenu qu'il a "
               "aimé et on regarde quel moteur le retrouve) puis utilise le meilleur.")
    steps = ["Prendre les contenus que l'utilisateur a le plus appréciés (jusqu'à N essais).",
             "Pour chacun : le retirer, demander à chaque moteur son top-K, noter le rang où il réapparaît (1/rang).",
             "Choisir le moteur au meilleur score total (égalité : l'ordre hybride > item-item > SVD > contenu).",
             "Si l'historique est trop court, utiliser TF-IDF (contenu) qui n'a pas besoin des autres utilisateurs.",
             "Recommander avec le moteur choisi et l'indiquer dans l'explication."]
    limits = ["Avec peu de contenus aimés, le test est bruité : le choix peut changer d'un jour à l'autre.",
              "Plus lent qu'un moteur seul (plusieurs calculs par requête)."]
    params = [EXCLUDE, Param("trials", "Nombre de contenus cachés pour le test", 5, 2, 15),
              Param("min_history", "Historique minimal pour tester (sinon TF-IDF)", 4, 2, 20),
              Param("k", "Taille du top utilisée pour le test", 10, 3, 30)]

    def candidates(self) -> list[Algorithm]:
        # ordre = priorite en cas d'egalite
        return [Hybrid(), ItemCF(), MatrixFactorization(), UserCF(), LsaEmbedding(), TfidfCosine()]

    def choose(self, ds, u, params) -> tuple[Algorithm, str]:
        w = ds.matrix[u]
        positives = [int(j) for j in np.argsort(-w, kind="stable") if w[j] >= 0.5]
        fallback = TfidfCosine()
        if len(positives) < int(params.get("min_history", 4)):
            return fallback, f"historique trop court ({len(positives)} contenu(s) aimé(s))"
        k = int(params.get("k", 10))
        held = positives[: int(params.get("trials", 5))]
        cands = self.candidates()
        totals = {a.id: 0.0 for a in cands}
        for j in held:
            matrix, seen = ds.matrix.copy(), ds.seen.copy()
            matrix[u, j] = 0.0
            seen[u, j] = False
            train = replace(ds, matrix=matrix, seen=seen)
            for a in cands:
                defaults = {p.key: p.default for p in a.params}
                ranked = [r.idx for r in a.rank(train, u, defaults, k)]
                if j in ranked:
                    totals[a.id] += 1.0 / (ranked.index(j) + 1)
        best = max(cands, key=lambda a: totals[a.id])          # max() garde le premier en cas d'egalite
        if totals[best.id] <= 0:
            return fallback, "aucun moteur ne retrouve tes contenus cachés"
        return best, f"score {totals[best.id]:.2f} sur {len(held)} essai(s)"

    def rank(self, ds, u, params, limit):
        if u is None or ds.matrix[u].sum() <= 0:
            return []
        algo, why = self.choose(ds, u, params)
        defaults = {p.key: p.default for p in algo.params}
        defaults["exclude_seen"] = params.get("exclude_seen", 1)
        out = algo.rank(ds, u, defaults, limit)
        tag = f" [moteur choisi : {algo.name} — {why}]"
        return [Scored(r.idx, r.score, r.reason + tag) for r in out]