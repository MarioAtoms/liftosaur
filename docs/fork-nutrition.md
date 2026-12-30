# Strength and Honor nutrition

Nutrition adds recipes, a food diary, macros, NFC logging, a meal plan and a grocery list to the fork. It exists only in the web build made by `npm run build:pages`, because `NutritionLaunch_isAvailable` checks `OfflineFork_isEnabled`. The native apps get empty stand-ins from `src/nutrition/entry.native.tsx`.

Open it from **Nutrition** in the bottom bar, from the protein card on Home, or from **Me > Nutrition**. The bar button and the card can be switched off in **Nutrition > More > Preferences**.

## Where the data lives

- Nutrition has its own IndexedDB database, `strength-honor-nutrition`. Workout data stays in `keyval-store`, and nutrition code never writes there.
- A few display choices are copied to `localStorage` under `strength_honor_nutrition_prefs`, so the bottom bar and Home can read them before the nutrition code loads.
- The USDA key, if you enter one, stays in `localStorage` under `strength_honor_usda_key`. It is not in any backup.
- Each browser and each site address has its own database. A log made in Chrome does not show in another browser.
- There are no targets, schedules or body values in the code. The first-run screen asks for targets, and you can skip it.

The 44 recipes, their 88 foods and 2 usuals come from `src/nutrition/data/recipeSeed.json`. The app copies each one into the database once and remembers its id. Later versions add new ids only, so an edited or deleted recipe stays as you left it.

## Links

A link logs a meal or opens a screen. `<base>` is the app address, for example `https://<user>.github.io/liftosaur/app/`. **More > Links and shortcuts** shows links with your own address.

- `<base>?nutrition=today` opens Today.
- `<base>?nutrition=log&meal=<id>` logs a usual, a recipe or a food.
- `<base>?nutrition=log&recipe=<id>` and `<base>?nutrition=log&food=<id>` look in one list only.
- `<base>?nutrition=repeat-last` logs the last entry again.
- `<base>?nutrition=copy-yesterday` copies yesterday's entries to today.
- `<base>?nutrition=recipes`, `favorites`, `grocery`, `nfc`, `reports`, `plan` and `usuals` open those screens.
- `<base>?nutrition=recipe&id=<id>` opens one recipe.
- `<base>?nutrition=tag&id=<id>` runs what an NFC tag is set to do.

Three values can follow a `log` link: `servings=1.5`, `grams=200` and `section=lunch`. With both amounts, the app uses `grams`.

For a recipe, `grams` means the weight before cooking, water included. `grams=200&cooked=1` means the cooked weight. It needs the weight of the whole cooked batch, which you enter in the recipe editor. Without that weight, the app asks for an amount and logs nothing.

`meal=<id>` looks for the id in usuals first, then recipes, then foods.

### Other forms of the same links

- `<base>#/nutrition/log?meal=<id>` works everywhere, online and offline.
- `<base>nutrition/log?meal=<id>` works online through a page made by `scripts/nutritionPages.js`, and offline through the service worker.
- `<base>nutrition/recipes/<id>` has no page of its own on GitHub Pages. `404.html` sends it to the `#` form.

Use the `?nutrition=` form for tags and shortcuts. It is the shortest and needs no redirect.

### What happens when a link opens

1. `NutritionEntry_start` reads the address before the workout data loads.
2. The app checks the id and the amount. A bad link logs nothing and says why.
3. The database saves the entry and a stamp for that action in one transaction, so two open windows log it once.
4. The address changes back to `<base>`, so a reload or Back does not log again.
5. A banner shows the meal, the protein added and **Undo**. The What's new and tour screens wait until you leave Nutrition.

The same action within 10 seconds shows "Already logged just now". Change the 10 seconds in **Preferences > Logging**.

## NFC tags

Web NFC works in Chrome on Android. Other browsers show a message and still give the tag's link to copy.

1. Open **Nutrition > More > NFC tags** and tap **New tag**.
2. Name it, pick what it logs, and tap **Save and write the tag**.
3. Hold the top of the phone against the tag until the message changes.
4. Lock and unlock the phone, then tap the tag. Chrome opens the link and the meal is logged.

The tag holds only `?nutrition=tag&id=<id>`. You can change its meal in the app without writing it again. A tag that is switched off or deleted in the app logs nothing and says so. The app never makes a tag read-only.

Chrome blocks vibration on a page that nobody has touched yet. A tap that opens the app can therefore log without a buzz. The banner still shows.

## Phone shortcuts

A web app cannot make its own Android widget or Quick Settings tile. These tools can open a link for you. Copy the link from **More > Links and shortcuts** first. Menu names can change between versions.

### App icon

1. In Chrome, open the menu and tap **Add to Home screen**, then **Install**.
2. Press and hold the app icon.
3. Tap **Log smoothie**, **Log rice**, **Nutrition today**, **Grocery list** or **Recipes**. Drag one to the Home screen to pin it.

