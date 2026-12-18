"""Creates the two evaluation workbooks (empty: no participant data is invented).

    python -m evaluation.make_workbooks            # writes evaluation/*.xlsx (refuses to overwrite)
    python -m evaluation.make_workbooks --force    # recreate (deletes anything typed into them!)

MoveMinds_Experiment.xlsx   object (YOLO+DollarPy) vs skeleton (MediaPipe+DollarPy), 5 participants,
                            within-subjects, counterbalanced: measurements, satisfaction,
                            summary statistics, charts and a repeated-measures ANOVA, all formulas.
MoveMinds_Survey.xlsx       one sheet per questionnaire (items read from docs/phase2/Questionnaires.md),
                            counts per answer, and the critical-analysis table.
"""

from __future__ import annotations

import argparse
import re
from pathlib import Path

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
EXPERIMENT = HERE / "MoveMinds_Experiment.xlsx"
SURVEY = HERE / "MoveMinds_Survey.xlsx"

FONT = "Arial"
MANUAL = PatternFill("solid", fgColor="FFF2A8")  # yellow: observer / participant fills by hand
LOGGED = PatternFill("solid", fgColor="D6EAF8")  # blue: copied from the automatic logs
FORMULA = PatternFill("solid", fgColor="EEEEEE")  # grey: formula, do not edit
HEAD = PatternFill("solid", fgColor="4B3B8F")
THIN = Side(style="thin", color="BBBBBB")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

PARTICIPANTS = [f"P{i:02d}" for i in range(1, 6)]
TECHNIQUES = ["Object", "Skeleton"]
# Counterbalancing (design, not data): OS = Object first, SO = Skeleton first. With 5 people one
# order has 3 participants; alternate them in the order people arrive.
ORDERS = ["OS", "SO", "OS", "SO", "OS"]
SAT_ITEMS = [
    ("S1", "It was easy to make the game do what I wanted."),
    ("S2", "The game understood my moves."),
    ("S3", "My arm (or hand) did not get tired."),
    ("S4", "Playing this way was fun."),
    ("S5", "I would like to play this way again."),
]


def style_header(ws, row: int, ncols: int) -> None:
    for c in range(1, ncols + 1):
        cell = ws.cell(row, c)
        cell.font = Font(name=FONT, bold=True, color="FFFFFF")
        cell.fill = HEAD
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        cell.border = BOX


def put(ws, ref: str, value, fill=None, fmt: str | None = None, bold=False, wrap=False):
    cell = ws[ref]
    cell.value = value
    cell.font = Font(name=FONT, bold=bold)
    cell.border = BOX
    if fill:
        cell.fill = fill
    if fmt:
        cell.number_format = fmt
    if wrap:
        cell.alignment = Alignment(wrap_text=True, vertical="top")
    return cell


def widths(ws, values: dict[str, float]) -> None:
    for col, w in values.items():
        ws.column_dimensions[col].width = w


def text_block(ws, lines: list[str], col_width=120) -> None:
    ws.column_dimensions["A"].width = col_width
    for i, line in enumerate(lines, start=1):
        c = ws.cell(i, 1, line)
        c.font = Font(name=FONT, bold=line.isupper() or line.startswith("MoveMinds"), size=13 if i == 1 else 11)
        c.alignment = Alignment(wrap_text=True)


def chart_style(chart) -> None:
    chart.roundedCorners = False
    chart.legend.overlay = False
    if chart.title is not None:
        chart.title.overlay = False
    chart.x_axis.delete = False
    chart.y_axis.delete = False


# ---------------------------------------------------------------------------------------------
# Experiment workbook
# ---------------------------------------------------------------------------------------------

