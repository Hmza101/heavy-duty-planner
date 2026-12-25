/**
 * Heavy Duty Planner: Google Sheet backend.
 *
 * Lives inside the Google Sheet (Extensions > Apps Script) and runs as a web app.
 * The secret token is NOT in this file. It is read from Script properties (TOKEN).
 *
 * @OnlyCurrentDoc  Limits this script to its own Sheet, not the rest of your Drive.
 */

// Each tab: its columns with their type, and which columns make a row unique.
const TABLES = {
  settings: {
    tab: 'Settings', key: ['setting'],
    columns: { setting: 'text', value: 'text', updated_at: 'text' }
  },
  sessions: {
    tab: 'Sessions', key: ['session'],
    columns: { session: 'number', week: 'number', phase: 'number', workout: 'text', done: 'yesno', done_on: 'text', note: 'text', updated_at: 'text' }
  },
  sets: {
    tab: 'Sets', key: ['session', 'exercise', 'set_number'],
    columns: { session: 'number', exercise: 'text', set_number: 'number', set_label: 'text', weight_kg: 'number', reps: 'number', updated_at: 'text' }
  },
  food: {
    tab: 'Food', key: ['id'],
    columns: { id: 'text', date: 'text', meal: 'text', name: 'text', kcal: 'number', protein_g: 'number', deleted: 'yesno', updated_at: 'text' }
  },
  recovery: {
    tab: 'Recovery', key: ['date'],
    columns: { date: 'text', sleep_hours: 'number', water_litres: 'number', soreness: 'number', body_weight_kg: 'number', notes: 'text', updated_at: 'text' }
  }
};
const FORMATS = { text: '@', number: 'General', yesno: 'General' };
const MIN_TOKEN_LENGTH = 32;

/* ---------- Run these by hand from the Apps Script editor ---------- */

/** Run once. Creates the tabs and headings. Safe to run again: it never deletes records. */
function setUp() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  for (const table of Object.values(TABLES)) {
    const names = Object.keys(table.columns);
    const sheet = book.getSheetByName(table.tab) || book.insertSheet(table.tab);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, names.length).setValues([names]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    openTable_(table); // stops with a clear message if the headings are wrong
  }
  console.log('The tabs are ready.');
}

/** Run after setUp and after setting the token. Adds one test food, checks it, and removes it. */
function testScript() {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  const call = (body) => JSON.parse(doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  const check = (what, passed) => {
    if (!passed) throw new Error('FAILED: ' + what);
    console.log('OK: ' + what);
  };
  const id = 'test-' + Utilities.getUuid();
  const food = { id, date: '2026-01-02', meal: 'Snack', name: '=1+1', kcal: 100, protein_g: 7.5, deleted: false, updated_at: '2026-01-02T10:00:00.000Z' };
  const find = () => call({ token, action: 'read' }).data.food.find((f) => f.id === id);

  check('a request with a wrong token is refused', call({ token: 'wrong', action: 'read' }).error === 'bad_token');
  try {
    check('a record can be saved', call({ token, action: 'save', records: { food: [food] } }).ok);
    check('it reads back exactly the same', JSON.stringify(find()) === JSON.stringify(food));
    call({ token, action: 'save', records: { food: [Object.assign({}, food, { kcal: 1, updated_at: '2026-01-01T10:00:00.000Z' })] } });
    check('an older change does not overwrite a newer one', find().kcal === 100);
  } finally {
    const { sheet, rows } = openTable_(TABLES.food);
    rows.filter((r) => r.record.id === id).reverse().forEach((r) => sheet.deleteRow(r.number));
  }
  console.log('Everything works. The test row has been removed.');
}

/* ---------- Web app ---------- */

/** Opening the URL in a browser only shows that the script is alive. It never returns data. */
function doGet() {
  return reply_({ ok: false, error: 'token_required' });
}

/**
 * Every real request is a POST with a JSON body: { token, action, records }
 *   ping:  checks the URL and token
 *   read:  returns every record
 *   save:  adds or updates records, for example { food: [...], sets: [...] }
 *   reset: permanently deletes every record, keeping the headings
 */
function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, error: 'bad_request' });
  }
  if (!body || !tokenIsRight_(body.token)) return reply_({ ok: false, error: 'bad_token' });

  // One request at a time, so two saves can never write over each other.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply_({ ok: false, error: 'busy' });
  try {
    switch (body.action) {
      case 'ping': return reply_({ ok: true });
      case 'read': return reply_({ ok: true, data: readAll_() });
      case 'save': return reply_(Object.assign({ ok: true }, saveAll_(body.records)));
      case 'reset': resetAll_(); return reply_({ ok: true });
      default: return reply_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: 'failed', message: String(err.message || err) });
  } finally {
    SpreadsheetApp.flush(); // finish writing before the next request starts
    lock.releaseLock();
  }
}

/* ---------- Helpers (the _ ending keeps them private) ---------- */

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function tokenIsRight_(given) {
  const secret = PropertiesService.getScriptProperties().getProperty('TOKEN');
  // No token set, or a short guessable one, means nobody gets in.
  if (!secret || secret.length < MIN_TOKEN_LENGTH || typeof given !== 'string') return false;
  const hash = (s) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
  return hash(given) === hash(secret);
}

