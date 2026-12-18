"""Repeated-measures ANOVA for the technique experiment (object vs skeleton), from the workbook.

    python -m evaluation.anova                                  # evaluation/MoveMinds_Experiment.xlsx
    python -m evaluation.anova --workbook other.xlsx --out evaluation/output

Reads the *input* cells (time, correct, wrong answers, unintended commands, attempts, accepted,
satisfaction items) and recomputes the derived measures itself, so it works on a file Excel never
recalculated. For every measure with at least 2 participants measured under both techniques it runs
a one-way repeated-measures ANOVA (statsmodels AnovaRM; within factor = technique) and writes:

    output/descriptives.csv        n, mean, SD, min, max per technique and measure
    output/anova_results.csv       F, df, p, partial eta squared, decision
    output/anova_report.md         hypotheses, results, plain-language interpretation, limitations
    output/<measure>.png           mean ± SD per technique with the individual participants

Nothing is produced from empty cells: missing measurements are reported as missing.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ALPHA = 0.05
MEASURES = {
    "time_s": "Time (s)",
    "correct": "Correct answers",
    "errors": "Errors (total)",
    "attempts": "Attempts",
    "acceptance": "Acceptance rate",
    "accuracy": "Recognition accuracy",
    "satisfaction": "Satisfaction (1–5)",
}
LOWER_IS_BETTER = {"time_s", "errors", "attempts"}


def load(path: Path) -> pd.DataFrame:
    m = pd.read_excel(path, sheet_name="Measurements", header=0)
    s = pd.read_excel(path, sheet_name="Satisfaction", header=0)
    m = m.iloc[:, :20]
    m.columns = ["participant", "role", "order", "technique", "position", "task", "time_s", "completed", "correct", "wrong", "unintended", "errors_f", "attempts", "accepted", "rejected", "acc_f", "accu_f", "sat_f", "feedback", "notes"]
    m = m[m["participant"].astype(str).str.match(r"^P\d{2}$")].copy()
    num = lambda c: pd.to_numeric(m[c], errors="coerce")  # noqa: E731
    out = pd.DataFrame({"participant": m["participant"], "technique": m["technique"]})
    out["time_s"] = num("time_s")
    out["correct"] = num("correct")
    out["errors"] = num("wrong") + num("unintended")
    out["attempts"] = num("attempts")
    att, acc = num("attempts"), num("accepted")
    out["acceptance"] = np.where(att > 0, acc / att, np.nan)
    out["accuracy"] = np.where(att > 0, np.clip(acc - num("unintended"), 0, None) / att, np.nan)
    items = s.iloc[:, 2:7].apply(pd.to_numeric, errors="coerce")
    s_mean = items.mean(axis=1).where(items.notna().all(axis=1))
    sat = pd.DataFrame({"participant": s.iloc[:, 0], "technique": s.iloc[:, 1], "satisfaction": s_mean})
    out = out.merge(sat, on=["participant", "technique"], how="left")
    return out.reset_index(drop=True)


def descriptives(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for key, label in MEASURES.items():
        for tech, g in df.groupby("technique"):
            v = g[key].dropna()
            rows.append({"measure": label, "technique": tech, "n": len(v), "mean": v.mean() if len(v) else np.nan, "sd": v.std(ddof=1) if len(v) > 1 else np.nan, "min": v.min() if len(v) else np.nan, "max": v.max() if len(v) else np.nan})
    return pd.DataFrame(rows)


def rm_anova(df: pd.DataFrame, key: str) -> dict:
    from statsmodels.stats.anova import AnovaRM

    wide = df.pivot_table(index="participant", columns="technique", values=key, aggfunc="mean").dropna()
    n = len(wide)
    res = {"measure": MEASURES[key], "n_both": n}
    if n < 2 or wide.shape[1] < 2:
        return {**res, "status": "not enough data (need ≥ 2 participants with both techniques)"}
    diffs = wide.iloc[:, 0] - wide.iloc[:, 1]
    if np.allclose(diffs, diffs.iloc[0]) and np.isclose(diffs.var(ddof=1) if n > 1 else 0, 0):
        return {**res, "status": "no variance in the differences: F undefined"}
    long = wide.reset_index().melt(id_vars="participant", var_name="technique", value_name=key)
    table = AnovaRM(long, depvar=key, subject="participant", within=["technique"]).fit().anova_table
    f, df1, df2, p = (float(table.iloc[0][c]) for c in ("F Value", "Num DF", "Den DF", "Pr > F"))
    d_mean = diffs.mean()
    ss_t = n * d_mean**2 / 2
    ss_e = (n - 1) * diffs.var(ddof=1) / 2
    eta = ss_t / (ss_t + ss_e) if ss_t + ss_e > 0 else np.nan
    means = wide.mean()
    return {
        **res,
        "status": "ok",
        "mean_object": means.get("Object", np.nan),
        "mean_skeleton": means.get("Skeleton", np.nan),
        "F": f,
        "df1": int(df1),
        "df2": int(df2),
        "p": p,
        "partial_eta2": eta,
        "decision": "Reject H0" if p < ALPHA else "Do not reject H0",
    }


def interpret(r: dict, key: str) -> str:
    if r["status"] != "ok":
        return f"{r['measure']}: {r['status']}."
    better = "Object" if (r["mean_object"] < r["mean_skeleton"]) == (key in LOWER_IS_BETTER) else "Skeleton"
    size = "large" if r["partial_eta2"] >= 0.14 else "medium" if r["partial_eta2"] >= 0.06 else "small"
    if r["p"] < ALPHA:
        return (f"{r['measure']}: the techniques differed (F({r['df1']}, {r['df2']}) = {r['F']:.2f}, p = {r['p']:.3f}, partial η² = {r['partial_eta2']:.2f}, {size}); "
                f"{better} was better on average (Object {r['mean_object']:.2f} vs Skeleton {r['mean_skeleton']:.2f}). With n = {r['n_both']} this needs confirmation with more participants.")
    return (f"{r['measure']}: no statistically significant difference (F({r['df1']}, {r['df2']}) = {r['F']:.2f}, p = {r['p']:.3f}, partial η² = {r['partial_eta2']:.2f}, {size}). "
            f"Means: Object {r['mean_object']:.2f}, Skeleton {r['mean_skeleton']:.2f}. This does not show the techniques are equal; the study is too small to detect moderate differences.")


def chart(df: pd.DataFrame, key: str, out: Path) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    techs = ["Object", "Skeleton"]
    fig, ax = plt.subplots(figsize=(4.5, 3.6))
    for i, t in enumerate(techs):
        v = df.loc[df["technique"] == t, key].dropna()
        if len(v):
            ax.bar(i, v.mean(), yerr=v.std(ddof=1) if len(v) > 1 else 0, color=["#6b4cff", "#13805c"][i], alpha=0.75, capsize=6)
    wide = df.pivot_table(index="participant", columns="technique", values=key, aggfunc="mean")
    for _, row in wide.iterrows():
        ax.plot([0, 1], [row.get("Object", np.nan), row.get("Skeleton", np.nan)], color="#444", marker="o", lw=0.8, alpha=0.7)
    ax.set_xticks([0, 1], techs)
    ax.set_title(f"{MEASURES[key]}: mean ± SD, lines = participants", fontsize=9)
    ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    fig.savefig(out, dpi=150)
    plt.close(fig)


LIMITATIONS = """## Limitations (n = 5)

