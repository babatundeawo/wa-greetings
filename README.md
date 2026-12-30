# Daily Greetings

A private WhatsApp greeting assistant. Each day it writes short, respectful greetings and prayers that fit the day of the week and the time of day. You tap one button and WhatsApp opens ready to send, without having to read the message first (open Preview if you want to read or edit it). It keeps track of who you have already greeted.

**Live site:** https://babatundeawo.github.io/wa-greetings/ (sign-in required)

![Today's summary, progress and contact list on desktop](public/screenshots/desktop.png)

<img src="public/screenshots/mobile.png" alt="The same screen on a phone, in dark theme at night" width="260">

*Screenshots use made-up names and numbers.*

## What it does

- Writes short, respectful messages in four small paragraphs: a warm greeting with no "sir" or "ma", the day with thanks to God, a short prayer, and a reminder of God's love and hope. The prayers say "God" and "Amen", so they suit Christian and Muslim contacts alike. Greeting and prayer use WhatsApp formatting (bold and italics), and your name is signed at the end.
- Builds each message from many sentences, so two people getting the same message is extremely unlikely.
- Has one switch for the app everyone uses (WhatsApp or WhatsApp Business), and a small switch on each card to make an exception (Android).
- Follows 2027: the January and February elections, Ramadan and the Eid days, exam season, school resumption, Easter, Christmas and the national days, plus a theme for each weekday and the first of the month. Islamic dates are approximate.
- Matches the wording to the time of day.
- Gives every phone number its own card, so a person with two numbers appears twice and each number is tracked separately.
- Moves a contact to Sent the moment you tap Send, with an Undo button, and keeps a history of every message, with the date and the app used. Open the clock button on a card for that number's history, or the list button at the top for recent activity.
- Sends through WhatsApp click-to-chat in one tap. Each card stays compact: the message is folded away, and the eye button opens it to preview or edit. You can also copy it.
- Tracks who has been greeted, with Pending, Sent and All views, label filters, search, and one-tap reset.
- Imports a Google Contacts CSV, puts each number into the form WhatsApp needs (country code, no spaces or stray zeros), lists any it cannot use, and shows what will change before saving.
- Works as an installable app on Android, desktop and iPhone, with a calm update prompt.
- Light and dark themes, keyboard friendly (press `/` to search), accessible, and fast on a phone.

## Privacy

- Your contacts live only in your private Firebase database. They are **never** in this repository.
- Only the owner's account can read or write them. The database rules check your user ID.
- Contacts are not stored on the device. Signing out or closing the app clears everything.
- The site asks search engines not to list it, and loads no third-party scripts or fonts except Firebase's own services (and Google reCAPTCHA if you switch on App Check).

## How it is built

Plain HTML, CSS and JavaScript, bundled by [esbuild](https://esbuild.github.io/) inside GitHub Actions. Hosted free on GitHub Pages. Sign-in and data use Firebase Authentication and Cloud Firestore on the free Spark plan. There is no server of your own to run.

| Folder or file | Purpose |
| --- | --- |
| `src/` | The app: page templates, `main.js`, the message writer (`messages.js`), the importer, the service worker |
| `src/styles/` | Design tokens and styles |
| `public/` | Files copied as they are: icons, manifest, screenshots, font licences |
| `scripts/` | `build.mjs` builds the site; `verify.mjs` checks the result |
| `firestore.rules` | The database rules you paste into Firebase |
| `docs/` | Step-by-step guides |
| `.github/workflows/` | Build, checks and publishing |

## Guides

- [First-time setup and moving to this version](docs/DEPLOYMENT.md)
- [Firebase setup, rules, secrets and App Check](docs/FIREBASE_SETUP.md)
- [Changing messages, colours and wording](docs/CUSTOMIZING.md)

## Credits

Fonts: [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) and [Instrument Sans](https://github.com/Instrument/instrument-sans), both under the SIL Open Font License (see `public/licenses/`). No licence has been chosen for the code; all rights reserved by the owner.
