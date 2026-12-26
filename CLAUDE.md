# Heavy Duty Planner

A phone-friendly planner for a 12-week Mike Mentzer Heavy Duty programme: one full body week, then push, pull, legs. The goal is an Android app (APK) that logs offline and saves its records to the owner's Supabase database.

## How to work on this project

- The owner is learning to build in steps. Do one milestone, explain what was done and why in plain words, then stop and wait for their OK before starting the next.
- Don't make choices for the owner. If something isn't decided here (names, layouts, tools, accounts, settings), ask and wait for the answer.
- Keep the features, look, exercises and plan logic as they are unless the owner asks for a change.
- **This repo is public. Never commit a web app URL, a Supabase project URL or key, a token, a password or any personal data.** That includes real values in examples, tests, comments and commit messages.

## Stack

- Plain HTML, CSS and JavaScript. No framework, and no build step for the website.
- Supabase as the database and sign-in, on the Free plan. The app talks to it with plain `fetch`, no library.
- The Google Sheet and its Apps Script are the old database. The app no longer uses them; the owner keeps the Sheet as an old copy.
- Capacitor 9 wraps the same files into an Android app. GitHub Actions builds it; nothing is installed on the owner's laptop. Android 8 or newer.
- GitHub Pages for the website version, which the owner is keeping.

## Files

- `index.html`: the page, with the side menu and empty tab sections
- `style.css`: all styles
- `app.js`: plan logic, the Dashboard and the four tabs, the calendar, the menu and saving
- `muscles.js`: the Muscle groups page: each group's machines, instructions and pictures. Loaded before `app.js`
- `pictures/`: the owner's own drawings, made with Claude Design: a start and a finish for each exercise. New ones also go in `PICTURES` in `sw.js`
- `profile.js`: the Profile page and its progress records. Loaded after `app.js`
- `sync.js`: the Settings screen, the queue of changes, and syncing with the database. Loaded last
- `manifest.webmanifest`: the installed app's name, colours and icons
- `sw.js`: the service worker. Keeps a copy of the app's files on the phone so it opens offline
- `icons/`: `icon.svg` is the drawing; the PNGs are made from it. The maskable one has square corners, for Android to crop
- `capacitor.config.json`, `package.json`, `package-lock.json`: the Android app's settings and exact Capacitor versions
- `apk/`: `prepare.sh` makes the Android project, `sign.sh` signs the APK, `res/` has the Android icon and start-up screen (redraw `ic_plate.xml` if `icons/icon.svg` changes)
- `.github/workflows/build-apk.yml`: the build itself
- `supabase/schema.sql`: the tables and their security rules. The owner pastes it into Supabase's SQL Editor, so changes here only go live after they run it again. It must stay safe to run again without losing records
- `supabase/test.sql`: checks that strangers are kept out. The owner runs it after every change to `schema.sql`; it should say "All checks passed"
- `apps-script/Code.gs`: the old Google Sheet backend, not used by the app any more

Each tab has one render function in `app.js` (`renderHome`, `renderTrain`, `renderEat`, `renderRest`, `renderPlan`; `renderMuscles` is in `muscles.js`, `renderProfile` in `profile.js` and `renderSettings` in `sync.js`) that redraws it from the saved data.

The Dashboard (`home`) is the first page. Its cards open the page they are about. Dates are picked with `dateButton()`, the app's own calendar, not `<input type="date">`. For the date of birth it also has month and year lists. Notes are written on a full-screen page (`#noteBox`) that opens from `noteButton()` and saves as you type.