# Measurements columns: letter -> (header, kind, number format, comment)
MEASURE_COLS = [
    ("A", "Participant", "id", None, "Anonymous ID only (P01–P05). Never a name."),
    ("B", "Role", "formula", None, "From the Participants sheet."),
    ("C", "Order", "formula", None, "OS = Object first, SO = Skeleton first (Participants sheet)."),
    ("D", "Technique", "id", None, None),
    ("E", "Position (1st/2nd)", "formula", "0", "1 = this technique was used first."),
    ("F", "Task", "id", None, "Same task for both techniques (see Instructions)."),
    ("G", "Time (s)", "logged", "0.0", "Round time from round.start to round.end (summarize_sessions)."),
    ("H", "Completed (1/0)", "manual", "0", "1 = finished the 5-question round without the observer's help."),
    ("I", "Correct answers (0–5)", "logged", "0", "From the log (round.end correct)."),
    ("J", "Wrong answers", "logged", "0", "From the log: 5 - correct when completed."),
    ("K", "Unintended commands", "manual", "0", "Observer count: a command the participant did not mean (wrong highlight, accidental choose)."),
    ("L", "Errors (total)", "formula", "0", "= wrong answers + unintended commands."),
    ("M", "Attempts (movements)", "logged", "0", "Movements the recognizer classified (recognized + rejected)."),
    ("N", "Accepted gestures", "logged", "0", "Commands that changed the screen."),
    ("O", "Rejected movements", "logged", "0", "Movements rejected by DollarPy/direction checks."),
    ("P", "Acceptance rate", "formula", "0.0%", "Accepted / Attempts. Recognition *accuracy* also needs K (unintended)."),
    ("Q", "Recognition accuracy", "formula", "0.0%", "(Accepted - Unintended) / Attempts: share of movements that did what was intended."),
    ("R", "Satisfaction (1–5)", "formula", "0.00", "Mean of S1–S5 on the Satisfaction sheet."),
    ("S", "Feedback (participant's words)", "manual", None, "Write what the participant said. Do not paraphrase into scores."),
    ("T", "Observer notes", "manual", None, None),
]
MEASURES = [  # (label, Measurements column, number format) for summary / ANOVA
    ("Time (s)", "G", "0.0"),
    ("Correct answers", "I", "0.00"),
    ("Errors (total)", "L", "0.00"),
    ("Attempts", "M", "0.0"),
    ("Acceptance rate", "P", "0.0%"),
    ("Recognition accuracy", "Q", "0.0%"),
    ("Satisfaction (1–5)", "R", "0.00"),
]
FIRST, LAST = 2, 11  # Measurements data rows


def instructions_sheet(wb: Workbook) -> None:
    ws = wb.active
    ws.title = "Instructions"
    text_block(
        ws,
        [
            "MoveMinds experiment: object technique (YOLO + DollarPy) vs skeleton technique (MediaPipe + DollarPy)",
            "Design: within-subjects (every participant uses both techniques), counterbalanced order (Participants sheet), 5 participants (children and teachers).",
            "Task (same for both techniques): open the given subject with swipes, then answer a 5-question round: swipe left/right to highlight, swipe up to choose, swipe up for next; circle once to hear a question again.",
            "Protocol: evaluation/EXPERIMENT_PROTOCOL.md. Start each condition with /?participant=P01&technique=object (or skeleton) so the app logs automatically.",
            "",
            "LEGEND (which cells to edit)",
            "Yellow cells: fill by hand (observer or participant).",
            "Blue cells: copy from the automatic logs: python -m evaluation.summarize_sessions --into evaluation/MoveMinds_Experiment.xlsx",
            "Grey cells: formulas. Do not type in them.",
            "Empty cells mean 'not measured yet'. Never type invented or estimated numbers.",
            "",
            "FORMAT EXAMPLE ONLY (not a participant; do not copy into Measurements):",
            "Participant P0X · Technique Object · Time 74.5 · Completed 1 · Correct 4 · Wrong 1 · Unintended 2 · Attempts 18 · Accepted 14 · Rejected 4 · S1–S5 = 4, 5, 3, 5, 4 · Feedback \"the ball was easy but my arm hurt\"",
            "",
            "Statistics: Summary sheet = n, mean, SD per technique. ANOVA sheet = one-way repeated-measures ANOVA (2 levels) per measure, using participants with both techniques measured; also run evaluation/anova.py.",
            "With n = 5 the test has very low power: a non-significant result does not show the techniques are equal. Report effect sizes and describe results; do not over-generalise.",
        ],
    )


