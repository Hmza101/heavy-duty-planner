# Heavy Duty Planner

A phone-friendly planner for a 12-week Mike Mentzer Heavy Duty programme: one full body week, then push, pull, legs. The goal is an Android app (APK) that logs offline and saves its records to a Google Sheet in the owner's Google Drive.

## How to work on this project

- The owner is learning to build in steps. Do one milestone, explain what was done and why in plain words, then stop and wait for their OK before starting the next.
- Don't make choices for the owner. If something isn't decided here (names, layouts, tools, accounts, settings), ask and wait for the answer.
- Keep the features, look, exercises and plan logic as they are unless the owner asks for a change.
- **This repo is public. Never commit a web app URL, a token or any personal data.** That includes real values in examples, tests, comments and commit messages.

## Stack

- Plain HTML, CSS and JavaScript. No framework, and no build step for the website.
- Google Apps Script as the backend, inside the Sheet.
- A Google Sheet as the database.
- Capacitor 9 wraps the same files into an Android app. GitHub Actions builds it; nothing is installed on the owner's laptop. Android 8 or newer.
- GitHub Pages for the website version, which the owner is keeping.

## Files

- `index.html`: the page, with the side menu and empty tab sections
- `style.css`: all styles
- `app.js`: plan logic, the Dashboard and the four tabs, the calendar, the menu and saving
- `muscles.js`: the Muscle groups page: each group's machines, instructions and pictures. Loaded before `app.js`
- `pictures/`: the owner's own drawings, made with Claude Design: a start and a finish for each exercise. New ones also go in `PICTURES` in `sw.js`
- `sync.js`: the Settings screen, the queue of changes, and syncing with the Sheet. Loaded after `app.js`
- `manifest.webmanifest`: the installed app's name, colours and icons
- `sw.js`: the service worker. Keeps a copy of the app's files on the phone so it opens offline
- `icons/`: `icon.svg` is the drawing; the PNGs are made from it. The maskable one has square corners, for Android to crop
- `capacitor.config.json`, `package.json`, `package-lock.json`: the Android app's settings and exact Capacitor versions
- `apk/`: `prepare.sh` makes the Android project, `sign.sh` signs the APK, `res/` has the Android icon and start-up screen (redraw `ic_plate.xml` if `icons/icon.svg` changes)
- `.github/workflows/build-apk.yml`: the build itself
- `apps-script/Code.gs`: the backend. The owner pastes it into the Sheet's Apps Script editor, so changes here only go live after they paste it again and deploy a new version

Each tab has one render function in `app.js` (`renderHome`, `renderTrain`, `renderEat`, `renderRest`, `renderPlan`; `renderMuscles` is in `muscles.js` and `renderSettings` in `sync.js`) that redraws it from the saved data.

The Dashboard (`home`) is the first page. Its cards open the page they are about. Dates are picked with `dateButton()`, the app's own calendar, not `<input type="date">`. Notes are written on a full-screen page (`#noteBox`) that opens from `noteButton()` and saves as you type.

