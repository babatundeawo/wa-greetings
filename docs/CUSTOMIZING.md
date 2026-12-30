# Customizing

You can do all of this from the GitHub website: open a file, click the pencil icon, edit, then **Commit changes**. Wait about two minutes for the site to rebuild. After each change, open the site on your phone: you will see a **Refresh** bar. Tap it.

## Change the greeting wording

Open `src/messages.js`. Everything is a list of lines. Add a new one by copying a line inside the same square brackets, changing the words between the quote marks, and keeping the comma at the end. Each line sits between double quote marks ("like this"). Do not type a double quote mark inside the words; apostrophes are fine.

Every message has four short paragraphs, and the lists are grouped the same way, from the top of the file:

1. Greeting (shown in bold): `OPENERS`, `OPENER_ICONS`, `DAY_WISHES`. Keep it neutral, with no "sir" or "ma".
2. The day: `DAY_LEADS` (by weekday, 0 is Sunday) and `THANKS` (by time of day).
3. Prayer (shown in italics): `PRAYER_OPENINGS`, `WEEKDAY_PRAYERS`, `REQUESTS` and `AMENS`. Keep to "God", "Almighty" and "Amen" so it suits Christian and Muslim contacts alike.
4. Love and hope: `LOVE_LINES`, `HOPE_LINES`, `CLOSERS`.

The name under every message is `SIGNATURE`.

WhatsApp formatting: `*bold*` and `_italic_`. Never put a space just inside the marks, and never use `*` or `_` inside your own wording.

Special days and seasons are in `SPECIALS`. Each has a `name`, an optional `wish` (shown in bold), `leads` (replace the weekday line) and `prayers`. They are switched on by date in `FIXED_DAYS` (same date every year), `FIXED_SEASONS`, and the dated 2027 lists `ISLAMIC_2027`, `ELECTIONS_2027` and `OTHER_2027`. Easter, Palm Sunday, Good Friday, Pentecost, Mothering Sunday and Father's Day are worked out automatically.

Islamic dates follow the moon, so check them against Nigeria's announcement and edit `ISLAMIC_2027` if a date moves. The election dates follow INEC's revised timetable (16 January and 6 February 2027).

Special words you can use inside a message: `{Gm}` becomes "Good morning", "Good afternoon" or "Good evening" (`{gm}` is the lower-case form); `{tod}` becomes morning, afternoon or evening; `{day}` becomes the weekday; `{month}` becomes the month name.

## Choose WhatsApp or WhatsApp Business

Under the summary at the top, **Send everyone from** sets the app for all contacts at once (an Undo button appears, because it also clears any per-contact choices). To make an exception, use the small **WhatsApp | Business** switch on a contact's card. It works on Android, in Chrome or the installed app. iPhone and computers cannot be told which app to open, so they open your usual WhatsApp.

## History and Sent

Tapping **Send** moves that number to Sent at once and saves the message, the app and the time. Tap **Undo** in the notice to take it back. The clock button on a card shows everything sent to that number, and the list button at the top shows recent activity. The history is stored in the `sendLog` collection, which needs the updated database rules (see FIREBASE_SETUP.md, Part 3).

## People with more than one number

Each number has its own card, marked "Number 2 of 2", and is tracked separately. Nothing needs to be re-imported.

## Read or edit a message before sending

Each contact card stays short. Tap the eye button to open the message, read it and change it. Tap Send on WhatsApp without opening it if you do not need to read it.

## Change colours

Open `src/styles/tokens.css`. The two main colours are `--primary` (deep navy in the light theme, gold in the dark theme) and `--accent` (gold), once in the light block at the top and once in each dark block further down. If you change a colour, change it in all three places and check that text is still easy to read.

## Change the name

Search for "Daily Greetings" in `src/index.html`, `src/404.html`, `src/offline.html` and `public/manifest.webmanifest`, and edit each one.

## Stay signed in on your phone (optional)

By design the app signs you out whenever it closes. To remember sign-in instead, open `src/firebase.js`, replace both `inMemoryPersistence` with `browserLocalPersistence`. Be aware that this stores a sign-in token on that device.

## Update your screenshots

Take new screenshots, name them `desktop.png` and `mobile.png`, and upload them into `public/screenshots/` (use made-up contacts). Keep the sizes written in `public/manifest.webmanifest` in step with the new images.