def participants_sheet(wb: Workbook) -> None:
    ws = wb.create_sheet("Participants")
    headers = ["Participant", "Role (child/teacher)", "Age group", "Consent recorded (Y/N)", "Order", "First technique", "Second technique", "Date", "Notes"]
    for i, h in enumerate(headers, 1):
        ws.cell(1, i, h)
    style_header(ws, 1, len(headers))
    dv_role = DataValidation(type="list", formula1='"child,teacher"', allow_blank=True)
    dv_yn = DataValidation(type="list", formula1='"Y,N"', allow_blank=True)
    ws.add_data_validation(dv_role)
    ws.add_data_validation(dv_yn)
    for r, (pid, order) in enumerate(zip(PARTICIPANTS, ORDERS), start=2):
        put(ws, f"A{r}", pid, bold=True)
        put(ws, f"B{r}", None, MANUAL)
        put(ws, f"C{r}", None, MANUAL)
        put(ws, f"D{r}", None, MANUAL)
        put(ws, f"E{r}", order)
        put(ws, f"F{r}", f'=IF(E{r}="OS","Object","Skeleton")', FORMULA)
        put(ws, f"G{r}", f'=IF(E{r}="OS","Skeleton","Object")', FORMULA)
        put(ws, f"H{r}", None, MANUAL, "yyyy-mm-dd")
        put(ws, f"I{r}", None, MANUAL)
        dv_role.add(f"B{r}")
        dv_yn.add(f"D{r}")
    ws["E1"].comment = Comment("Counterbalancing set in advance (design, not data). OS = Object first.", "MoveMinds")
    ws["A8"] = "Children: guardian consent + the child's own agreement before the session. Only consenting participants; anonymous IDs only."
    ws["A8"].font = Font(name=FONT, italic=True)
    widths(ws, {"A": 12, "B": 18, "C": 12, "D": 14, "E": 8, "F": 15, "G": 16, "H": 12, "I": 40})
    ws.freeze_panes = "B2"


def satisfaction_sheet(wb: Workbook) -> None:
    ws = wb.create_sheet("Satisfaction")
    headers = ["Participant", "Technique"] + [f"{k} (1–5)" for k, _ in SAT_ITEMS] + ["Mean"]
    for i, h in enumerate(headers, 1):
        ws.cell(1, i, h)
    style_header(ws, 1, len(headers))
    for i, (k, text) in enumerate(SAT_ITEMS):
        ws.cell(1, 3 + i).comment = Comment(f"{k}: {text} (1 = 😞 no, 5 = 😀 yes; read aloud to children)", "MoveMinds")
    dv = DataValidation(type="whole", operator="between", formula1="1", formula2="5", allow_blank=True)
    ws.add_data_validation(dv)
    r = 2
    for pid in PARTICIPANTS:
        for tech in TECHNIQUES:
            put(ws, f"A{r}", pid, bold=True)
            put(ws, f"B{r}", tech)
            for c in range(3, 8):
                put(ws, f"{get_column_letter(c)}{r}", None, MANUAL, "0")
                dv.add(f"{get_column_letter(c)}{r}")
            put(ws, f"H{r}", f'=IF(COUNT(C{r}:G{r})=5,AVERAGE(C{r}:G{r}),"")', FORMULA, "0.00")
            r += 1
    ws["A13"] = "Items (5-point smiley scale, same for children and teachers; asked right after each technique):"
    ws["A13"].font = Font(name=FONT, bold=True)
    for i, (k, text) in enumerate(SAT_ITEMS, start=14):
        ws[f"A{i}"] = f"{k}: {text}"
        ws[f"A{i}"].font = Font(name=FONT)
    widths(ws, {"A": 12, "B": 11, "C": 10, "D": 10, "E": 10, "F": 10, "G": 10, "H": 9})
    ws.freeze_panes = "C2"


