---
name: heavy-duty-reference
description: Reference for the Heavy Duty planner - files and what each does, the Android build, publishing the website, plan logic, the localStorage data, syncing, the Supabase database and past milestones. Load before any code change, a build or release, a database change, or a question about how the app works.
---

# Heavy Duty planner reference

Moved out of CLAUDE.md so it loads only when needed. Keep it up to date on the same branch as the change.

## Files

- `index.html`: the page, with the side menu and empty tab sections
- `style.css`: all styles
- `app.js`: plan logic, the Dashboard and its tabs, the meals history, the Sleep page and a stalled lift's page, the calendar, the menu and saving
- `muscles.js`: the Muscle groups page: each group's machines, instructions and pictures. Loaded before `app.js`. `move` adds a moving picture (`NAME-move.svg`); a phone set to remove animations shows the finish drawing instead
- `pictures/`: my own drawings, made with Claude Design: a start and a finish for each exercise. The six for the Heavy Duty workouts and the two moving ones were drawn by Claude Code in the same style, approved by me. New ones also go in `PICTURES` in `sw.js`, and moving ones in `MOVING`
- `tempo.js`: the tempo counter: its timing, voice, beeps and page, and the rest guide after each set. Loaded after `app.js`
- `profile.js`: the Profile page and its progress records. Loaded after `app.js`
- `sync.js`: the Settings screen, the queue of changes, and syncing with the database. Loaded last
- `manifest.webmanifest`: the installed app's name, colours and icons
- `sw.js`: the service worker. Keeps a copy of the app's files on the phone so it opens offline
- `icons/`: `icon.svg` is the drawing; the PNGs are made from it. The maskable one has square corners, for Android to crop
- `capacitor.config.json`, `package.json`, `package-lock.json`: the Android app's settings and exact Capacitor versions
- `apk/`: `prepare.sh` makes the Android project, `sign.sh` signs the APK, `RestTimer.java` and `WorkoutService.java` are the workout notification, `MainActivity.java` is Capacitor's start-up file plus the line that adds it, `res/` has the Android icon and start-up screen (redraw `ic_plate.xml` if `icons/icon.svg` changes)
- `.github/workflows/build-apk.yml`: the build itself
- `supabase/schema.sql`: the tables and their security rules. I paste it into Supabase's SQL Editor, so changes here only go live after I run it again. It must stay safe to run again without losing records
- `supabase/test.sql`: checks that strangers are kept out. I run it after every change to `schema.sql`; it should say "All checks passed"
- `apps-script/Code.gs`: the old Google Sheet backend, not used by the app any more

Each tab has one render function in `app.js` (`renderHome`, `renderTrain`, `renderPlan`; `renderMuscles` is in `muscles.js`, `renderProfile` in `profile.js` and `renderSettings` in `sync.js`) that redraws it from the saved data.

The top of the app shows the name of the page I am on (`#pageName`), taken from its menu entry, and full-screen pages show their own (my choice).

The Dashboard (`home`) is the first page. Its cards open the page they are about, except Recovery, which only shows its numbers (my choice). Dates are picked with `dateButton()`, the app's own calendar, not `<input type="date">`. For the date of birth it also has month and year lists. Notes are written on a full-screen page (`#noteBox`) that opens from `noteButton()` and saves as you type. While any page, menu or pop-up is open on top, the page behind cannot scroll and shows no scroll bar (my choice).

Movement is all in one block at the end of `style.css` (my choices): buttons and cards shrink when pressed, pages fade and rise, and the menu, calendar, notes, folding cards and progress bars move smoothly. It is off when the phone is set to remove animations.

Profile (my choices): it opens from the side menu. Current weight shows the latest body weight, and typing in it saves today's. Progress records use the second set of each exercise from both plans: best lift, and improvements of the latest session over the one before.

## Android app