- **Very low power.** With 5 participants only very large differences can reach p < 0.05; a
  non-significant result is *not* evidence that the techniques are equal.
- **Mixed sample.** Children and teachers are pooled; their results may differ and 5 people cannot
  show this. Report each participant's values alongside the means.
- **Assumptions untestable.** Normality of the differences cannot be checked meaningfully with 5
  values. (With 2 conditions sphericity is not an issue.) Treat p-values as descriptive.
- **Order and learning effects** are reduced by counterbalancing (3 × Object-first, 2 ×
  Skeleton-first), not removed.
- **Lab conditions.** One room, one camera and lighting; results may not transfer to classrooms.
- **Several measures tested** without correction for multiple comparisons: read them as exploratory.
"""


def main(argv: list[str] | None = None) -> int:
    import sys

    for stream in (sys.stdout, sys.stderr):  # Windows cp1252 consoles cannot print "≥", "η"
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--workbook", type=Path, default=HERE / "MoveMinds_Experiment.xlsx")
    ap.add_argument("--out", type=Path, default=HERE / "output")
    args = ap.parse_args(argv)
    df = load(args.workbook)
    args.out.mkdir(parents=True, exist_ok=True)
    desc = descriptives(df)
    desc.to_csv(args.out / "descriptives.csv", index=False)
    results = [rm_anova(df, k) for k in MEASURES]
    pd.DataFrame(results).to_csv(args.out / "anova_results.csv", index=False)
    measured = int(df[list(MEASURES)].notna().any(axis=1).sum())
    lines = [
        "# MoveMinds technique experiment: repeated-measures ANOVA",
        "",
        f"Workbook: `{args.workbook.name}` · rows with any measurement: {measured} of {len(df)}",
        "",
        "Design: one within-subject factor (technique: Object = YOLO + DollarPy, Skeleton = MediaPipe + DollarPy), "
        "counterbalanced order, α = 0.05. For each measure: **H0** the mean is the same for both techniques; **H1** the means differ.",
        "",
        "## Descriptive statistics",
        "",
        "| Measure | Technique | n | Mean | SD | Min | Max |",
        "|---|---|---|---|---|---|---|",
        *[f"| {r.measure} | {r.technique} | {r.n} | {r.mean:.2f} | {r.sd:.2f} | {r.min:.2f} | {r.max:.2f} |".replace("nan", "–") for r in desc.itertuples()],
        "",
        "## ANOVA results",
        "",
        "| Measure | n (both) | F | df | p | Partial η² | Decision |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in results:
        if r["status"] == "ok":
            lines.append(f"| {r['measure']} | {r['n_both']} | {r['F']:.3f} | ({r['df1']}, {r['df2']}) | {r['p']:.4f} | {r['partial_eta2']:.3f} | {r['decision']} |")
        else:
            lines.append(f"| {r['measure']} | {r['n_both']} | – | – | – | – | {r['status']} |")
    lines += ["", "## Interpretation", "", *[f"- {interpret(r, k)}" for r, k in zip(results, MEASURES)], "", LIMITATIONS]
    if measured == 0:
        lines.insert(4, "> **No measurements yet.** Run the experiment (EXPERIMENT_PROTOCOL.md) and fill the workbook. Nothing below is a result.\n")
    else:
        for k in MEASURES:
            if df[k].notna().any():
                chart(df, k, args.out / f"{k}.png")
    (args.out / "anova_report.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines[:4]))
    for r, k in zip(results, MEASURES):
        print(" -", interpret(r, k))
    print(f"report: {args.out / 'anova_report.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
