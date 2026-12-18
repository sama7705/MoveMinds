"""Evaluation tools. All numbers here are TEST VALUES generated in temporary folders, never real data."""

import json
import random
import shutil

import numpy as np
import pytest
from openpyxl import load_workbook
from scipy import stats

from evaluation import anova, make_workbooks, summarize_sessions


@pytest.fixture
def workbook(tmp_path):
    make_workbooks.main(["--out", str(tmp_path)])
    return tmp_path / "MoveMinds_Experiment.xlsx"


def fill_test_values(path, seed=3):
    rnd = random.Random(seed)
    wb = load_workbook(path)
    m, s = wb["Measurements"], wb["Satisfaction"]
    for r in range(2, 12):
        m[f"G{r}"] = round(rnd.uniform(40, 120), 1)
        m[f"H{r}"] = 1
        m[f"I{r}"] = rnd.randint(2, 5)
        m[f"J{r}"] = 5 - m[f"I{r}"].value
        m[f"K{r}"] = rnd.randint(0, 3)
        m[f"M{r}"] = rnd.randint(12, 25)
        m[f"N{r}"] = rnd.randint(8, 12)
        for c in "CDEFG":
            s[f"{c}{r}"] = rnd.randint(1, 5)
    wb.save(path)
    times = [m[f"G{r}"].value for r in range(2, 12)]
    return np.array(times[0::2]), np.array(times[1::2])


def test_template_has_no_participant_data(workbook):
    wb = load_workbook(workbook)
    m = wb["Measurements"]
    assert [m[f"A{r}"].value for r in range(2, 12, 2)] == ["P01", "P02", "P03", "P04", "P05"]
    for col in "GHIJKMNOST":
        assert all(m[f"{col}{r}"].value is None for r in range(2, 12)), col
    assert all(wb["Satisfaction"][f"{c}{r}"].value is None for c in "CDEFG" for r in range(2, 12))


def test_anova_script_matches_a_paired_test_and_reports_limitations(workbook, tmp_path):
    obj, ske = fill_test_values(workbook)
    out = tmp_path / "out"
    anova.main(["--workbook", str(workbook), "--out", str(out)])
    res = {r["measure"]: r for r in __import__("pandas").read_csv(out / "anova_results.csv").to_dict("records")}
    t, p = stats.ttest_rel(obj, ske)
    assert res["Time (s)"]["F"] == pytest.approx(t * t, rel=1e-6)
    assert res["Time (s)"]["p"] == pytest.approx(p, rel=1e-6)
    assert res["Time (s)"]["df1"] == 1 and res["Time (s)"]["df2"] == 4
    report = (out / "anova_report.md").read_text(encoding="utf-8")
    assert "H0" in report and "Limitations (n = 5)" in report and (out / "time_s.png").exists()


def test_anova_on_the_empty_template_reports_no_results(workbook, tmp_path):
    out = tmp_path / "out"
    anova.main(["--workbook", str(workbook), "--out", str(out)])
    report = (out / "anova_report.md").read_text(encoding="utf-8")
    assert "No measurements yet" in report and "not enough data" in report
    assert not list(out.glob("*.png"))


def test_session_logs_fill_the_logged_cells(workbook, tmp_path):
    sessions = tmp_path / "sessions"
    sessions.mkdir()
    ev = lambda t, type_, **d: {"participant": "P02", "session": "P02-x", "technique": d.pop("tech", "skeleton"), "type": type_, "t": t, "at": "2026-12-19T10:00:00Z", **d}  # noqa: E731
    events = [
        ev(0, "round.start", subject="math"),
        ev(100, "movement", technique="skeleton", result="recognized"),
        ev(200, "command", technique="skeleton", command="swipe_up"),
        ev(300, "movement", technique="skeleton", result="rejected"),
        ev(350, "movement", technique="skeleton", result="ignored"),
        ev(400, "round.end", correct=4, total=5, ms=61234),
        ev(900, "movement", technique="skeleton", result="rejected"),  # after the round: not counted
    ]
    (sessions / "P02.jsonl").write_text("\n".join(json.dumps(e) for e in events))
    rows = summarize_sessions.summarize(sessions)
    assert rows == [{"participant": "P02", "technique": "Skeleton", "at": "2026-12-19T10:00:00Z", "subject": "math", "time_s": 61.2, "correct": 4, "wrong": 1, "attempts": 2, "accepted": 1, "rejected": 1}]
    summarize_sessions.write_into(rows, workbook, overwrite=False)
    m = load_workbook(workbook)["Measurements"]
    row = next(r for r in range(2, 12) if m[f"A{r}"].value == "P02" and m[f"D{r}"].value == "Skeleton")
    assert [m[f"{c}{row}"].value for c in "GIJMNO"] == [61.2, 4, 1, 2, 1, 1]
    assert m[f"H{row}"].value is None  # observed fields stay for the observer


def evaluate(path):
    formulas = pytest.importorskip("formulas")
    sol = formulas.ExcelModel().loads(str(path)).finish().calculate()
    vals = {}
    for k, v in sol.items():
        try:
            vals[k.upper()] = v.value[0, 0]
        except Exception:
            pass
    return vals


def cell(vals, sheet, ref):
    return next(v for k, v in vals.items() if k.endswith(f"{sheet}'!{ref}".upper()))


def test_workbook_formulas_compute_the_same_anova_and_have_no_errors(workbook, tmp_path):
    copy = tmp_path / "copy.xlsx"
    shutil.copy(workbook, copy)
    obj, ske = fill_test_values(copy)
    vals = evaluate(copy)
    errors = [k for k, v in vals.items() if str(v).startswith("#")]
    assert not errors, errors[:5]
    t, p = stats.ttest_rel(obj, ske)
    assert cell(vals, "ANOVA", "N13") == pytest.approx(t * t, rel=1e-9)
    assert cell(vals, "ANOVA", "O13") == pytest.approx(p, rel=1e-6)
    assert cell(vals, "SUMMARY", "C2") == pytest.approx(obj.mean())
    assert cell(vals, "SUMMARY", "D2") == pytest.approx(obj.std(ddof=1))


def test_empty_workbook_formulas_show_no_results_and_no_errors(workbook):
    vals = evaluate(workbook)
    assert not [k for k, v in vals.items() if str(v).startswith("#")]
    assert str(cell(vals, "ANOVA", "Q13")).startswith("Not enough data")
