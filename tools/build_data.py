#!/usr/bin/env python3
"""
TradeMap - data builder.

Turns WoW client DB2 tables (exported as CSV) into data/recipes.js for the site.

Needed CSVs in the input folder (names are case-insensitive):
    SkillLine.csv          profession names
    SkillLineAbility.csv   which spell belongs to which profession + skill levels
    SpellReagents.csv      reagents and counts per spell
    SpellEffect.csv        which item a spell creates (and how many)
    SpellName.csv          spell names (used for enchants, which create no item)
    ItemSparse.csv         item names and quality

Export them from your WoW: Forever install with wow.export (Data Tables -> Export CSV)
or download them from wago.tools if it lists the Forever build.

Usage:
    python tools/build_data.py <csv_folder> [-o data/recipes.js] [--build "1.60.1.12345"]
"""

import argparse
import csv
import json
import os
import re
import sys
from datetime import datetime, timezone

# Known profession skill lines (Classic / Forever IDs).
PROFESSIONS = {
    171: ("Alchemy", "#3fb6e8"),
    164: ("Blacksmithing", "#aeb6c4"),
    333: ("Enchanting", "#b07cf0"),
    202: ("Engineering", "#f0a030"),
    165: ("Leatherworking", "#c08850"),
    197: ("Tailoring", "#e86fa8"),
    186: ("Mining", "#8fb35f"),
    185: ("Cooking", "#e8d24a"),
    129: ("First Aid", "#e85a5a"),
    356: ("Fishing", "#4a86e8"),
    40: ("Poisons", "#55d68a"),
    182: ("Herbalism", "#3fd1a0"),
    393: ("Skinning", "#d98c6a"),
}

# SpellEffect.Effect values that produce an item.
EFFECT_CREATE_ITEM = {24, 157}
EFFECT_ENCHANT = {53, 54}


def norm(key):
    """'Reagent[0]' / 'Reagent_0' / 'reagent0' style headers -> 'reagent_0'."""
    k = key.strip().lower()
    k = re.sub(r"\[(\d+)\]", r"_\1", k)
    return k


def load(folder, name, required=True):
    target = name.lower() + ".csv"
    for f in os.listdir(folder):
        if f.lower() == target:
            with open(os.path.join(folder, f), newline="", encoding="utf-8-sig") as fh:
                rows = []
                for row in csv.DictReader(fh):
                    rows.append({norm(k): v for k, v in row.items() if k is not None})
                print(f"  {f}: {len(rows)} rows")
                return rows
    if required:
        sys.exit(f"Missing {name}.csv in {folder}")
    print(f"  {name}.csv not found (optional, skipped)")
    return []


def num(v, default=0):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return default


def first(row, *keys, default=""):
    for k in keys:
        if k in row and row[k] not in (None, ""):
            return row[k]
    return default


def color_for(skill_id):
    h = (skill_id * 47) % 360
    return f"hsl({h},65%,60%)"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv_folder")
    ap.add_argument("-o", "--out", default=os.path.join(os.path.dirname(__file__), "..", "data", "recipes.js"))
    ap.add_argument("--build", default="", help="Client build string shown in the site footer")
    ap.add_argument("--sample", action="store_true", help="Flag the output as sample data")
    args = ap.parse_args()

    print("Reading CSVs...")
    skill_lines = load(args.csv_folder, "SkillLine", required=False)
    sla = load(args.csv_folder, "SkillLineAbility")
    reagents = load(args.csv_folder, "SpellReagents")
    effects = load(args.csv_folder, "SpellEffect")
    spell_names = load(args.csv_folder, "SpellName")
    items_sparse = load(args.csv_folder, "ItemSparse")

    # Profession list. Forever also has empty duplicate skill lines (2937+), racials and
    # riding in the same categories, so only the known IDs are used.
    profs = {sid: {"n": n, "c": c} for sid, (n, c) in PROFESSIONS.items()}
    for row in skill_lines:
        sid = num(row.get("id"))
        name = first(row, "displayname_lang", "displayname")
        if sid in profs and name:
            profs[sid]["n"] = name

    spell_name = {num(r.get("id")): first(r, "name_lang", "name") for r in spell_names}

    spell_reagents = {}
    for r in reagents:
        sid = num(first(r, "spellid", "spell"))
        lst = []
        for i in range(8):
            item = num(r.get(f"reagent_{i}"))
            cnt = num(r.get(f"reagentcount_{i}"))
            if item > 0 and cnt > 0:
                lst.append([item, cnt])
        if lst:
            spell_reagents[sid] = lst

    spell_creates = {}
    spell_is_enchant = set()
    for e in effects:
        sid = num(first(e, "spellid", "spell"))
        eff = num(e.get("effect"))
        if eff in EFFECT_CREATE_ITEM:
            item = num(e.get("effectitemtype"))
            if item > 0 and sid not in spell_creates:
                bp = num(first(e, "effectbasepointsf", "effectbasepoints", default="1"), 1)
                spell_creates[sid] = [item, max(1, bp)]
        elif eff in EFFECT_ENCHANT:
            spell_is_enchant.add(sid)

    item_info = {}
    for r in items_sparse:
        iid = num(r.get("id"))
        name = first(r, "display_lang", "display", "name_lang", "name")
        if iid and name:
            item_info[iid] = {"n": name, "q": num(first(r, "overallqualityid", "quality", default="1"), 1)}

    recipes = []
    seen = set()
    used_items = set()
    used_profs = set()
    dropped = 0
    for a in sla:
        skill = num(a.get("skillline"))
        spell = num(a.get("spell"))
        if skill not in profs or spell in seen or spell not in spell_reagents:
            continue
        seen.add(spell)
        out = spell_creates.get(spell)
        # Old or unused recipes reference items that don't exist in this client: skip them.
        ids = [i for i, _ in spell_reagents[spell]] + ([out[0]] if out else [])
        if any(i not in item_info for i in ids):
            dropped += 1
            continue
        rec = {
            "id": spell,
            "n": spell_name.get(spell, f"Spell {spell}"),
            "p": skill,
            "s": [num(a.get("minskilllinerank")),
                  num(a.get("trivialskilllineranklow")),
                  num(a.get("trivialskilllinerankhigh"))],
            "r": spell_reagents[spell],
        }
        if out:
            rec["o"] = out
            used_items.add(out[0])
        elif spell in spell_is_enchant:
            rec["e"] = 1
        for it, _ in rec["r"]:
            used_items.add(it)
        used_profs.add(skill)
        recipes.append(rec)

    items = {}
    missing = 0
    for iid in sorted(used_items):
        if iid in item_info:
            items[str(iid)] = item_info[iid]
        else:
            items[str(iid)] = {"n": f"Item {iid}", "q": 1}
            missing += 1

    recipes.sort(key=lambda r: (r["p"], r["s"][0], r["n"]))
    data = {
        "meta": {
            "build": args.build,
            "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "sample": bool(args.sample),
            "recipes": len(recipes),
            "items": len(items),
        },
        "professions": {str(k): v for k, v in profs.items() if k in used_profs},
        "items": items,
        "recipes": recipes,
    }

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        fh.write("window.GLS_CRAFT_DATA=")
        json.dump(data, fh, separators=(",", ":"), ensure_ascii=False)
        fh.write(";\n")

    print(f"\nWrote {args.out}")
    print(f"  {len(recipes)} recipes, {len(items)} items, {len(used_profs)} professions")
    print(f"  {dropped} recipes skipped (items missing from this client)")
    if missing:
        print(f"  WARNING: {missing} items had no name in ItemSparse.csv")


if __name__ == "__main__":
    main()
