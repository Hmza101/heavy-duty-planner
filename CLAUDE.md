# Heavy Duty Planner

A phone-friendly planner for a 12-week Mike Mentzer Heavy Duty programme. The goal is an installable app (PWA) that logs offline and saves its records to a Google Sheet in the owner's Google Drive.

## How to work on this project

- The owner is learning to build in steps. Do one milestone, explain what was done and why in plain words, then stop and wait for their OK before starting the next.
- Don't make choices for the owner. If something isn't decided here (names, layouts, tools, accounts, settings), ask and wait for the answer.
- Keep the features, look, exercises and plan logic as they are unless the owner asks for a change.
- **This repo is public. Never commit a web app URL, a token or any personal data.** That includes real values in examples, tests, comments and commit messages.

## Stack

- Plain HTML, CSS and JavaScript. No framework and no build step.
- Google Apps Script as the backend (from Milestone 2).
- A Google Sheet as the database (from Milestone 2).
- GitHub Pages for hosting (from Milestone 4).

## Files

- `index.html`: the page, with four empty tab sections
- `style.css`: all styles
- `app.js`: plan logic, the four tabs and saving

Each tab has one render function in `app.js` (`renderTrain`, `renderEat`, `renderRest`, `renderPlan`) that redraws it from the saved data.

## Plan logic

- 12 weeks, 3 sessions a week on days 0, 2 and 4 of each week: 36 sessions.
- Workouts A and B alternate, starting with A.
- Weeks 1-2 are the learning phase: Set 1 and Set 2. From week 3 it is Heavy Duty: Warm-up and Working set.
- Days since the last session count from the day it was marked done, not its planned date.

## Data

Everything is in `localStorage` under `mentzer-planner-v1`:

- `start`: plan start date, `YYYY-MM-DD`
- `protein`: daily protein target in grams
- `sessions`: by session number, 0 to 35: `{sets, done, doneOn, note}`. `sets` is by exercise name, then `0-w`, `0-r`, `1-w`, `1-r` (first or second set, weight or reps)
- `food`: by date, a list of `{meal, name, kcal, protein}`
- `recovery`: by date: `{sleep, water, sore, weight, notes}`

## Milestones

1. **Project setup** (built, waiting for the owner's OK): public repo, separate files, this document.
2. **Google Sheet database**: agree the Sheet layout, write the Apps Script. Every request must carry a secret token that the script checks. Give set-up instructions.
3. **Connect the app, with offline logging**: a settings screen for the web app URL and token, stored only on the device. Queue changes offline, sync when online, and show synced, waiting or failed.
4. **Installable**: manifest, icon, service worker, GitHub Pages, and Android install steps. Ask the owner for the icon and app name.
5. **Test**: a short checklist for the owner's phone.