def measurements_sheet(wb: Workbook) -> None:
    ws = wb.create_sheet("Measurements")
    for i, (col, header, kind, fmt, note) in enumerate(MEASURE_COLS, 1):
        ws.cell(1, i, header)
        if note:
            ws.cell(1, i).comment = Comment(note, "MoveMinds")
    style_header(ws, 1, len(MEASURE_COLS))
    r = FIRST
    for pid in PARTICIPANTS:
        for tech in TECHNIQUES:
            pr = f"MATCH($A{r},Participants!$A$2:$A$6,0)"
            values = {
                "A": pid,
                "B": f'=IF(INDEX(Participants!$B$2:$B$6,{pr})="","",INDEX(Participants!$B$2:$B$6,{pr}))',
                "C": f"=INDEX(Participants!$E$2:$E$6,{pr})",
                "D": tech,
                "E": f"=IF(INDEX(Participants!$F$2:$F$6,{pr})=$D{r},1,2)",
                "F": "Open subject + 5-question round",
                "L": f'=IF(AND(ISNUMBER(J{r}),ISNUMBER(K{r})),J{r}+K{r},"")',
                "P": f'=IF(AND(ISNUMBER(M{r}),ISNUMBER(N{r})),IF(M{r}>0,N{r}/M{r},""),"")',
                "Q": f'=IF(AND(ISNUMBER(M{r}),ISNUMBER(N{r}),ISNUMBER(K{r})),IF(M{r}>0,MAX(0,N{r}-K{r})/M{r},""),"")',
                "R": f'=IF(ISNUMBER(Satisfaction!H{r}),Satisfaction!H{r},"")',
            }
            for col, _, kind, fmt, _ in MEASURE_COLS:
                fill = {"manual": MANUAL, "logged": LOGGED, "formula": FORMULA}.get(kind)
                put(ws, f"{col}{r}", values.get(col), fill, fmt, bold=col == "A", wrap=col in "ST")
            r += 1
    widths(ws, {"A": 11, "B": 9, "C": 7, "D": 10, "E": 9, "F": 18, "G": 9, "H": 11, "I": 10, "J": 9, "K": 12, "L": 9, "M": 11, "N": 10, "O": 10, "P": 11, "Q": 12, "R": 11, "S": 40, "T": 30})
    ws.row_dimensions[1].height = 45
    ws.freeze_panes = "E2"


def anova_sheet(wb: Workbook) -> dict[str, tuple[str, str]]:
    """Wide table (participant x technique) per measure + repeated-measures ANOVA. Returns the
    Object/Skeleton column letters of each measure for the Summary sheet."""
    ws = wb.create_sheet("ANOVA")
    ws["A1"] = "One-way repeated-measures ANOVA (factor: technique, 2 levels), per measure. Uses participants measured with BOTH techniques."
    ws["A1"].font = Font(name=FONT, bold=True)
    ws["A2"] = "With 2 levels F = t² of the paired t-test; df = (1, n-1). Partial η² = SS_technique / (SS_technique + SS_error)."
    ws["A2"].font = Font(name=FONT, italic=True)
    put(ws, "A4", "Participant")
    style_header(ws, 4, 1)
    cols: dict[str, tuple[str, str]] = {}
    c = 2
    for label, mcol, fmt in MEASURES:
        o, s, d = (get_column_letter(c + i) for i in range(3))
        ws.merge_cells(f"{o}3:{d}3")
        put(ws, f"{o}3", label, bold=True)
        for col, h in ((o, "Object"), (s, "Skeleton"), (d, "Difference (O−S)")):
            ws[f"{col}4"] = h
        style_header(ws, 4, c + 2)
        for i, pid in enumerate(PARTICIPANTS):
            r = 5 + i
            if c == 2:
                put(ws, f"A{r}", pid, bold=True)
            for col, tech in ((o, "Object"), (s, "Skeleton")):
                put(ws, f"{col}{r}", f'=IFERROR(AVERAGEIFS(Measurements!${mcol}${FIRST}:${mcol}${LAST},Measurements!$A${FIRST}:$A${LAST},$A{r},Measurements!$D${FIRST}:$D${LAST},"{tech}"),"")', FORMULA, fmt)
            put(ws, f"{d}{r}", f'=IF(AND(ISNUMBER({o}{r}),ISNUMBER({s}{r})),{o}{r}-{s}{r},"")', FORMULA, fmt)
        cols[label] = (o, s)
        c += 3
    style_header(ws, 4, c - 1)

    top = 12
    headers = ["Measure", "H0", "H1", "n (both)", "Mean Object", "Mean Skeleton", "Mean diff", "SS technique", "SS error", "df technique", "df error", "MS technique", "MS error", "F", "p", "Partial η²", "Decision (α = 0.05)"]
    for i, h in enumerate(headers, 1):
        ws.cell(top, i, h)
    style_header(ws, top, len(headers))
    for k, (label, _, fmt) in enumerate(MEASURES):
        r = top + 1 + k
        o, s = cols[label]
        d = get_column_letter(ws[f"{s}4"].column + 1)
        drng, orng, srng = (f"{x}5:{x}9" for x in (d, o, s))
        ok = f"D{r}>=2"
        put(ws, f"A{r}", label, bold=True)
        put(ws, f"B{r}", f"Mean {label} is the same for both techniques", wrap=True)
        put(ws, f"C{r}", f"Mean {label} differs between techniques", wrap=True)
        put(ws, f"D{r}", f"=COUNT({drng})", FORMULA, "0")
        put(ws, f"E{r}", f'=IFERROR(AVERAGE({orng}),"")', FORMULA, fmt)
        put(ws, f"F{r}", f'=IFERROR(AVERAGE({srng}),"")', FORMULA, fmt)
        put(ws, f"G{r}", f'=IF({ok},AVERAGE({drng}),"")', FORMULA, fmt)
        put(ws, f"H{r}", f'=IF({ok},D{r}*G{r}^2/2,"")', FORMULA, "0.0000")
        put(ws, f"I{r}", f'=IF({ok},(D{r}-1)*VAR({drng})/2,"")', FORMULA, "0.0000")
        put(ws, f"J{r}", f'=IF({ok},1,"")', FORMULA, "0")
        put(ws, f"K{r}", f'=IF({ok},D{r}-1,"")', FORMULA, "0")
        put(ws, f"L{r}", f'=IF({ok},H{r}/J{r},"")', FORMULA, "0.0000")
        put(ws, f"M{r}", f'=IF({ok},I{r}/K{r},"")', FORMULA, "0.0000")
        put(ws, f"N{r}", f'=IF({ok},IF(M{r}>0,L{r}/M{r},""),"")', FORMULA, "0.000")
        put(ws, f"O{r}", f'=IF(ISNUMBER(N{r}),FDIST(N{r},J{r},K{r}),"")', FORMULA, "0.0000")
        put(ws, f"P{r}", f'=IF({ok},IF(H{r}+I{r}>0,H{r}/(H{r}+I{r}),""),"")', FORMULA, "0.000")
        put(ws, f"Q{r}", f'=IF(ISNUMBER(O{r}),IF(O{r}<0.05,"Reject H0","Do not reject H0"),"Not enough data (need ≥ 2 participants with both techniques)")', FORMULA, wrap=True)
    note = top + len(MEASURES) + 2
    ws[f"A{note}"] = "n = 5: very low statistical power. 'Do not reject H0' does not mean the techniques are equal. Report means, SDs and partial η² together with p, and the participants' feedback."
    ws[f"A{note}"].font = Font(name=FONT, italic=True)
    widths(ws, {"A": 22, "B": 26, "C": 26})
    for col in range(4, 23):
        ws.column_dimensions[get_column_letter(col)].width = 12
    ws.freeze_panes = "B5"
    return cols


