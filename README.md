# TradeMap

A crafting map for **World of Warcraft: Forever**. Click any item, for example Linen Cloth, to see everything it crafts. Filter by profession so you only see First Aid and Tailoring, not Blacksmithing.

It's a static site with no server or build step, and it's hosted free on GitHub Pages.

## Features

- **Used in / Made from / Both**: what an item feeds into, what it's made from, or both. Recipes it's used in flow to the right and the materials it's made from sit to the left.
- **1 step / 2 steps**: follow the chain one more step (Linen Cloth > Bolt of Linen Cloth > Linen Bag).
- **Profession filters**: click a chip to toggle it. Double-click to show only that profession. Your filter choice is saved in the browser.
- **Whole map**: every recipe for the enabled professions as one network, like a citation map.
- **Side panel**: the same recipes as text, with skill levels (orange / green / gray) and reagent counts. Every item name is clickable.
- **Shareable links**: the URL holds the current item and filters, e.g. `#item=2589&p=129.197`.
- Press `/` to jump to search.

## Project layout

```
index.html            page
css/style.css         styles (dark theme, WoW item quality colors)
js/app.js             app logic
js/d3.min.js          D3 v7.9.0 (bundled so Pages has no CDN dependency, ISC license)
data/recipes.js       recipe data (generated, currently SAMPLE data)
tools/build_data.py   turns WoW client tables (CSV) into data/recipes.js
tests/make_sample_csv.py  writes the small sample CSV set used for testing
```

## Getting the real Forever data

The site ships with a small **sample** dataset of 36 Classic recipes, and the footer warns about it. To get the full Forever recipe list, including the 600+ new recipes, you build `data/recipes.js` from the game's own data tables. This step doesn't use Wowhead or any scraping.

### 1. Export these 6 tables as CSV

| Table | Used for |
|---|---|
| `SkillLine` | profession names |
| `SkillLineAbility` | which recipe belongs to which profession, plus skill levels |
| `SpellReagents` | reagents and counts |
| `SpellEffect` | which item a recipe creates and how many |
| `SpellName` | recipe names (enchants create no item) |
| `ItemSparse` | item names and quality |

Where to get them:
- **wow.export** (or WoW.tools local), pointed at your WoW: Forever install. Open the data table browser and export each table to CSV.
- **wago.tools**: if it lists the Forever build, open each table under DB2 and download it as CSV.

Put all six CSVs in one folder, e.g. `csv/`. That folder is git-ignored.

### 2. Build

```
python tools/build_data.py csv/ --build "1.60.x.xxxxx"
```

This writes `data/recipes.js` and prints counts, plus a warning if any item names are missing. It needs only Python 3, with no extra packages.

### 3. Spot-check, then push

Open `index.html` locally. It works straight from disk with no server needed. Check a few known recipes:
- Linen Cloth should show Linen Bandage (First Aid) and Bolt of Linen Cloth (Tailoring).
- Rough Dynamite should say **x2** (makes 2). If multi-output recipes show the wrong count, the `EffectBasePoints` handling in `build_data.py` needs adjusting for this client.

Commit `data/recipes.js` and push. Pages updates within a minute or two.

## Hosting on GitHub Pages

Repo **Settings > Pages > Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`. The site will be at `https://gm2-tiberius.github.io/TradeMap/`.

## Not included yet

- Item icons. The client tables only store icon file IDs, so icons would need a name lookup plus a host for the images.
- Required tools and stations (Blacksmith Hammer, anvil, Forever's campsite stations). These live in `SpellTotems` and related tables and could be added later.
- Recipe sources (trainer, vendor, drop, Waylaid Supplies).