function readAll_() {
  const data = {};
  for (const [name, table] of Object.entries(TABLES)) data[name] = openTable_(table).rows.map((r) => r.record);
  return data;
}

function saveAll_(records) {
  if (!records || typeof records !== 'object') throw new Error('No records were sent.');
  // Check everything first, so a bad record never leaves a half-finished save.
  const checked = Object.entries(records).map(([name, list]) => {
    if (!Object.prototype.hasOwnProperty.call(TABLES, name)) throw new Error('Unknown table: ' + name);
    if (!Array.isArray(list)) throw new Error('Expected a list for: ' + name);
    return [TABLES[name], list.map((record) => cleanRecord_(TABLES[name], record))];
  });
  let saved = 0, skipped = 0;
  for (const [table, list] of checked) {
    const result = saveTable_(table, list);
    saved += result.saved;
    skipped += result.skipped;
  }
  return { saved, skipped };
}

function saveTable_(table, list) {
  const { sheet, rows } = openTable_(table);
  const existing = new Map(rows.map((r) => [keyOf_(table, r.record), r]));
  const changed = new Set(), added = [];
  let skipped = 0;
  for (const record of list) {
    const key = keyOf_(table, record);
    const row = existing.get(key);
    if (row && row.record.updated_at > record.updated_at) { skipped++; continue; } // the Sheet has something newer
    if (row) {
      row.record = record;
      if (row.number) changed.add(row);
    } else {
      const fresh = { number: null, record };
      existing.set(key, fresh);
      added.push(fresh);
    }
  }
  changed.forEach((row) => writeRows_(sheet, table, row.number, [row.record]));
  if (added.length) writeRows_(sheet, table, sheet.getLastRow() + 1, added.map((row) => row.record));
  return { saved: list.length - skipped, skipped };
}

function resetAll_() {
  const sheets = Object.values(TABLES).map((table) => openTable_(table).sheet); // check all tabs before clearing any
  sheets.forEach((sheet) => {
    if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clearContent();
  });
}

/** Finds a tab, checks its headings, and reads its rows. */
function openTable_(table) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(table.tab);
  if (!sheet) throw new Error('The "' + table.tab + '" tab is missing. Run setUp.');
  const names = Object.keys(table.columns);
  const headings = sheet.getRange(1, 1, 1, names.length).getValues()[0];
  if (names.some((name, i) => headings[i] !== name)) {
    throw new Error('The "' + table.tab + '" headings should be: ' + names.join(', '));
  }
  const count = sheet.getLastRow() - 1;
  const values = count > 0 ? sheet.getRange(2, 1, count, names.length).getValues() : [];
  const rows = values.map((cells, i) => {
    const record = {};
    names.forEach((name, c) => { record[name] = fromCell_(cells[c], table.columns[name]); });
    return { number: i + 2, record };
  }).filter((row) => table.key.every((k) => row.record[k] !== '' && row.record[k] !== null)); // ignore blank rows
  return { sheet, rows };
}

function writeRows_(sheet, table, firstRow, records) {
  const names = Object.keys(table.columns);
  const missing = firstRow + records.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  const formats = names.map((name) => FORMATS[table.columns[name]]);
  sheet.getRange(firstRow, 1, records.length, names.length)
    .setNumberFormats(records.map(() => formats)) // set first, so dates stay as plain text
    .setValues(records.map((record) => names.map((name) => toCell_(record[name]))));
}

function keyOf_(table, record) {
  return JSON.stringify(table.key.map((name) => String(record[name])));
}

/** Keeps only known columns, and refuses values of the wrong type. */
function cleanRecord_(table, record) {
  if (!record || typeof record !== 'object') throw new Error(table.tab + ': not a record');
  const out = {};
  for (const [name, type] of Object.entries(table.columns)) {
    const value = record[name];
    const empty = value === undefined || value === null || value === '';
    if (type === 'yesno') {
      out[name] = value === true;
    } else if (type === 'number') {
      if (!empty && !Number.isFinite(Number(value))) throw new Error(table.tab + ': ' + name + ' is not a number');
      out[name] = empty ? null : Number(value);
    } else {
      out[name] = empty ? '' : String(value);
      if (out[name].length > 10000) throw new Error(table.tab + ': ' + name + ' is too long');
    }
    if (empty && table.key.includes(name)) throw new Error(table.tab + ': ' + name + ' is missing');
  }
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(out.updated_at)) throw new Error(table.tab + ': updated_at is missing or wrong');
  return out;
}

/**
 * A leading ' tells Sheets to treat the cell as text, so a note such as "=1+1" never runs as a formula.
 * Known limit: text that itself starts with two apostrophes may lose one.
 */
function toCell_(value) {
  if (value === null) return '';
  return typeof value === 'string' && /^['=+\-@]/.test(value) ? "'" + value : value;
}

function fromCell_(value, type) {
  if (type === 'yesno') return value === true;
  if (type === 'number') return value === '' ? null : Number(value);
  if (value instanceof Date) { // a date typed into the Sheet by hand
    return Utilities.formatDate(value, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  const text = String(value);
  return /^'['=+\-@]/.test(text) ? text.slice(1) : text;
}