Movement is all in one block at the end of `style.css` (the owner's choices): buttons and cards shrink when pressed, pages fade and rise, and the menu, calendar, notes, folding cards and progress bars move smoothly. It is off when the phone is set to remove animations.

Profile (the owner's choices): it opens from the side menu. Current weight comes from Rest and the protein target from Eat; Profile only shows them. Progress records use the second set of each exercise from both plans: best lift, and improvements of the latest session over the one before.

## Android app

- App ID `io.github.hmza101.heavyduty`, name "Heavy Duty". **Never change the ID or the signing key**: either one makes updates impossible without uninstalling, which deletes unsynced data.
- The owner starts a build by hand: Actions > Build APK > Run workflow. It adds `heavy-duty-1.N.apk` to Releases, where N counts the builds. Run on a branch, it makes a test APK marked Pre-release, so the owner can try a pull request before merging it. Do not rename `build-apk.yml`, because that restarts the count.
- Updates are not automatic. The owner downloads the new APK and installs it over the old one. Their Samsung phone blocks this until Auto Blocker is paused; they turn it back on afterwards.
- `android/`, `www/` and `node_modules/` are made during the build and never committed.
- The signing key is the owner's. It is in the repo secrets `KEYSTORE_BASE64` and `KEYSTORE_PASSWORD`, with the owner's own copy outside this folder. Never commit it or ask for the password.
- Android cloud backup is off, so the sign-in stays on the phone.
- `IN_APK` in `app.js` is true inside the app. There, Export backup is hidden (the owner's choice) and the service worker is not used.
- The phone's Back button closes an open menu, calendar or note, then goes to the Dashboard, then leaves the app (the owner's choice).
- The app's storage is separate from the website's. Both sync with the same database.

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
- `profile`: `{name, birth, height, target, hasPhoto, photo}`. `photo` is a 400-pixel square JPEG as text
- `recovery`: by date: `{sleep, water, sore, weight, notes}`

Three more keys belong to `sync.js`: `mentzer-planner-photo-v1` (whether the photo still has to be sent or fetched), `mentzer-planner-sync-v1` (the last known copy of each record, when it changed, and whether it is waiting to be sent) and `mentzer-planner-connection-v1` (the project URL, public key, email and sign-in passes, on the device only; never the password).

## Syncing

- Every `save()` compares the planner with the last known records and queues what changed, so new features only need to call `save()`.
- It reads the database and sends changes when the app opens, comes back into view or comes back online. While in use, changes are sent 3 seconds after the last edit. Failures retry every minute.
- The newest change to each record wins. The first start dates and protein target are defaults with a 1970 stamp, so a new install never overwrites the database's.
- Records missing from the database are removed from the phone, unless they are still waiting to be sent. So a table must always be read to the end: Supabase sends at most 1,000 rows at a time, and only an empty page means the end.
- Signing in to a different project or account, or again after signing out, sends everything instead. This is also how the records are copied over from the Sheet.
- The pass from signing in lasts about an hour and renews itself. Each renewal works once, so open tabs take turns.
- Import merges the backup into the phone and database. Reset wipes both and is blocked offline.
- Syncing is silent: no pop-ups. The header label shows Synced, "N waiting", Failed or Not connected. Tapping it syncs now, and explains a failure.

## Database

Tables `settings`, `sessions`, `sets`, `food`, `recovery` and `profile`; `supabase/schema.sql` is the exact list.

- Only the owner uses the app. Their account is made in the Supabase dashboard, and new sign-ups are turned off.
- Every row has a `user_id`. Row Level Security lets an account see and change only its own rows; signed-out visitors get nothing.
- Only the public key goes in the app. The secret key bypasses every rule; Settings refuses it.
- Sessions are 1 to 72 in the database and 0 to 71 in the data; 37 to 72 are the current plan. Sets are 1 and 2 in the database and 0 and 1 in the app.
- `updated_at` decides which change is newer. A trigger skips an older change without an error; the app notices because the row is left out of the reply.
- Removing a food marks it `deleted`; the row stays.
- The photo is a file in the private `profile` storage bucket, as `USER_ID/photo.jpg`. Changing it counts as a change to the profile record, which is how other devices notice. It is sent just before that record, after everything else, so a failing photo never holds up the rest.
- The app draws the photo again before saving it, which removes hidden details such as location.
- A free project pauses after about a week without use. The owner resumes it at supabase.com. There are no automatic backups.

## Milestones

1. **Project setup** (done): public repo, separate files, this document.
2. **Google Sheet database** (done): agree the Sheet layout, write the Apps Script. Every request must carry a secret token that the script checks. Give set-up instructions.
3. **Connect the app, with offline logging** (done): a settings screen for the web app URL and token, stored only on the device. Queue changes offline, sync when online, and show synced, waiting or failed.
4. **Installable** (done): manifest, icon, service worker, GitHub Pages, and Android install steps. The app is called "Heavy Duty" under its icon. The owner also asked for the Dashboard, the calendar and the menu icons here.
5. **Android app** (done): a real APK instead of the home-screen website. Capacitor, built in the cloud by GitHub Actions, signed with the owner's key, downloaded from Releases.
6. **Test** (done, everything passed): on the APK, a short checklist for the owner's phone.
7. **New training plan** (done, merged): one full body week from 2026-12-28, then push, pull, legs. Test APKs can be built from a branch.
8. **Muscle groups tab** (done, merged): one card per muscle group, with its machines, pictures and instructions.
9. **App feel** (done, merged): no blue tap highlight, smooth animations, and a full-screen page for notes.
10. **Supabase database** (done): the tables, security rules and checks, run by the owner in Supabase.
11. **Switch syncing** (done, works on the owner's phone): sign-in instead of the token, and records copied from the phone to Supabase.
12. **Profile page** (built, waiting for the owner's phone test): name and photo, date of birth and height, target weight, and progress records worked out from the logged sessions.
13. **Test** (not started): on a test APK, before merging.