- App ID `io.github.hmza101.heavyduty`, name "Heavy Duty". **Never change the ID or the signing key**: either one makes updates impossible without uninstalling, which deletes unsynced data.
- I start a build by hand: Actions > Build APK > Run workflow. It adds `heavy-duty-1.N.apk` to Releases, where N counts the builds. Run on a branch, it makes a test APK marked Pre-release, so I can try a pull request before merging it. Do not rename `build-apk.yml`, because that restarts the count.
- Updates are not automatic. I download the new APK and install it over the old one. My Samsung phone blocks this until Auto Blocker is paused; I turn it back on afterwards.
- `android/`, `www/` and `node_modules/` are made during the build and never committed.
- The signing key is mine. It is in the repo secrets `KEYSTORE_BASE64` and `KEYSTORE_PASSWORD`, with my own copy outside this folder. Never commit it or ask for the password.
- Android cloud backup is off, so the sign-in stays on the phone.
- `IN_APK` in `app.js` is true inside the app. There, Export backup is hidden (my choice) and the service worker is not used.
- The phone's Back button stops the tempo counter, ends the rest, closes an open menu, calendar, note or pop-up, then goes to the Dashboard, then leaves the app (my choice).
- The tempo counter speaks with the phone's own voice, through `@capacitor-community/text-to-speech`, because Android has no speech in an app's web page. The website uses the browser's voice.
- The app's storage is separate from the website's. Both sync with the same database.

## Publishing a new version of the website

- GitHub Pages serves the `main` branch at https://hmza101.github.io/heavy-duty-planner/, so a push to `main` is live within minutes.
- **Change `VERSION` in `sw.js` whenever any app file changes**, and add new files to `FILES` there. Without this, phones keep the old version.
- Updates are silent: they download in the background and appear after the app is fully closed and reopened.
- To test, use a local web server. The service worker does not run from a file opened directly.

## Plan logic

