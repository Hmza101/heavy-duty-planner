# Heavy Duty Planner

A phone-friendly planner for a Mike Mentzer Heavy Duty programme: chest and back, legs and abs, shoulders and arms on Mon, Wed and Fri, one set to failure per exercise, with no end date. It's an Android app (APK) that logs offline and saves its records to my Supabase database.

## How I work with Claude
- Ask me before every choice that isn't written down here: names, layouts, tools, libraries, accounts, settings. Don't pick a default for me.
- Keep the decisions I've already made unless I say otherwise.
- Plan first. Before writing code, tell me which files you'll change, what will change and why. Then stop and wait for my OK.
- I review code rather than type it, so explain what you did in plain words.
- For every change, give me step-by-step steps to test it myself.
- Never commit secrets (tokens, keys, passwords, links to my accounts) or other people's files (other mods' code, Mojang textures, licensed jars).

## Git
- One branch per feature, made from an up-to-date `main`. Name it after the feature in short lowercase words with dashes, no prefix (e.g. `cardio-section`).
- Commit and push to that branch, then open a pull request into `main`.
- I test the branch. I merge the pull request myself. Never push to or merge into `main`.
- I'm learning to build in steps: one milestone at a time, then wait for my OK before the next.
- Keep the features, look, exercises and plan logic as they are unless I ask for a change.
- **This repo is public. Never commit a web app URL, a Supabase project URL or key, a token, a password or any personal data**, including in examples, tests, comments and commit messages.

## Testing a branch
- I build a test APK from the branch: Actions > Build APK > Run workflow, on that branch. It's marked Pre-release. I install it and follow your test steps before merging.
- A change to `supabase/schema.sql` only goes live when I paste it into Supabase myself; then I run `supabase/test.sql`, which should say "All checks passed".

## Rules that always apply
- Load the `heavy-duty-reference` skill before changing code, building, releasing or touching the database. It has the files, data, syncing and database details.
- **Never change the app ID `io.github.hmza101.heavyduty` or the signing key.** Either one makes updates impossible without uninstalling, which deletes unsynced data. Never commit the key or ask for its password.
- **Change `VERSION` in `sw.js` whenever any app file changes**, and add new files to `FILES` there.
- `schema.sql` must stay safe to run again without losing records.
- Don't rename `build-apk.yml`: that restarts the APK build count.

## Stack
Plain HTML, CSS and JavaScript, no framework or build step. Supabase (Free plan) for the database and sign-in, through plain `fetch`. Capacitor 9 wraps it into the Android app, built by GitHub Actions. GitHub Pages serves `main` as the website.

## Roadmap
- Milestones 1-20 are done (list in the reference skill).
- **Milestone 21, monthly body weight**, is on the `bodyweight-log` branch, waiting for my test.
- **Milestone 22, rest guide**, is on the `rest-guide` branch, made from `bodyweight-log`, waiting for my test. Merge 21 first.
- The first cardio design (`cardio-section`, a cardio box after each session) is cancelled. Don't bring it back.
- I give the next features one at a time: one branch and pull request each, which I test and merge before the next.
- Ideas and parked items are not kept here. They live in my "Gym thoughts" doc. Load the `parked-ideas` skill to read them. Don't build any of them until I ask.
