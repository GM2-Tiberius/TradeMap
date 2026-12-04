#!/usr/bin/env python3
"""
Writes a small set of fake DB2-format CSVs (wago.tools column layout) built from
a handful of Classic recipes. Used to test build_data.py and to ship sample data
so the site works before real Forever data is exported.

Usage: python tests/make_sample_csv.py <out_folder>
"""
import csv
import os
import sys

ITEMS = {
    2589: ("Linen Cloth", 1), 2996: ("Bolt of Linen Cloth", 1), 2592: ("Wool Cloth", 1),
    2997: ("Bolt of Woolen Cloth", 1), 4306: ("Silk Cloth", 1), 4305: ("Bolt of Silk Cloth", 1),
    2320: ("Coarse Thread", 1), 2321: ("Fine Thread", 1), 1251: ("Linen Bandage", 1),
    2581: ("Heavy Linen Bandage", 1), 3530: ("Wool Bandage", 1), 3531: ("Heavy Wool Bandage", 1),
    6450: ("Silk Bandage", 1), 4238: ("Linen Bag", 1), 2580: ("Reinforced Linen Cape", 2),
    4307: ("Heavy Linen Gloves", 1), 4240: ("Woolen Bag", 1), 2570: ("Linen Cloak", 1),
    2770: ("Copper Ore", 1), 2771: ("Tin Ore", 1), 2840: ("Copper Bar", 1), 3576: ("Tin Bar", 1),
    2841: ("Bronze Bar", 1), 2835: ("Rough Stone", 1), 4357: ("Rough Blasting Powder", 1),
    4358: ("Rough Dynamite", 1), 4360: ("Rough Copper Bomb", 1), 4359: ("Handful of Copper Bolts", 1),
    2862: ("Rough Sharpening Stone", 1), 3470: ("Rough Grinding Stone", 1), 2853: ("Copper Bracers", 1),
    6217: ("Copper Rod", 1), 6218: ("Runed Copper Rod", 1), 10940: ("Strange Dust", 1),
    10938: ("Lesser Magic Essence", 2), 2934: ("Ruined Leather Scraps", 1), 2318: ("Light Leather", 1),
    2304: ("Light Armor Kit", 1), 2302: ("Handstitched Leather Boots", 1), 2672: ("Stringy Wolf Meat", 1),
    2678: ("Mild Spices", 1), 2680: ("Spiced Wolf Meat", 1), 2679: ("Charred Wolf Meat", 1),
    2447: ("Peacebloom", 1), 765: ("Silverleaf", 1), 2449: ("Earthroot", 1), 785: ("Mageroyal", 1),
    3371: ("Empty Vial", 1), 118: ("Minor Healing Potion", 1), 2454: ("Elixir of Lion's Strength", 1),
    2455: ("Minor Mana Potion", 1), 5997: ("Elixir of Minor Defense", 1),
}

