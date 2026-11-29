"""E6: how many open state-funded schools have a usable Ofsted outcome?

Usage: python3 -I coverage.py <dir with latest.csv and gias.csv>
"""
import csv, sys
from collections import Counter
from datetime import datetime
from pathlib import Path

AREAS = ["Inclusion", "Curriculum and teaching", "Achievement", "Attendance and behaviour",
         "Personal development and wellbeing", "Leadership and governance"]
GRADES = {"1", "2", "3", "4"}
OEIF_SUB = ["Latest OEIF quality of education", "Latest OEIF behaviour and attitudes",
            "Latest OEIF personal development", "Latest OEIF effectiveness of leadership and management"]

def load(path, enc):
    with open(path, encoding=enc, newline="") as f:
        return list(csv.DictReader(f))

d = Path(sys.argv[1])
mi = {r["URN"]: r for r in load(d / "latest.csv", "utf-8-sig")}
gias = load(d / "gias.csv", "cp1252")
STATE_GROUPS = {"Local authority maintained schools", "Academies", "Free Schools", "Special schools"}
print("GIAS type groups:", Counter(r["EstablishmentTypeGroup (name)"] for r in gias if r["EstablishmentStatus (name)"].startswith("Open")))

def outcome(r):
    if r is None:
        return "not in Ofsted file"
    if any(r[a] in {"Exceptional", "Strong standard", "Expected standard", "Needs attention", "Urgent improvement"} for a in AREAS):
        return "report card"
    if r["Latest OEIF overall effectiveness"] in GRADES:
        return "legacy: overall grade"
    if any(r[a] in GRADES for a in OEIF_SUB):
        return "legacy: area grades only"
    if r["Ungraded inspection overall outcome"] not in ("", "NULL"):
        return "ungraded outcome only"
    return "no outcome"

def report(title, rows):
    c = Counter(outcome(mi.get(r["URN"])) for r in rows)
    n = len(rows)
    print(f"\n{title}: {n}")
    for k, v in c.most_common():
        print(f"  {k:28} {v:6}  {100*v/n:5.1f}%")

open_mi = [r for r in gias if r["EstablishmentStatus (name)"].startswith("Open") and r["URN"] in mi]
print("\nOfsted rows:", len(mi), "| matched to an open GIAS school:", len(open_mi))
print("GIAS groups of matched:", Counter(r["EstablishmentTypeGroup (name)"] for r in open_mi))
groups = STATE_GROUPS
state = [r for r in gias if r["EstablishmentStatus (name)"].startswith("Open")
         and r["EstablishmentTypeGroup (name)"] in groups and r["GOR (name)"] != "Wales (pseudo)"
         and r["PhaseOfEducation (name)"] in {"Primary", "Secondary", "Middle deemed primary", "Middle deemed secondary", "All-through"}]
report("Open state-funded mainstream-phase schools (England)", state)
for p in ("Primary", "Secondary"):
    report(p, [r for r in state if r["PhaseOfEducation (name)"] == p])
report("Croydon and Sutton", [r for r in state if r["LA (name)"] in {"Croydon", "Sutton"}])
print("\nmissing easting:", sum(not r["Easting"].strip() for r in state))

for label, col in (("report card", "Inspection start date"),
                   ("legacy graded", "Inspection start date of latest OEIF graded inspection")):
    ds = []
    for r in state:
        m = mi.get(r["URN"])
        if m and outcome(m).startswith(label.split()[0]):
            try: ds.append(datetime.strptime(m[col], "%d/%m/%Y"))
            except ValueError: pass
    ds.sort()
    print(f"{label} dates: n={len(ds)} first={ds[0]:%Y-%m-%d} median={ds[len(ds)//2]:%Y-%m-%d} last={ds[-1]:%Y-%m-%d}")
cards = [m for m in mi.values() if outcome(m) == "report card"]
print("\nreport cards with all six core areas graded:", sum(all(m[a] not in ("", "NULL", "9") for a in AREAS) for m in cards), "of", len(cards))
print("report cards also holding a legacy graded result:", sum(m["Latest OEIF overall effectiveness"] not in ("", "NULL") for m in cards))
print("legacy results inherited from a predecessor URN:", sum(m["Does the latest OEIF graded inspection relate to the URN of the current school?"] == "No" for m in mi.values()))

print("\nungraded-only outcomes:")
only = [mi[r["URN"]] for r in state if r["URN"] in mi and outcome(mi[r["URN"]]) == "ungraded outcome only"]
for k, v in Counter(m["Ungraded inspection overall outcome"] for m in only).most_common():
    print(f"  {v:5}  {k}")
print("ungraded-only that name Good or Outstanding:",
      sum(any(w in m["Ungraded inspection overall outcome"] for w in ("Good", "Outstanding")) for m in only), "of", len(only))
