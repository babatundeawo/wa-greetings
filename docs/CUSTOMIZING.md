# Customizing

You can do all of this from the GitHub website: open a file, click the pencil icon, edit, then **Commit changes**. Wait about two minutes for the site to rebuild. After each change, open the site on your phone: you will see a **Refresh** bar. Tap it.

## Change the greeting wording

Open `src/messages.js`. Everything is a list of lines. Add a new one by copying a line inside the same square brackets, changing the words between the quote marks, and keeping the comma at the end. Each line sits between double quote marks ("like this"). Do not type a double quote mark inside the words; apostrophes are fine.

Every message has four paragraphs, and the lists are grouped the same way, from the top of the file:

1. Salutation: `OPENERS`, `OPENER_ICONS`, `CHECKINS`, `SEASON_LINES`.
2. The day: `DAY_LEADS`, `SPECIAL_LEADS`, `MONTH_NOTES`, `THANKS`, plus the reflections in `GENERAL_REFLECTIONS`, `THEMES` (0 is Sunday), `NEW_MONTH_THEME` and `SPECIALS`.
3. Prayer: `PRAYER_OPENINGS`, the prayers inside each theme, `TIME_PRAYERS`, `REQUEST_FRAMES`, `PRAYER_REQUESTS` and `AMENS`. Each request must start with a verb (for example "keep us safe"), and every line in `AMENS` should mention Jesus' name.
4. Love and hope: `LOVE_LINES`, `HOPE_LINES`, `WELL_WISHES`, `CLOSERS`.

The name under every message is `SIGNATURE`.

Special days are dated in `FIXED_SPECIALS`; Easter is worked out automatically.

Special words you can use inside a message: `{tod}` becomes morning, afternoon or evening; `{wish}` becomes the day's greeting (for example "Happy Monday"); `{month}` becomes the month name.

## Choose WhatsApp or WhatsApp Business

Each contact card has a **WhatsApp | Business** switch. The choice is saved for that contact, and everyone starts on WhatsApp. It works on Android, in Chrome or the installed app. iPhone and computers cannot be told which app to open, so they open your usual WhatsApp.

## Read or edit a message before sending

Each contact card stays short. Tap the eye button to open the message, read it and change it. Tap Send on WhatsApp without opening it if you do not need to read it.

## Change colours

Open `src/styles/tokens.css`. The two main colours are `--primary` (indigo) and `--accent` (marigold), once in the light block at the top and once in each dark block further down. If you change a colour, change it in all three places and check that text is still easy to read.

## Change the name

Search for "Daily Greetings" in `src/index.html`, `src/404.html`, `src/offline.html` and `public/manifest.webmanifest`, and edit each one.

## Stay signed in on your phone (optional)

By design the app signs you out whenever it closes. To remember sign-in instead, open `src/firebase.js`, replace both `inMemoryPersistence` with `browserLocalPersistence`. Be aware that this stores a sign-in token on that device.

## Update your screenshots

Take new screenshots, name them `desktop.png` and `mobile.png`, and upload them into `public/screenshots/` (use made-up contacts). Keep the sizes written in `public/manifest.webmanifest` in step with the new images.

## WhatsApp status

The status button (dashed circle, top right) opens today's status. Pick **Personal**, **Techbase** or **KBI**, use the arrows to see other days, and tap **Another version** for a different wording of the same day.

WhatsApp does not let any app post a status for you. On Android the green button opens WhatsApp (Personal) or WhatsApp Business (Techbase, KBI) with the text ready; choose **My status**, then **Send**. On other devices it opens the share menu instead.

The wording lives in `src/status.js`: the personal lines are in `FAITH`, `MOTIVATION` and `EXTRA_SPECIALS`, and each business has its own `hooks` (by weekday), `spotlights` and `ctas` inside `BRANDS`. Business details such as the web addresses and KBI's phone number are in the `ctas` lists. Special days (Christmas, Easter and so on) come from the same list as your greetings, plus Palm Sunday, Mothering Sunday, Father's Day, Children's Day and Pentecost. Keep each line short: a status can hold 700 characters.