# spell, name, skillline, (min, green, gray), creates (item, count) or None, reagents, enchant?
RECIPES = [
    (3275, "Linen Bandage", 129, (1, 30, 50), (1251, 1), [(2589, 1)], 0),
    (3276, "Heavy Linen Bandage", 129, (20, 50, 80), (2581, 1), [(2589, 2)], 0),
    (3277, "Wool Bandage", 129, (80, 115, 150), (3530, 1), [(2592, 1)], 0),
    (3278, "Heavy Wool Bandage", 129, (115, 150, 180), (3531, 1), [(2592, 2)], 0),
    (7928, "Silk Bandage", 129, (150, 180, 210), (6450, 1), [(4306, 1)], 0),
    (2963, "Bolt of Linen Cloth", 197, (1, 25, 50), (2996, 1), [(2589, 2)], 0),
    (2964, "Bolt of Woolen Cloth", 197, (75, 90, 110), (2997, 1), [(2592, 3)], 0),
    (3839, "Bolt of Silk Cloth", 197, (125, 135, 145), (4305, 1), [(4306, 4)], 0),
    (2387, "Linen Cloak", 197, (1, 35, 50), (2570, 1), [(2996, 1), (2320, 1)], 0),
    (3755, "Linen Bag", 197, (45, 70, 95), (4238, 1), [(2996, 3), (2320, 3)], 0),
    (2397, "Reinforced Linen Cape", 197, (60, 85, 110), (2580, 1), [(2996, 2), (2320, 3)], 0),
    (3840, "Heavy Linen Gloves", 197, (35, 60, 85), (4307, 1), [(2996, 2), (2320, 1)], 0),
    (3757, "Woolen Bag", 197, (80, 105, 130), (4240, 1), [(2997, 3), (2321, 1)], 0),
    (2657, "Smelt Copper", 186, (1, 25, 47), (2840, 1), [(2770, 1)], 0),
    (3304, "Smelt Tin", 186, (65, 70, 75), (3576, 1), [(2771, 1)], 0),
    (2659, "Smelt Bronze", 186, (65, 90, 115), (2841, 2), [(2840, 1), (3576, 1)], 0),
    (3918, "Rough Blasting Powder", 202, (1, 20, 40), (4357, 1), [(2835, 1)], 0),
    (3919, "Rough Dynamite", 202, (30, 60, 90), (4358, 2), [(4357, 2), (2589, 1)], 0),
    (3923, "Rough Copper Bomb", 202, (30, 60, 90), (4360, 2), [(2840, 1), (4357, 1), (4359, 1), (2589, 1)], 0),
    (3922, "Handful of Copper Bolts", 202, (30, 45, 60), (4359, 1), [(2840, 1)], 0),
    (2660, "Rough Sharpening Stone", 164, (1, 15, 35), (2862, 1), [(2835, 1)], 0),
    (3320, "Rough Grinding Stone", 164, (25, 45, 65), (3470, 1), [(2835, 2)], 0),
    (2663, "Copper Bracers", 164, (1, 20, 40), (2853, 1), [(2840, 2)], 0),
    (7818, "Copper Rod", 164, (1, 20, 40), (6217, 1), [(2840, 1)], 0),
    (7421, "Runed Copper Rod", 333, (1, 5, 10), (6218, 1), [(6217, 1), (10940, 1), (10938, 1)], 0),
    (7418, "Enchant Bracer - Minor Health", 333, (1, 70, 90), None, [(10940, 1)], 1),
    (7420, "Enchant Chest - Minor Health", 333, (15, 70, 90), None, [(10940, 1)], 1),
    (2881, "Light Leather", 165, (1, 20, 40), (2318, 1), [(2934, 3)], 0),
    (2152, "Light Armor Kit", 165, (1, 30, 45), (2304, 1), [(2318, 1)], 0),
    (2149, "Handstitched Leather Boots", 165, (10, 40, 55), (2302, 1), [(2318, 2), (2320, 1)], 0),
    (2538, "Charred Wolf Meat", 185, (1, 45, 65), (2679, 1), [(2672, 1)], 0),
    (2539, "Spiced Wolf Meat", 185, (10, 50, 70), (2680, 1), [(2672, 1), (2678, 1)], 0),
    (2330, "Minor Healing Potion", 171, (1, 55, 75), (118, 1), [(2447, 1), (765, 1), (3371, 1)], 0),
    (2329, "Elixir of Lion's Strength", 171, (1, 55, 75), (2454, 1), [(2449, 1), (765, 1), (3371, 1)], 0),
    (2331, "Minor Mana Potion", 171, (25, 65, 85), (2455, 1), [(785, 1), (765, 1), (3371, 1)], 0),
    (7183, "Elixir of Minor Defense", 171, (1, 55, 75), (5997, 1), [(765, 2), (3371, 1)], 0),
]


def write(folder, name, header, rows):
    with open(os.path.join(folder, name), "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(header)
        w.writerows(rows)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "sample_csv"
    os.makedirs(out, exist_ok=True)
    write(out, "ItemSparse.csv", ["ID", "Display_lang", "OverallQualityID"],
          [(i, n, q) for i, (n, q) in ITEMS.items()])
    write(out, "SpellName.csv", ["ID", "Name_lang"], [(r[0], r[1]) for r in RECIPES])
    write(out, "SkillLine.csv", ["ID", "DisplayName_lang", "CategoryID"], [
        (171, "Alchemy", 11), (164, "Blacksmithing", 11), (333, "Enchanting", 11), (202, "Engineering", 11),
        (165, "Leatherworking", 11), (197, "Tailoring", 11), (186, "Mining", 11), (185, "Cooking", 9),
        (129, "First Aid", 9)])
    write(out, "SkillLineAbility.csv",
          ["ID", "SkillLine", "Spell", "MinSkillLineRank", "TrivialSkillLineRankLow", "TrivialSkillLineRankHigh"],
          [(n + 1, r[2], r[0], *r[3]) for n, r in enumerate(RECIPES)])
    hdr = ["ID", "SpellID"] + [f"Reagent[{i}]" for i in range(8)] + [f"ReagentCount[{i}]" for i in range(8)]
    rows = []
    for n, r in enumerate(RECIPES):
        ids = [x[0] for x in r[5]] + [0] * (8 - len(r[5]))
        cnt = [x[1] for x in r[5]] + [0] * (8 - len(r[5]))
        rows.append([n + 1, r[0]] + ids + cnt)
    write(out, "SpellReagents.csv", hdr, rows)
    rows = []
    for n, r in enumerate(RECIPES):
        if r[4]:
            rows.append([n + 1, r[0], 0, 24, r[4][0], r[4][1]])
        else:
            rows.append([n + 1, r[0], 0, 53, 0, 0])
    write(out, "SpellEffect.csv", ["ID", "SpellID", "EffectIndex", "Effect", "EffectItemType", "EffectBasePoints"], rows)
    print(f"Sample CSVs written to {out}")


if __name__ == "__main__":
    main()