Android shows three or four of these, in the order of the manifest.

### MacroDroid

1. Add a macro. Pick the trigger **Shortcut Launched** for a Home screen icon, or **Quick Settings Tile** for a tile.
2. Pick the action **Open Website** and paste the link.
3. For an icon, press and hold the Home screen, open **Widgets**, and drag out MacroDroid's shortcut. For a tile, edit Quick Settings and drag in the MacroDroid tile.

### Samsung Modes and Routines

1. Open **Settings > Modes and Routines > Routines** and tap **+**.
2. Under **If**, pick **Start manually**, a time or a place.
3. Under **Then**, pick **Open an app or do an app action**, and choose the app shortcut or your MacroDroid shortcut.

### Google Assistant or Gemini

1. In the Google Home app, open **Automations** and tap **+**.
2. Set a starter phrase.
3. Add your own action, type "open", and paste the link. Assistant can ask you to unlock the phone.

### Shortcut widget apps

Any widget app that opens a web address works. Paste the link as the address, and let it open in the browser that holds your food log.

## Days and targets

`Target_dayType` picks the targets for a day in this order.

1. The type you chose for that day.
2. Training, when a workout was finished that day and **A finished workout makes it a training day** is on.
3. The type in your weekly schedule.

An empty target for training, walking or rest falls back to **Every day**. A day belongs to the phone's local calendar date. Averages use only days with entries, and skip days you left out.

## Backups and files

- **Me > Export data to JSON file** makes `liftosaur-YYYY-MM-DD.json` with an extra `nutrition` field. **Import data from JSON file** replaces workouts as before, then asks before it adds the nutrition part. An older file without the field leaves nutrition as it is.
- **Nutrition > More > Backup, export and import** makes `nutrition-YYYYMMDD.json`. Opening it adds what is new or newer by id. A switch chooses between the targets and settings in the file and the ones on this device. It starts on when this device still has the default settings. A shared recipe file never changes what you have. If you have a different copy of that recipe, the file's one comes in beside it with (shared) in its name. Foods you have keep your numbers. Rows that can't be read are listed and left out. An older file also brings back log entries that you deleted since. **Replace everything instead** is a separate choice and offers a backup first.
- **Nutrition > More > Deleted items** puts back a deleted recipe, usual, food or tag.
- The food log CSV has one row per entry: `id`, `date`, `time`, `meal`, `name`, `kind`, `ref_id`, `servings`, `grams`, `calories`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, `saturated_fat_g`, `estimated`, `incomplete`, `cooked`. `cooked` says `yes` when a recipe was logged by its cooked weight. `incomplete` names the nutrients that one of the foods had no value for. An empty cell means unknown, not zero.
- The workout CSV `liftosaur_YYYYMMDD.csv` did not change.
- The GitHub sync in `docs/fork-sync.md` does not include nutrition. `snapshot/storage.json` holds workouts only.

### Daily totals for another app

**Save daily totals for another app** makes `nutrition-summary-YYYYMMDD.json`. It has totals per day and no meal names.

```json
{
  "format": "strength-and-honor-nutrition-summary",
  "schemaVersion": 1,
  "exportedAt": "2020-01-02T12:00:00.000Z",
  "days": [
    {
      "date": "2020-01-01",
      "calories": 1,
      "protein": 2,
      "carbs": 3,
      "fat": 4,
      "fiber": 5,
      "satFat": null,
      "incomplete": ["satFat"],
      "workout": true
    }
  ]
}
```

`null` means no item had a value. `incomplete` lists nutrients where at least one item had no value, so the total is a minimum.

## Food data and credits

- The bundled foods come from USDA FoodData Central, which is public domain. A few condiments are rough estimates, and their entries say so.
- **More > Food data** opens a USDA JSON download or an Open Food Facts export. It keeps up to 20,000 foods from each file on the device.
- An online search runs only when you tap it. The USDA search needs your own key. The barcode lookup sends the barcode number to Open Food Facts.
- Open Food Facts data is under the Open Database License, credited in the app.
- All recipe numbers are estimates, and the app says so.

## The check-in link

**Preferences > Check-in link** adds a button that opens `<site>/log?a=<attribute>` or `<site>/log?task=<id>`. It is off until you turn it on and enter the site. It sends no meal names or amounts.

## Tests

- `npx mocha -r ts-node/register 'test/nutrition/*.test.ts'` checks the food math, links, NFC with a fake reader, day targets, the grocery list and backups.
- `npm run build:pages && npm run test:pages` opens the built site at phone size, logs through links, goes offline, and saves screenshots in `test-results/screenshots`. The **Nutrition** workflow runs both on each pull request.

Next: open **Nutrition > More > NFC tags** in Chrome on an Android phone and write one tag.