def summary_sheet(wb: Workbook, cols: dict[str, tuple[str, str]]) -> None:
    ws = wb.create_sheet("Summary", 1)
    headers = ["Measure", "Object n", "Object mean", "Object SD", "Skeleton n", "Skeleton mean", "Skeleton SD"]
    for i, h in enumerate(headers, 1):
        ws.cell(1, i, h)
    style_header(ws, 1, len(headers))
    for k, (label, _, fmt) in enumerate(MEASURES):
        r = 2 + k
        o, s = cols[label]
        put(ws, f"A{r}", label, bold=True)
        for start, col in ((2, o), (5, s)):
            rng = f"ANOVA!{col}5:{col}9"
            put(ws, f"{get_column_letter(start)}{r}", f"=COUNT({rng})", FORMULA, "0")
            put(ws, f"{get_column_letter(start + 1)}{r}", f'=IF(COUNT({rng})>=1,AVERAGE({rng}),"")', FORMULA, fmt)
            put(ws, f"{get_column_letter(start + 2)}{r}", f'=IF(COUNT({rng})>=2,STDEV({rng}),"")', FORMULA, fmt)
    r = 2 + len(MEASURES) + 1
    put(ws, f"A{r}", "Completed rounds", bold=True)
    for start, tech in ((2, "Object"), (5, "Skeleton")):
        put(ws, f"{get_column_letter(start)}{r}", f'=COUNTIFS(Measurements!$D${FIRST}:$D${LAST},"{tech}",Measurements!$H${FIRST}:$H${LAST},1)', FORMULA, "0")
        filled = f'SUMPRODUCT((Measurements!$D${FIRST}:$D${LAST}="{tech}")*ISNUMBER(Measurements!$H${FIRST}:$H${LAST}))'
        put(ws, f"{get_column_letter(start + 1)}{r}", f'=IF({filled}>0,{get_column_letter(start)}{r}/{filled},"")', FORMULA, "0%")
    ws[f"C{r}"].comment = Comment("Share of participants (with Completed filled in) who finished the round.", "MoveMinds")
    # Chart data (transposed means) and charts.
    base = r + 3
    ws[f"A{base}"] = "Chart data (formulas)"
    ws[f"A{base}"].font = Font(name=FONT, bold=True)
    chart_measures = ["Time (s)", "Errors (total)", "Recognition accuracy", "Satisfaction (1–5)"]
    put(ws, f"A{base + 1}", "Technique", bold=True)
    for j, label in enumerate(chart_measures):
        put(ws, f"{get_column_letter(2 + j)}{base + 1}", label, bold=True)
    for i, (tech, mean_col) in enumerate((("Object", "C"), ("Skeleton", "F"))):
        rr = base + 2 + i
        put(ws, f"A{rr}", tech, bold=True)
        for j, label in enumerate(chart_measures):
            src = 2 + [m[0] for m in MEASURES].index(label)
            fmt = dict((m[0], m[2]) for m in MEASURES)[label]
            put(ws, f"{get_column_letter(2 + j)}{rr}", f'=IF(ISNUMBER({mean_col}{src}),{mean_col}{src},0)', FORMULA, fmt)
    ws[f"A{base + 4}"] = "Charts show 0 until data is entered."
    ws[f"A{base + 4}"].font = Font(name=FONT, italic=True)
    for j, label in enumerate(chart_measures):
        ch = BarChart()
        ch.type = "col"
        ch.title = f"Mean {label} by technique"
        ch.y_axis.title = label
        data = Reference(ws, min_col=2 + j, min_row=base + 1, max_row=base + 3)
        ch.add_data(data, titles_from_data=True)
        ch.set_categories(Reference(ws, min_col=1, min_row=base + 2, max_row=base + 3))
        ch.height, ch.width = 7, 11
        chart_style(ch)
        ch.y_axis.title.overlay = False
        if label in ("Recognition accuracy",):
            ch.y_axis.number_format = "0%"
        ws.add_chart(ch, f"{'I' if j % 2 == 0 else 'Q'}{2 + (j // 2) * 15}")
    widths(ws, {"A": 24, "B": 11, "C": 13, "D": 11, "E": 11, "F": 14, "G": 12})