Movement is all in one block at the end of `style.css` (the owner's choices): buttons and cards shrink when pressed, pages fade and rise, and the menu, calendar, notes, folding cards and progress bars move smoothly. It is off when the phone is set to remove animations.

## Android app

- App ID `io.github.hmza101.heavyduty`, name "Heavy Duty". **Never change the ID or the signing key**: either one makes updates impossible without uninstalling, which deletes unsynced data.
- The owner starts a build by hand: Actions > Build APK > Run workflow. It adds `heavy-duty-1.N.apk` to Releases, where N counts the builds. Run on a branch, it makes a test APK marked Pre-release, so the owner can try a pull request before merging it. Do not rename `build-apk.yml`, because that restarts the count.
- Updates are not automatic. The owner downloads the new APK and installs it over the old one. Their Samsung phone blocks this until Auto Blocker is paused; they turn it back on afterwards.
- `android/`, `www/` and `node_modules/` are made during the build and never committed.
- The signing key is the owner's. It is in the repo secrets `KEYSTORE_BASE64` and `KEYSTORE_PASSWORD`, with the owner's own copy outside this folder. Never commit it or ask for the password.
- Android cloud backup is off, so the web app URL and token stay on the phone.
- `IN_APK` in `app.js` is true inside the app. There, Export backup is hidden (the owner's choice) and the service worker is not used.
- The phone's Back button closes an open menu, calendar or note, then goes to the Dashboard, then leaves the app (the owner's choice).
- The app's storage is separate from the website's. Both sync with the same Sheet.

## Publishing a new version of the website

- GitHub Pages serves the `main` branch at https://hmza101.github.io/heavy-duty-planner/, so a push to `main` is live within minutes.
- **Change `VERSION` in `sw.js` whenever any app file changes**, and add new files to `FILES` there. Without this, phones keep the old version.
- Updates are silent: they download in the background and appear after the app is fully closed and reopened.
- To test, use a local web server. The service worker does not run from a file opened directly.

## Plan logic

- 12 weeks, 3 sessions a week on days 0, 2 and 4 of each week: 36 sessions. The default start is Monday 2026-12-28.
- Week 1 is the learning phase: Full Body A, B, A, with Set 1 and Set 2. From week 2 it is Heavy Duty: Push, Pull, Legs, with Warm-up and Working set.
- The previous plan (workouts A and B alternating, learning phase in weeks 1-2) is kept as history. It is sessions 0 to 35 in the data and the current plan is 36 to 71. The app shows both as 1 to 36.
- The previous plan's logged sessions are in a folded list at the bottom of Plan. They do not count in the progress figures, but do fill in the last weights.
- Days since the last session count from the day it was marked done, not its planned date.

## Data

The planner's records are in `localStorage` under `mentzer-planner-v1`:

- `start`: the previous plan's start date, `YYYY-MM-DD`
- `planStart`: the current plan's start date
- `protein`: daily protein target in grams
- `sessions`: by session number, 0 to 71: `{sets, done, doneOn, note}`. `sets` is by exercise name, then `0-w`, `0-r`, `1-w`, `1-r` (first or second set, weight or reps)
- `food`: by date, a list of `{id, meal, name, kcal, protein}`
- `recovery`: by date: `{sleep, water, sore, weight, notes}`

Two more keys belong to `sync.js`: `mentzer-planner-sync-v1` (the last known copy of each record, when it changed, and whether it is waiting to be sent) and `mentzer-planner-connection-v1` (the web app URL and token, on the device only).

## Syncing

- Every `save()` compares the planner with the last known records and queues what changed, so new features only need to call `save()`.
- It reads the Sheet and sends changes when the app opens, comes back into view or comes back online. While in use, changes are sent 3 seconds after the last edit. Failures retry every minute.
- The newest change to each record wins. The first start dates and protein target are defaults with a 1970 stamp, so a new install never overwrites the Sheet's.
- Records missing from the Sheet are removed from the phone, unless they are still waiting to be sent. Connecting to a different URL sends everything instead.
- Import merges the backup into the phone and Sheet. Reset wipes both and is blocked offline.
- Syncing is silent: no pop-ups. The header label shows Synced, "N waiting", Failed or Not connected. Tapping it syncs now, and explains a failure: no connection, too slow, wrong kind of answer, blocked answer, or what the script reported.

## Google Sheet

One tab per kind of record, with the headings in row 1. `TABLES` at the top of `Code.gs` is the exact list.

| Tab | Unique by | Other columns |
|---|---|---|
| Settings | setting (`start_date`, `plan_start_date`, `protein_target_g`) | value, updated_at |
| Sessions | session (1 to 72) | week, phase, workout, done, done_on, note, updated_at |
| Sets | session, exercise, set_number | set_label, weight_kg, reps, updated_at |
| Food | id | date, meal, name, kcal, protein_g, deleted, updated_at |
| Recovery | date | sleep_hours, water_litres, soreness, body_weight_kg, notes, updated_at |

- Sessions are 1 to 72 in the Sheet and 0 to 71 in the data; 37 to 72 are the current plan. Sets are 1 and 2 in the Sheet and 0 and 1 in the app.
- `updated_at` is UTC, like `2026-12-25T18:40:05.123Z`. An older change never overwrites a newer one.
- Removing a food marks it `deleted`; the row stays.
- Requests are POSTs with a JSON body, `{token, action, records}`. The actions are `ping`, `read`, `save` and `reset`. The reply is `{ok: true, ...}` or `{ok: false, error}`.
- The token lives only in the script's Script properties, as `TOKEN`, and must be at least 32 characters.

## Milestones

1. **Project setup** (done): public repo, separate files, this document.
2. **Google Sheet database** (done): agree the Sheet layout, write the Apps Script. Every request must carry a secret token that the script checks. Give set-up instructions.
3. **Connect the app, with offline logging** (done): a settings screen for the web app URL and token, stored only on the device. Queue changes offline, sync when online, and show synced, waiting or failed.
4. **Installable** (done): manifest, icon, service worker, GitHub Pages, and Android install steps. The app is called "Heavy Duty" under its icon. The owner also asked for the Dashboard, the calendar and the menu icons here.
5. **Android app** (done): a real APK instead of the home-screen website. Capacitor, built in the cloud by GitHub Actions, signed with the owner's key, downloaded from Releases.
6. **Test** (done, everything passed): on the APK, a short checklist for the owner's phone.
7. **New training plan** (done, merged): one full body week from 2026-12-28, then push, pull, legs. Test APKs can be built from a branch.
8. **Muscle groups tab** (done, merged): one card per muscle group, with its machines, pictures and instructions.
9. **App feel** (built, waiting for the owner to test the APK): no blue tap highlight, smooth animations, and a full-screen page for notes.
