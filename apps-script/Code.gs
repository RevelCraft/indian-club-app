/**
 * Clubs: Google Sheets backup.
 * Paste this whole file into Extensions > Apps Script of a new Google Sheet,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * The first app to connect sets a secret key, stored under Project Settings > Script properties.
 * Every later request must send the same key.
 *
 * "Sessions" is for you to read: one row per movement.
 * "Data" is what Restore reads. Don't edit it.
 */
const KEY_NAME = 'CLUBS_KEY';
const HEADERS = ['Session ID', 'Date', 'Start time', 'Routine', 'Status', 'Total time', 'Club weight (lb)',
  'Round', 'Movement', 'Side', 'Target', 'Weight (lb)', 'Result', 'Notes'];
const TEXT_COLS = [3, 6, 11]; // times and targets stay text, so "5:16" isn't turned into a clock time
const CHUNK = 45000;          // a cell holds 50,000 characters

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return reply_({ ok: true, message: 'Clubs backup is running.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    let key = props.getProperty(KEY_NAME);
    if (!key && body.key && body.key.length >= 20) { props.setProperty(KEY_NAME, body.key); key = body.key; }
    if (!key || body.key !== key) return reply_({ ok: false, error: 'badkey' });

    if (body.action === 'ping') return reply_({ ok: true, sheet: SpreadsheetApp.getActiveSpreadsheet().getName() });
    if (body.action === 'push') { push_(body.records); return reply_({ ok: true }); }
    if (body.action === 'pull') return reply_({ ok: true, records: pull_() });
    return reply_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}
// Stops a note or name that starts with = from running as a formula.
function safe_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function push_(records) {
  const data = sheet_('Data', ['ID', 'Type', 'Updated', 'Record']);
  const log = sheet_('Sessions', HEADERS);
  const last = data.getLastRow();
  const index = {};
  if (last > 1) data.getRange(2, 1, last - 1, 3).getValues().forEach((r, i) => { index[r[0]] = { row: i + 2, at: Number(r[2]) }; });

  records.forEach(rec => {
    const old = index[rec.id];
    if (old && old.at > rec.updatedAt) return; // the Sheet already holds a newer copy
    const row = [rec.id, rec.store, rec.updatedAt];
    for (let i = 0; i < rec.json.length; i += CHUNK) row.push('j:' + rec.json.slice(i, i + CHUNK));
    while (row.length < 10) row.push('');
    const at = old ? old.row : data.getLastRow() + 1;
    data.getRange(at, 1, 1, row.length).setValues([row]);
    index[rec.id] = { row: at, at: rec.updatedAt };

    if (rec.store === 'sessions') writeSession_(log, rec.id, rec.rows || []);
  });
}

function writeSession_(sh, id, rows) {
  const last = sh.getLastRow();
  if (last > 1) {
    const ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) sh.deleteRow(i + 2);
  }
  if (!rows.length) return; // deleted session
  const start = sh.getLastRow() + 1;
  TEXT_COLS.forEach(c => sh.getRange(start, c, rows.length, 1).setNumberFormat('@'));
  sh.getRange(start, 1, rows.length, HEADERS.length).setValues(rows.map(r => r.map(safe_)));
}

function pull_() {
  const data = sheet_('Data', ['ID', 'Type', 'Updated', 'Record']);
  const last = data.getLastRow();
  if (last < 2) return [];
  return data.getRange(2, 1, last - 1, 10).getValues().filter(r => r[0]).map(r => ({
    store: r[1],
    data: JSON.parse(r.slice(3).map(c => String(c).slice(2)).join('')),
  }));
}