def build_experiment(path: Path) -> None:
    wb = Workbook()
    instructions_sheet(wb)
    participants_sheet(wb)
    measurements_sheet(wb)
    satisfaction_sheet(wb)
    cols = anova_sheet(wb)
    summary_sheet(wb, cols)
    wb.properties.title = "MoveMinds technique experiment (empty template)"
    wb.save(path)


# ---------------------------------------------------------------------------------------------
# Survey workbook
# ---------------------------------------------------------------------------------------------

ITEM = re.compile(r"^\|\s*([CTG]\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$")


def questionnaire_items() -> dict[str, list[tuple[str, str, str]]]:
    groups: dict[str, list[tuple[str, str, str]]] = {"C": [], "T": [], "G": []}
    for line in (ROOT / "docs" / "phase2" / "Questionnaires.md").read_text(encoding="utf-8").splitlines():
        m = ITEM.match(line)
        if m:
            qid, question, answers, _ = m.groups()
            groups[qid[0]].append((qid, re.sub(r"\*", "", question), answers))
    return groups


def build_survey(path: Path) -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "Instructions"
    text_block(
        ws,
        [
            "MoveMinds survey responses (empty: fill only with real, consented answers)",
            "One row per respondent. Use anonymous IDs only: children C01…, teachers T01…, parents/guardians G01….",
            "Yellow cells are typed by the team member who collected the form. Type the answer exactly as given (for scales: 1–5; for checkboxes: the options separated by ';').",
            "Counts sheets use COUNTIF formulas; percentages are of respondents who answered that question (n is shown).",
            "Critical analysis sheet: fill 'Survey finding' only from the counts; then Interpretation, User need, Requirement, Feature, Limitations.",
            "",
            "FORMAT EXAMPLE ONLY (not a respondent): C0X | 7 | Shapes | A few times | 4 | Move my arm left or right | …",
            "Questions: docs/phase2/Questionnaires.md. Analysis method: docs/phase2/Critical_Analysis.md.",
        ],
    )
    names = {"C": "Children", "T": "Teachers", "G": "Parents"}
    for prefix, items in questionnaire_items().items():
        sh = wb.create_sheet(names[prefix])
        headers = ["Respondent ID", "Date", "Consent (Y/N)"] + [f"{qid}: {q}" for qid, q, _ in items]
        for i, h in enumerate(headers, 1):
            sh.cell(1, i, h)
        style_header(sh, 1, len(headers))
        sh.row_dimensions[1].height = 90
        for i, (qid, _, answers) in enumerate(items):
            sh.cell(1, 4 + i).comment = Comment(f"Answers: {answers}", "MoveMinds")
        for r in range(2, 42):
            for c in range(1, len(headers) + 1):
                cell = sh.cell(r, c)
                cell.fill = MANUAL
                cell.border = BOX
                cell.font = Font(name=FONT)
        for c in range(1, len(headers) + 1):
            sh.column_dimensions[get_column_letter(c)].width = 14 if c > 3 else 13
        sh.freeze_panes = "B2"
        # Counts: n answered + the answer options of each closed question.
        cs = wb.create_sheet(f"{names[prefix]} counts")
        for i, h in enumerate(["Question", "Answer option", "Count", "% of answered", "n answered"], 1):
            cs.cell(1, i, h)
        style_header(cs, 1, 5)
        row = 2
        for i, (qid, q, answers) in enumerate(items):
            col = get_column_letter(4 + i)
            rng = f"'{names[prefix]}'!{col}2:{col}41"
            options = [a.strip() for a in re.split(r"·", answers) if a.strip()] if "·" in answers else []
            if not options:
                put(cs, f"A{row}", f"{qid}: {q}", bold=True, wrap=True)
                put(cs, f"B{row}", f"({answers}: open/numeric; analyse by theme or median)", wrap=True)
                put(cs, f"E{row}", f"=COUNTA({rng})", FORMULA, "0")
                row += 1
                continue
            first = row
            for opt in options:
                put(cs, f"A{row}", f"{qid}: {q}" if row == first else None, bold=True, wrap=True)
                put(cs, f"B{row}", opt)
                crit = opt.replace('"', "").replace("*", "~*").replace("?", "~?")
                put(cs, f"C{row}", f'=COUNTIF({rng},"*{crit}*")', FORMULA, "0")
                put(cs, f"E{row}", f"=COUNTA({rng})", FORMULA, "0")
                put(cs, f"D{row}", f'=IF(E{row}>0,C{row}/E{row},"")', FORMULA, "0%")
                row += 1
        widths(cs, {"A": 50, "B": 34, "C": 9, "D": 13, "E": 11})
        cs.freeze_panes = "A2"
    ca = wb.create_sheet("Critical analysis")
    headers = ["ID", "Question(s)", "Survey finding (counts, n)", "Interpretation", "User need", "Design requirement", "Application feature", "Result (Confirmed / Changed / Not supported)", "Limitations"]
    for i, h in enumerate(headers, 1):
        ca.cell(1, i, h)
    style_header(ca, 1, len(headers))
    rows = []
    for line in (ROOT / "docs" / "phase2" / "Critical_Analysis.md").read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\|\s*(F\d+)\s*\|\s*(.+?)\s*\|\s*.+?\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*.+?\s*\|\s*$", line)
        if m:
            rows.append(m.groups())
    for r, (fid, qs, need, req, feat) in enumerate(rows, start=2):
        for col, v in zip("ABCDEFGHI", (fid, qs, None, None, need, req, feat, None, None)):
            put(ca, f"{col}{r}", v, MANUAL if v is None else None, wrap=True)
    widths(ca, {"A": 6, "B": 14, "C": 34, "D": 34, "E": 30, "F": 30, "G": 30, "H": 18, "I": 30})
    ca.freeze_panes = "C2"
    wb.properties.title = "MoveMinds survey responses (empty template)"
    wb.save(path)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--force", action="store_true", help="overwrite existing workbooks (loses typed data)")
    ap.add_argument("--out", type=Path, default=HERE)
    args = ap.parse_args(argv)
    for name, build in (("MoveMinds_Experiment.xlsx", build_experiment), ("MoveMinds_Survey.xlsx", build_survey)):
        path = args.out / name
        if path.exists() and not args.force:
            print(f"exists, not overwritten: {path} (use --force)")
            continue
        build(path)
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
