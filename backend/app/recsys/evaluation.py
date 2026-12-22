"""Evaluation offline : on retire une partie des interets positifs de chaque utilisateur,
puis on mesure si chaque moteur les retrouve dans son top-K."""
import math
import time
from dataclasses import dataclass, replace

import numpy as np

from .base import Algorithm
from .data import Dataset


@dataclass
class EvalConfig:
    k: int = 10
    threshold: float = 0.5      # score minimal (0-1) pour qu'un contenu compte comme "positif"
    holdout: float = 0.2        # part des positifs retiree (1 a 5 contenus par utilisateur)
    max_users: int = 150
    min_positives: int = 3
    seed: int = 42


def _ci95(values: list[float]) -> float:
    if len(values) < 2:
        return 0.0
    return float(1.96 * np.std(values, ddof=1) / math.sqrt(len(values)))


def _ndcg(hits: list[int], n_relevant: int, k: int) -> float:
    dcg = sum(h / math.log2(i + 2) for i, h in enumerate(hits))
    ideal = sum(1 / math.log2(i + 2) for i in range(min(n_relevant, k)))
    return dcg / ideal if ideal else 0.0


def evaluate(ds: Dataset, algorithms: list[Algorithm], cfg: EvalConfig) -> dict:
    started = time.time()
    rng = np.random.default_rng(cfg.seed)
    eligible = [u for u in range(len(ds.user_ids)) if (ds.matrix[u] >= cfg.threshold).sum() >= cfg.min_positives]
    if len(eligible) > cfg.max_users:
        eligible = sorted(int(u) for u in rng.choice(eligible, cfg.max_users, replace=False))

    tasks = []
    for u in eligible:
        positives = np.flatnonzero(ds.matrix[u] >= cfg.threshold)
        n_out = int(min(5, max(1, round(len(positives) * cfg.holdout)), len(positives) - 2))
        if n_out >= 1:
            tasks.append((u, set(int(j) for j in rng.choice(positives, n_out, replace=False))))

    scores = {a.id: {"precision": [], "recall": [], "hit_rate": [], "ndcg": []} for a in algorithms}
    recommended = {a.id: set() for a in algorithms}
    for u, held in tasks:
        matrix, seen = ds.matrix.copy(), ds.seen.copy()
        for j in held:
            matrix[u, j] = 0.0
            seen[u, j] = False
        train = replace(ds, matrix=matrix, seen=seen)
        for algo in algorithms:
            params = {p.key: p.default for p in algo.params}
            ranked = [r.idx for r in algo.rank(train, u, params, cfg.k)]
            hits = [1 if j in held else 0 for j in ranked]
            scores[algo.id]["precision"].append(sum(hits) / cfg.k)
            scores[algo.id]["recall"].append(sum(hits) / len(held))
            scores[algo.id]["hit_rate"].append(1.0 if any(hits) else 0.0)
            scores[algo.id]["ndcg"].append(_ndcg(hits, len(held), cfg.k))
            recommended[algo.id].update(ranked)

    n = len(tasks)
    results = []
    for algo in algorithms:
        s = scores[algo.id]
        results.append({
            "algorithm": algo.id, "name": algo.name, "family": algo.family,
            "metrics": {**{m: round(float(np.mean(v)) if v else 0.0, 4) for m, v in s.items()},
                        "coverage": round(len(recommended[algo.id]) / max(1, len(ds.content_ids)), 4)},
            "ci95": {m: round(_ci95(v), 4) for m, v in s.items()},
        })

    warnings = []
    if n < 10:
        warnings.append("Moins de 10 utilisateurs évalués : les résultats ne sont pas interprétables.")
    elif n < 30:
        warnings.append("Moins de 30 utilisateurs évalués : les écarts entre moteurs sont très incertains (voir ±).")
    return {
        "config": {"k": cfg.k, "threshold": cfg.threshold, "holdout": cfg.holdout,
                   "max_users": cfg.max_users, "min_positives": cfg.min_positives, "seed": cfg.seed},
        "users_in_matrix": len(ds.user_ids), "users_evaluated": n,
        "seconds": round(time.time() - started, 2), "warnings": warnings, "results": results,
    }