- A loop of three workouts on Monday, Wednesday and Friday, always those days: Chest and back, Legs and abs, Shoulders and arms. No end date. The default start is Monday 2027-01-04; a start on another day moves to the next gym day.
- Going or skipping (my choices): on a gym day a pop-up shows the next workout each time the app opens, until I answer or train. Going opens Train, and the Dashboard card says I'm going until the session is done. Skipping asks first and can't be undone. Closing the pop-up changes nothing.
- The next workout is always the first one not marked done. Skipping, or not answering, moves it to the next gym day with everything after it, so no workout is lost. Plan shows a row for each skipped day, but not for days without an answer.
- `schedule()` has the real dates and weeks of the current plan: the day a session was done, or the gym day it is on now. `sessionAt()` gives the dates and weeks as if nothing was ever skipped. The database's `week` comes from `sessionAt()`, so skipping never changes old records.
- One working set to failure per exercise, saved as the second set. `into` in `WORKOUTS` marks an exercise that goes straight into the next with no rest. The 5-minute cardio warm-up is only a line of text.
- Target reps (my choices): 6–10 for upper body, Deadlift included, and 12–20 for legs, calves and abs. `reps` in `WORKOUTS` holds the range for the whole workout. Train shows it in grey after each exercise name, only for the current plan. It is only text and does not limit what I log.
- Progression (my choices): a line in Train and a Dashboard card, worked out by `advice()`. At the top of the rep range (10, or 20 for legs, calves and abs) it says to go up 10%, to the nearest 2.5 kg and at least one step. No gain twice in a row is a stall: more rest for that group. Two more with no gain: negatives or forced reps, but only after the test month (4 weeks from the plan's start; Continue on the check-in does not extend it). A gain is more weight, or more reps at the same weight. Only current-plan sessions marked done, with weight and reps, and not warm-up week. It is only advice and nothing is saved.
- Extra rest (my choices): when a lift in today's workout has just stalled, the going or skipping pop-up names it and offers "Rest one more day" in place of Skipping. It is a normal skip, so everything moves back one gym day and no group gets less rest. Offered once per stall (`restFor()`). Swapping two workouts was turned down, because the other group would get less rest.
- Monthly body weight (my choices): a log only. It never changes weights or progression advice, so `advice()` must not read it. From the 1st of each month a Dashboard card asks for it (in the morning, before eating) until there is one. It is saved as that day's body weight, as is the weight typed in Profile, and a month's weight is the first one logged that month. Next to every stall (Progression card, Train, gym-day pop-up) a small grey line shows the last month logged and the change from the month before it. It never compares across a missed month, but says there is no weight for it. The Recovery card on the Dashboard always shows the change under "Latest body weight"; after a later weigh-in in the same month it names the month's weight too, because the change is about that one.
- Warm-up weights (my choices): one grey line on the first exercise of each muscle group, and on Deadlift (`warm` in `WORKOUTS`), for the current plan only. About 70% of the working weight for 7–10 reps, then about 90% for 2–3, each to the nearest 2.5 kg. It uses today's weight, else the last one logged, and shows nothing without one. A set that rounds to 0, to the next set or to the working weight is left out. Nothing is saved.
- Tempo counter (my choices): a Start button on each exercise of the current plan opens a full-screen page. It says 3, 2, 1, go, then each rep is 4 seconds up, 2 hold, 4 down, with a beep every second. The rep's number is spoken on the last second of Down, and the rep counts from then. Stopping shows the reps and puts them in the reps box without a message, over any number already there; 0 reps changes nothing. The page then asks for the weight, because I only know it while I am still at the machine; for the first exercise of a superset it asks after the second one. It saves as I type, goes into the weight box in Train, and can be left empty. Back stops the count first.
- Rest guide (my choices): stopping the tempo counter with at least 1 rep moves on to the next exercise in the plan's order. Inside a superset (`into`) it says Go and shows the second exercise, with no timer. After a superset or a single exercise, a 1-minute rest (`REST` in `tempo.js`) counts down with the weight boxes and Skip rest; the voice says 3, 2, 1, Go. The next exercise always waits for a tap on Start. After the last one: no rest, "Workout finished", and I still mark the session done myself. Typing reps by hand starts nothing.
- Workout notification (my choices, APK only): the count, beeps and voice go on while the phone is locked or another app is open. `WorkoutService.java` keeps the app running for that, from Start until the counter page closes, and Android requires its notification to show the whole time. It has Stop during a set and Start when an exercise is waiting, and during a rest the time is in its title, because Samsung's pill shows no clock of its own. `tempo.js` does all the counting; `RestTimer.java` connects the two, and sends a pulse ten times a second because Android slows a hidden page's timers. The notification makes no sound: the voice says 3, 2, 1, Go. Android asks for permission once, at the first Start. It has normal importance with its sound off, because phones can keep "silent" ones off the lock screen. In Samsung's Now Bar (the pill) it needs "Live notifications for all apps" in Developer options. Do not use the `ongoingActivityNoti.automation` label instead: it worked, but showed Gemini's name and icon. On the website, leaving the page still stops the count.
- The palms-up pulldown has two names, one per workout, so each keeps its own last weight and best lift (my choice).
- Food check-ins (my choices): taps only, and nothing is ever worked out from them: no calories, protein, averages or totals. A Dashboard card, "How many real meals today?", has four stops on a line that fills. I can tap it all day and change it until midnight; 4 shows a tick, and tapping the chosen stop again clears the day. A day without an answer stays empty and is not asked about later. "Did you eat in the last two hours?" comes right after Going, in the same pop-up, or else at the first Start in Train (`askAte()`). Closing it goes on without saving; after Going it is asked once more at the first Start, then not again that day. The card's title opens a full-screen history (`#meals`), week by week, with each workout done and its Yes, No or No answer. Today's Yes or No can be switched there.
- Morning check-in (my choices): a Dashboard card, "How did you sleep?", with no pop-up. It opens the Sleep page (`#sleep`): a circle that fills by itself, full at 8 hours, with minus and plus for half an hour, how fresh I feel from 1 to 5, a note ("How do you feel?") and today's water in quarter litres, above a history week by week. Under each week, small lines show each day's water and note, only to read. The first tap on plus is half an hour. Below half an hour clears the hours, and tapping the chosen freshness again clears it. Only today can be changed; filling in past days was turned down. A night is saved under the day I wake up, and a new day starts at midnight.
- A stall next to sleep (my choices): a box under a stalled lift, on the Dashboard and in Train, with the average sleep and freshness of the sessions with no gain and of the ones in a row just before them where it went up (`stallNights()`). It uses the day each session was marked done, leaves out mornings without an answer, and shows only once both lines have one. It never says sleep caused the stall, and `advice()` must not read sleep. Tapping it opens the lift's own page (`#lift`) with every session. Sleep is not shown next to lifts anywhere else. A stalled lift's Start button says "Train anyway" and does the same as Start: rest is never forced.
- Colours always come from the app's theme, the variables at the top of `style.css` (my choice). Sleep, meals and going up in the stall box are orange; no gain is grey.
- The Rest page was removed (my choice). Its soreness numbers are kept in the data, the database and backups, but no page shows them.
- The Eat page, with calories and protein, was removed (my choice). Its foods and the protein target are kept in the data, the database and backups, but no page shows them.
- New layouts are designed in Claude Design first, with a few options for me to pick from (my choice).
- Check-in (my choice): a Dashboard card, first 4 weeks after the start, with Continue or Switch. Continue changes nothing and shows the card again 4 weeks later. Switch only says to tell Claude the new plan, because there is no other plan yet. A new start date moves the check-in to 4 weeks after it.
- `schedule()` lists the plans up to the next check-in, always with the coming week, the next session and everything logged.
- Two previous plans are kept as history, 12 weeks each, shown as 1 to 36. Sessions 0 to 35: workouts A and B alternating, learning phase in weeks 1-2. Sessions 36 to 71: one full body learning week, then Push, Pull, Legs. The learning phase has Set 1 and Set 2, the rest Warm-up and Working set. The current plan is 72 and up.
- The previous plans' logged sessions are in a folded list at the bottom of Plan. They do not count in the progress figures, but do fill in the last weights.
- Warm-up week tag (my choice): marks a session as not Heavy Duty. Sessions from 2026-12-25 to 2027-01-01 get it by themselves, by the day they were done, or their planned date if not marked done. The tick box in Train sets or removes it on any session. Tagged sessions count in the total on Profile and still give the last weights, but not in this plan's sessions done, best lifts or improvements.
- Days since the last session count from the day it was marked done, not its planned date.

## Data

The planner's records are in `localStorage` under `mentzer-planner-v1`:

- `start`: the first plan's start date, `YYYY-MM-DD`
- `planStart`: the second plan's (push, pull, legs) start date
- `splitStart`: the current plan's start date
- `checkIn`: the day the check-in card shows next
- `protein`: daily protein target in grams, not shown any more
- `sessions`: by session number, from 0: `{sets, done, doneOn, note, warmUp}`. `warmUp` is only there once the tag was ticked, unticked or read from the database; `isWarmUp()` works it out otherwise. `sets` is by exercise name, then `0-w`, `0-r`, `1-w`, `1-r` (first or second set, weight or reps)
- `food`: by date, a list of `{id, meal, name, kcal, protein}`, from the old Eat page, not shown any more
- `profile`: `{name, birth, height, target, hasPhoto, photo}`. `photo` is a 400-pixel square JPEG as text
- `recovery`: by date: `{sleep, water, sore, weight, notes, fresh}`. `fresh` is 1 to 5, or empty or null without an answer
- `gymDays`: by date: `{n, choice}`, the session and `going` or `skipping`
- `foodChecks`: by date: `{meals, ate, n}`: 1 to 4 meals, true or false for eating in the two hours before the workout, and the session that was asked about. A missing answer is empty or null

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

Tables `settings`, `sessions`, `sets`, `food`, `recovery`, `gym_days`, `food_checks` and `profile`; `supabase/schema.sql` is the exact list.

- Only I use the app. My account is made in the Supabase dashboard, and new sign-ups are turned off.
- Every row has a `user_id`. Row Level Security lets an account see and change only its own rows; signed-out visitors get nothing.
- Only the public key goes in the app. The secret key bypasses every rule; Settings refuses it.
- Sessions count from 1 in the database and from 0 in the data; the current plan is 73 and up in the database, with no highest number. Sets are 1 and 2 in the database and 0 and 1 in the app.
- `warm_up` on `sessions` is empty for rows saved before the tag existed. The app reads the database first and only then sends their tags, so an old copy never overwrites newer records. Do the same for any column added later, as `loadSync()` does for `freshness` on `recovery`.
- `updated_at` decides which change is newer. A trigger skips an older change without an error; the app notices because the row is left out of the reply.
- Removing a food marks it `deleted`; the row stays.
- The photo is a file in the private `profile` storage bucket, as `USER_ID/photo.jpg`. Changing it counts as a change to the profile record, which is how other devices notice. It is sent just before that record, after everything else, so a failing photo never holds up the rest.
- The app draws the photo again before saving it, which removes hidden details such as location.
- A free project pauses after about a week without use. I resume it at supabase.com. There are no automatic backups.

## Milestones

1. **Project setup** (done): public repo, separate files, this document.
2. **Google Sheet database** (done): agree the Sheet layout, write the Apps Script. Every request must carry a secret token that the script checks. Give set-up instructions.
3. **Connect the app, with offline logging** (done): a settings screen for the web app URL and token, stored only on the device. Queue changes offline, sync when online, and show synced, waiting or failed.
4. **Installable** (done): manifest, icon, service worker, GitHub Pages, and Android install steps. The app is called "Heavy Duty" under its icon. I also asked for the Dashboard, the calendar and the menu icons here.
5. **Android app** (done): a real APK instead of the home-screen website. Capacitor, built in the cloud by GitHub Actions, signed with my key, downloaded from Releases.
6. **Test** (done, everything passed): on the APK, a short checklist for my phone.
7. **New training plan** (done, merged): one full body week from 2026-12-28, then push, pull, legs. Test APKs can be built from a branch.
8. **Muscle groups tab** (done, merged): one card per muscle group, with its machines, pictures and instructions.
9. **App feel** (done, merged): no blue tap highlight, smooth animations, and a full-screen page for notes.
10. **Supabase database** (done, merged): the tables, security rules and checks, run by me in Supabase.
11. **Switch syncing** (done, merged): sign-in instead of the token, and records copied from the phone to Supabase.
12. **Profile page** (done, merged): name and photo, date of birth and height, target weight, and progress records worked out from the logged sessions.
13. **Test** (done, everything passed): on a test APK, before merging.
14. **Three Heavy Duty workouts** (done, merged): chest and back, legs and abs, shoulders and arms with no end date, the 4-week check-in, six new exercise cards with their drawings, moving pictures for the two raises, and the warm-up week tag.
15. **Going or skipping** (done, merged): a pop-up on gym days, and a workout loop that moves instead of missing a workout.
16. **Rep ranges** (done, merged): the target reps next to each exercise in Train.
17. **Tempo counter** (done, merged): counts each rep out loud, with beeps, and fills in the reps.
18. **Warm-up weights** (done, merged): worked out from the working weight, shown in Train. The same branch adds the weight box after the tempo counter, and the "last" hints now look past sessions where the box was left empty.
19. **Progression** (done, merged): says when to go up in weight and when a lift has stalled.
20. **Extra rest** (done, merged): the gym-day pop-up offers one more rest day when a lift in that workout has stalled.
21. **Monthly body weight** (done, merged): a weigh-in card on the Dashboard, and the weight with its change next to a stall.
22. **Rest guide** (done, merged): Go inside a superset, a minute of rest after it, and the rest as a notification in the APK.
23. **Food check-ins** (done, merged): meals a day and eating before a workout, with a history by week. The Eat page is gone.
24. **Morning check-in** (done, merged): hours slept and how fresh I feel, and both next to a stall.
25. **No more Rest page** (on the `remove-rest-page` branch, waiting for my test): water and "How do you feel?" on the Sleep page, the weight box in Profile, and each page's name at the top.
