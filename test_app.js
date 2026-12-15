// App integration tests using jsdom + fake-indexeddb.
// Run with: NODE_PATH=<dir-with-jsdom-and-fake-indexeddb> node test_app.js
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');
const { IDBFactory } = require('fake-indexeddb');

const ROOT = __dirname;
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const PARSER_JS = fs.readFileSync(path.join(ROOT, 'parser.js'), 'utf8');
const KEY = 'khata_by_voice_v1';
const DAY = 86400000;

function flush(ms = 30) {
  return new Promise((r) => setTimeout(r, ms));
}

function createClock(startTs) {
  let now = startTs;
  return {
    now: () => now,
    advance: (ms) => { now += ms; },
    set: (ts) => { now = ts; }
  };
}

function createSharedStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] || null; },
    get length() { return map.size; }
  };
}

async function bootApp(opts = {}) {
  const storage = opts.storage || createSharedStorage();
  const idb = opts.idb || new IDBFactory();
  const clock = opts.clock || createClock(Date.UTC(2026, 11, 15, 10, 0, 0));
  const consoleErrors = [];
  const downloads = [];
  const shares = [];
  const spoken = [];

  // Inline parser.js so JSDOM executes it synchronously without network/file fetch issues
  const inlineHtml = HTML.replace(
    '<script src="parser.js"></script>',
    '<script>\n' + PARSER_JS + '\n</script>'
  );

  const dom = new JSDOM(inlineHtml, {
    url: 'https://khata.example.com/',
    runScripts: 'dangerously',
    beforeParse(win) {
      // Fake clock on window.Date
      const OrigDate = win.Date;
      class FakeDate extends OrigDate {
        constructor(...args) {
          if (args.length === 0) super(clock.now());
          else super(...args);
        }
        static now() { return clock.now(); }
      }
      FakeDate.UTC = OrigDate.UTC;
      FakeDate.parse = OrigDate.parse;
      win.Date = FakeDate;

      Object.defineProperty(win, 'localStorage', { value: storage, configurable: true });
      Object.defineProperty(win, 'indexedDB', { value: idb, configurable: true });
      win.scrollTo = () => {};
      win.confirm = opts.confirmFn || (() => true);

      win.speechSynthesis = {
        speaking: false,
        cancel() {},
        getVoices() { return []; },
        speak(u) { spoken.push(u.text); if (u.onend) u.onend(); }
      };
      win.SpeechSynthesisUtterance = function (text) { this.text = text; };

      // Storage persistence mock
      if (opts.persistResult !== undefined) {
        Object.defineProperty(win.navigator, 'storage', {
          value: {
            persisted: async () => false,
            persist: async () => opts.persistResult
          },
          configurable: true
        });
      }

      // Web Share API mock if requested
      if (opts.shareFn) {
        win.navigator.share = (payload) => { shares.push(payload); return opts.shareFn(payload); };
        win.navigator.canShare = () => true;
      }

      // Capture Blob downloads
      const origCreate = win.URL.createObjectURL;
      const blobContents = new Map();
      win.URL.createObjectURL = (blob) => {
        const u = 'blob:mock-' + Math.random().toString(36).slice(2);
        blobContents.set(u, blob);
        return u;
      };
      win.URL.revokeObjectURL = () => {};
      const origClick = win.HTMLAnchorElement.prototype.click;
      win.HTMLAnchorElement.prototype.click = function () {
        if (this.download) {
          const blob = blobContents.get(this.href);
          downloads.push({ filename: this.download, blob });
          return;
        }
        if (origClick) return origClick.call(this);
      };

      // FileReader mock helper for jsdom File text reading
      const origError = win.console.error;
      win.console.error = (...args) => {
        consoleErrors.push(args.map(String).join(' '));
        origError.apply(win.console, args);
      };
      win.addEventListener('error', (ev) => {
        consoleErrors.push(String(ev.error || ev.message));
      });
    }
  });

  await flush(60);
  if (opts._track) opts._track.push(dom);
  return { dom, win: dom.window, doc: dom.window.document, storage, idb, clock, consoleErrors, downloads, shares, spoken };
}

function clickAct(doc, act, val) {
  const sel = val !== undefined
    ? `[data-act="${act}"][data-v="${val}"]`
    : `[data-act="${act}"]`;
  const el = doc.querySelector(sel);
  assert.ok(el, `Expected element matching ${sel}`);
  el.click();
  return el;
}

function getAllIdbSnapshots(idb) {
  return new Promise((resolve, reject) => {
    const req = idb.open('khata_backups_v1', 1);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('snapshots')) { db.close(); return resolve([]); }
      const tx = db.transaction('snapshots', 'readonly');
      const g = tx.objectStore('snapshots').getAll();
      g.onsuccess = () => { db.close(); resolve((g.result || []).sort((a, b) => b.ts - a.ts)); };
      g.onerror = () => { db.close(); reject(g.error); };
    };
    req.onerror = () => reject(req.error);
  });
}

function uploadRestoreFile(win, doc, jsonText) {
  const input = doc.getElementById('restoreIn');
  assert.ok(input, 'restoreIn input must exist');
  const file = new win.File([jsonText], 'backup.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new win.Event('change', { bubbles: true }));
}

function readData(storage) {
  return JSON.parse(storage.getItem(KEY));
}

function balanceMap(d) {
  const m = {};
  d.customers.filter((c) => !c.del).forEach((c) => {
    m[c.id] = d.entries.filter((e) => e.cid === c.id && !e.del).reduce((s, e) => {
      const disc = e.discount || 0;
      return s + (e.type === 'credit' ? e.amount - disc : e.type === 'payment' ? -(e.amount + disc) : 0);
    }, 0);
  });
  return m;
}

let passed = 0;
const openDoms = [];
const origBootApp = bootApp;
bootApp = (opts = {}) => origBootApp({ ...opts, _track: openDoms });

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('ok   - ' + name);
  } catch (e) {
    console.error('FAIL - ' + name + '\n       ' + (e.stack || e.message));
    process.exitCode = 1;
  } finally {
    while (openDoms.length) {
      try { openDoms.pop().window.close(); } catch (e) {}
    }
  }
}

(async () => {
  await test('1. Delete customer with confirm screen, check bin, restore, balances identical (and other customers unchanged)', async () => {
    const app = await bootApp();
    const { doc, win, storage, consoleErrors } = app;
    const beforeBalances = balanceMap(readData(storage));
    const rameshBefore = beforeBalances['c2']; // Ramesh Kumar: 220 - 100 + (90 - 10) = 200
    assert.strictEqual(rameshBefore, 200);

    // Go to Ledger -> open Ramesh Kumar -> click Delete customer
    clickAct(doc, 'goLedger');
    clickAct(doc, 'open', 'c2');
    clickAct(doc, 'delCust', 'c2');

    // Confirm screen must show name, balance, entries count, amount owed
    const confirmBox = doc.getElementById('delCustConfirm');
    assert.ok(confirmBox, 'Delete customer confirm screen should appear');
    assert.ok(confirmBox.textContent.includes('Ramesh Kumar'), 'Should show customer name');
    assert.ok(confirmBox.textContent.includes('200'), 'Should show balance / amount owed');
    assert.ok(confirmBox.textContent.includes('3'), 'Should show entry count (3)');

    // Submitting empty typed confirmation must NOT delete
    doc.getElementById('delCustForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    assert.ok(doc.getElementById('delCustConfirm'), 'Empty confirmation must not delete');

    // Type customer name and confirm
    doc.getElementById('delCustIn').value = 'Ramesh Kumar';
    doc.getElementById('delCustForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    await flush(30);

    // 10-second Undo toast should be visible
    const toastEl = doc.getElementById('toast');
    assert.strictEqual(toastEl.style.display, 'flex');
    assert.ok(doc.getElementById('toastUndoBtn'), 'Undo button should be on toast');

    // Check other customers' balances did NOT change
    const duringBalances = balanceMap(readData(storage));
    assert.strictEqual(duringBalances['c2'], undefined, 'Deleted customer should not be in live balances');
    for (const cid of Object.keys(beforeBalances)) {
      if (cid !== 'c2') assert.strictEqual(duringBalances[cid], beforeBalances[cid], `Balance of ${cid} must not change`);
    }

    // Check Recycle bin in Settings
    clickAct(doc, 'goSettings');
    await flush(30);
    const binCard = doc.getElementById('recycleBinCard');
    assert.ok(binCard.textContent.includes('Ramesh Kumar'), 'Recycle bin should list Ramesh Kumar');

    // Restore from Recycle bin
    clickAct(doc, 'binRestoreCust', 'c2');
    await flush(20);
    const afterBalances = balanceMap(readData(storage));
    assert.deepStrictEqual(afterBalances, beforeBalances, 'All balances must be identical after restore');
    assert.strictEqual(consoleErrors.length, 0, 'No console errors');
  });

  await test('1b & 1c & 1d. Voice customer delete goes through confirm flow, Undo toast restores, Delete forever requires second confirmation', async () => {
    const app = await bootApp();
    const { doc, win, storage, consoleErrors } = app;
    const before = balanceMap(readData(storage));

    // Speak/type "Ramesh Yadav ko hata do" -> must NOT delete silently, must open confirm screen
    doc.getElementById('typedIn').value = 'Ramesh Yadav ko hata do';
    doc.getElementById('typedForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    assert.ok(doc.getElementById('delCustConfirm'), 'Voice delete command must show confirm screen');
    assert.ok(doc.getElementById('delCustConfirm').textContent.includes('Ramesh Yadav'));
    assert.strictEqual(balanceMap(readData(storage))['c3'], before['c3'], 'Must not delete before confirmation');

    // Confirm via spoken "हाँ"
    doc.getElementById('delCustIn').value = 'हाँ';
    doc.getElementById('delCustForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    await flush(20);
    assert.strictEqual(balanceMap(readData(storage))['c3'], undefined);

    // Click Undo toast button -> restores Ramesh Yadav immediately
    doc.getElementById('toastUndoBtn').click();
    assert.deepStrictEqual(balanceMap(readData(storage)), before, 'Undo toast should restore customer and balance');

    // Delete again and test Delete forever second confirmation
    clickAct(doc, 'goLedger');
    clickAct(doc, 'open', 'c3');
    clickAct(doc, 'delCust', 'c3');
    doc.getElementById('delCustIn').value = 'yes';
    doc.getElementById('delCustForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    await flush(20);

    clickAct(doc, 'goSettings');
    await flush(20);
    clickAct(doc, 'binPurgeCust', 'c3');
    assert.ok(doc.querySelector('[data-act="confirmPurgeYes"]'), 'Second confirmation button must appear');
    assert.ok(readData(storage).customers.some((c) => c.id === 'c3'), 'Customer still in bin until second confirmation');

    clickAct(doc, 'confirmPurgeYes');
    await flush(20);
    assert.ok(!readData(storage).customers.some((c) => c.id === 'c3'), 'Customer permanently purged after second confirmation');
    assert.ok(!readData(storage).entries.some((e) => e.cid === 'c3'), 'Customer entries permanently purged');
    assert.ok(readData(storage).log.some((l) => l.action === 'purge' && l.cid === 'c3'), 'Purge recorded in log');
    assert.strictEqual(consoleErrors.length, 0);
  });

  await test('2. Purge after 30 days (fake the clock) removes item and logs purge', async () => {
    const clock = createClock(Date.UTC(2026, 10, 1, 10, 0, 0));
    const app = await bootApp({ clock });
    const { doc, win, storage, consoleErrors } = app;

    // Delete Mohan Lal (c5)
    clickAct(doc, 'goLedger');
    clickAct(doc, 'open', 'c5');
    clickAct(doc, 'delCust', 'c5');
    doc.getElementById('delCustIn').value = 'Mohan Lal';
    doc.getElementById('delCustForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    await flush(20);

    // At +29 days, still in Recycle bin
    clock.advance(29 * DAY);
    clickAct(doc, 'goSettings');
    await flush(20);
    assert.ok(readData(storage).customers.some((c) => c.id === 'c5' && c.del), 'Should still exist before 30 days');
    assert.ok(doc.getElementById('recycleBinCard').textContent.includes('Mohan Lal'));

    // Advance past 30 days (+2 more days = 31 days total) and open Settings
    clock.advance(2 * DAY);
    clickAct(doc, 'goHome');
    clickAct(doc, 'goSettings');
    await flush(40);

    const d = readData(storage);
    assert.ok(!d.customers.some((c) => c.id === 'c5'), 'Customer must be completely gone after 30 days');
    assert.ok(!d.entries.some((e) => e.cid === 'c5'), 'Customer entries must be completely gone after 30 days');
    assert.ok(d.log.some((l) => l.action === 'purge' && l.kind === 'customer' && l.cname === 'Mohan Lal'), 'Log must record the purge');
    assert.ok(!doc.getElementById('recycleBinCard').textContent.includes('Mohan Lal'), 'Recycle bin UI must no longer show purged customer');
    assert.strictEqual(consoleErrors.length, 0);
  });

  await test('3. Make 12 saves and check snapshot count & pruning rules (last 10 + 1/day for 7 days)', async () => {
    const startTs = Date.UTC(2026, 11, 15, 9, 0, 0);
    const clock = createClock(startTs);
    const app = await bootApp({ clock });
    const { doc, idb, consoleErrors } = app;

    // Initial load took 1 snapshot at startTs. Make 12 more saves spaced by 6 minutes on the same day.
    clickAct(doc, 'goSettings');
    await flush(30);
    for (let i = 1; i <= 12; i++) {
      clock.advance(6 * 60 * 1000);
      doc.getElementById('shopIn').value = 'Shop ' + i;
      clickAct(doc, 'saveShop');
      await flush(15);
    }
    await flush(60);

    let snaps = await getAllIdbSnapshots(idb);
    assert.strictEqual(snaps.length, 10, '13 same-day snapshots should be pruned to 10');

    // Verify throttling: 5 rapid saves within 1 minute should NOT add extra auto-snapshots
    const latestBefore = snaps[0].ts;
    for (let i = 0; i < 5; i++) {
      clock.advance(5000);
      doc.getElementById('shopIn').value = 'Fast ' + i;
      clickAct(doc, 'saveShop');
      await flush(10);
    }
    await flush(40);
    snaps = await getAllIdbSnapshots(idb);
    assert.strictEqual(snaps.length, 10);
    assert.strictEqual(snaps[0].ts, latestBefore, 'Saves within 5 minutes must be throttled');

    // Now test multi-day retention: add snapshots across 10 previous days, then trigger a save today
    const idb2 = new IDBFactory();
    const clock2 = createClock(Date.UTC(2026, 11, 1, 10, 0, 0));
    const app2 = await bootApp({ idb: idb2, clock: clock2 });
    // Day 1 (Dec 1) initial snap; add Day 5 (Dec 5), Day 8..13 (Dec 8..13), and 10 snaps on Day 14 (Dec 14)
    const addAt = async (ts) => {
      clock2.set(ts);
      app2.doc.getElementById('shopIn').value = 'D-' + ts;
      clickAct(app2.doc, 'saveShop');
      await flush(15);
    };
    clickAct(app2.doc, 'goSettings');
    await flush(20);
    await addAt(Date.UTC(2026, 11, 5, 10, 0, 0));  // > 7 days before Dec 14 -> should be pruned
    await addAt(Date.UTC(2026, 11, 9, 10, 0, 0));  // within 7 days of Dec 14
    await addAt(Date.UTC(2026, 11, 10, 10, 0, 0)); // within 7 days
    await addAt(Date.UTC(2026, 11, 11, 10, 0, 0)); // within 7 days
    for (let m = 0; m < 10; m++) {
      await addAt(Date.UTC(2026, 11, 14, 10, m * 10, 0)); // 10 snapshots on Dec 14
    }
    await flush(50);
    const multiSnaps = await getAllIdbSnapshots(idb2);
    // Expected: 10 from Dec 14 + Dec 11 + Dec 10 + Dec 9 = 13 snapshots; Dec 1 and Dec 5 pruned!
    assert.strictEqual(multiSnaps.length, 13, 'Expected 10 newest + 3 daily snapshots from last 7 days');
    assert.ok(!multiSnaps.some((s) => s.ts === Date.UTC(2026, 11, 5, 10, 0, 0)), 'Dec 5 (>7 days old) should be pruned');
    assert.ok(multiSnaps.some((s) => s.ts === Date.UTC(2026, 11, 9, 10, 0, 0)), 'Dec 9 (within 7 days) should be kept');

    // Backups list in Settings should show snapshots and Restore should work + snapshot current data first
    clickAct(app2.doc, 'goSettings');
    await flush(30);
    const listText = app2.doc.getElementById('backupsList').textContent;
    assert.ok(listText.includes('customers') || listText.includes('ग्राहक'), 'Backups list should show counts');
    assert.strictEqual(consoleErrors.length, 0);
    assert.strictEqual(app2.consoleErrors.length, 0);
  });

  await test('4. Corrupt localStorage on purpose and verify restore offer appears and restores data', async () => {
    const storage = createSharedStorage();
    const idb = new IDBFactory();
    const clock = createClock(Date.UTC(2026, 11, 15, 10, 0, 0));

    // Boot 1: save custom shop name and an entry so IDB has a snapshot
    const app1 = await bootApp({ storage, idb, clock });
    clickAct(app1.doc, 'goSettings');
    app1.doc.getElementById('shopIn').value = 'Gupta Kirana';
    clock.advance(6 * 60 * 1000);
    clickAct(app1.doc, 'saveShop');
    await flush(50);

    // Corrupt localStorage on purpose
    storage.setItem(KEY, '{corrupted_json_not_valid!!!');

    // Boot 2: reload with same storage + idb
    const app2 = await bootApp({ storage, idb, clock });
    await flush(50);
    const offer = app2.doc.getElementById('restoreOfferCard');
    assert.ok(offer, 'Restore offer card must appear when localStorage is corrupted and snapshot exists');

    // Accept restore offer
    clickAct(app2.doc, 'acceptRestoreOffer');
    await flush(30);
    assert.strictEqual(readData(storage).settings.shop, 'Gupta Kirana', 'Restored shop name from IDB snapshot');
    assert.strictEqual(app2.doc.getElementById('restoreOfferCard'), null, 'Offer disappears after restoring');
    assert.strictEqual(app1.consoleErrors.length, 0);
    assert.strictEqual(app2.consoleErrors.length, 0);
  });

  await test('5. Restore a file with wrong checksum is refused and nothing changes', async () => {
    const app = await bootApp();
    const { doc, win, storage, downloads, consoleErrors } = app;
    clickAct(doc, 'goSettings');
    doc.getElementById('shopIn').value = 'Original Shop';
    clickAct(doc, 'saveShop');
    await flush(20);

    // Trigger backup download and read generated JSON
    clickAct(doc, 'dlBackup');
    await flush(20);
    assert.strictEqual(downloads.length, 1);
    assert.match(downloads[0].filename, /^khata-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const backupText = await downloads[0].blob.text();
    const parsed = JSON.parse(backupText);
    assert.strictEqual(parsed.version, 2);
    assert.ok(parsed.checksum);

    const beforeRaw = storage.getItem(KEY);

    // Tamper with an entry amount without updating checksum
    parsed.data.entries[0].amount += 999;
    uploadRestoreFile(win, doc, JSON.stringify(parsed));
    await flush(30);

    assert.strictEqual(storage.getItem(KEY), beforeRaw, 'Data must NOT change on checksum mismatch');
    assert.ok(doc.getElementById('toast').textContent.length > 0, 'Clear error message should be shown');

    // Also refuse bad version
    const badVer = JSON.parse(backupText);
    badVer.version = 99;
    uploadRestoreFile(win, doc, JSON.stringify(badVer));
    await flush(30);
    assert.strictEqual(storage.getItem(KEY), beforeRaw, 'Data must NOT change on unsupported version');
    assert.strictEqual(consoleErrors.length, 0);
  });

  await test('6. Restore an old-format (v1 unversioned) backup and verify it still works', async () => {
    const app = await bootApp();
    const { doc, win, storage, consoleErrors } = app;
    clickAct(doc, 'goSettings');

    const oldBackup = {
      customers: [{ id: 'old1', name: 'Old Customer' }],
      entries: [
        { id: 'oe1', cid: 'old1', type: 'credit', item: 'dal', amount: 250, discount: 20, ts: Date.now() - 100000 },
        { id: 'oe2', cid: 'old1', type: 'payment', item: '', amount: 80, discount: 0, ts: Date.now() - 50000 }
      ],
      log: [],
      settings: { shop: 'Legacy Store', pinHash: '', lastBackup: 0, nudgeAt: 0, lang: 'en' }
    };

    uploadRestoreFile(win, doc, JSON.stringify(oldBackup));
    await flush(30);

    const d = readData(storage);
    assert.strictEqual(d.customers.length, 1);
    assert.strictEqual(d.customers[0].name, 'Old Customer');
    assert.strictEqual(d.settings.shop, 'Legacy Store');
    assert.strictEqual(balanceMap(d)['old1'], 150, 'Balance should be 250 - 20 - 80 = 150');
    assert.strictEqual(consoleErrors.length, 0);
  });

  await test('7. Hindi and English UI show no untranslated strings and no console errors', async () => {
    const app = await bootApp();
    const { doc, consoleErrors } = app;

    // Check English mode across all screens
    clickAct(doc, 'goSettings');
    await flush(20);
    clickAct(doc, 'setLang', 'en');
    await flush(20);

    // Inspect UI chrome elements in English (tabs, gear, settings headings, ledger, summary, recover)
    const devanagariRe = /[\u0900-\u097F]/;
    const tabIds = ['brandName', 'gearBtn', 'tabHome', 'tabLedger', 'tabSummary', 'tabRecover'];
    for (const id of tabIds) {
      assert.ok(!devanagariRe.test(doc.getElementById(id).textContent), `English mode #${id} must not contain Devanagari`);
    }

    // Check Settings labels/buttons/headings in English
    const settingsHeads = Array.from(doc.querySelectorAll('#app .card > strong, #app .card button, #app .card label, #app .card summary')).map((e) => e.textContent);
    for (const txt of settingsHeads) {
      if (txt.trim() === 'हिंदी') continue; // language toggle button intentionally says हिंदी
      assert.ok(!devanagariRe.test(txt), `English Settings UI contains untranslated Hindi: "${txt}"`);
    }

    // Visit Summary, Recover, Ledger, Detail, Receipt in English
    for (const act of ['goSummary', 'goRecover', 'goLedger']) {
      clickAct(doc, act);
      const headings = Array.from(doc.querySelectorAll('#app .card > strong, #app h2.pg, #app button')).map((e) => e.textContent);
      for (const txt of headings) {
        assert.ok(!devanagariRe.test(txt), `English ${act} UI contains untranslated Hindi: "${txt}"`);
      }
    }

    // Switch back to Hindi and verify tabs & Settings headings switched to Hindi
    clickAct(doc, 'goSettings');
    await flush(20);
    clickAct(doc, 'setLang', 'hi');
    await flush(20);
    assert.ok(devanagariRe.test(doc.getElementById('tabHome').textContent), 'Hindi mode tabHome should be in Hindi');
    assert.ok(devanagariRe.test(doc.getElementById('recycleBinCard').querySelector('strong').textContent), 'Hindi mode Recycle bin heading should be in Hindi');

    assert.strictEqual(consoleErrors.length, 0);
  });

  await test('8. Bonus: partOf delete/restore together, storage persist denied warning, Web Share API', async () => {
    // Test storage.persist() returning false -> shows warning
    const app = await bootApp({ persistResult: false });
    await flush(40);
    assert.ok(app.doc.getElementById('persistWarnHome'), 'Home should warn when storage.persist() is denied');
    clickAct(app.doc, 'goSettings');
    await flush(20);
    assert.ok(app.doc.getElementById('persistWarnSettings'), 'Settings should warn when storage.persist() is denied');

    // Test partOf delete & restore together
    clickAct(app.doc, 'goHome');
    app.doc.getElementById('typedIn').value = 'Sharma ji ko 300 ka saman 100 abhi diye baaki udhaar';
    app.doc.getElementById('typedForm').dispatchEvent(new app.win.Event('submit', { bubbles: true, cancelable: true }));
    clickAct(app.doc, 'yes');
    await flush(20);

    const d1 = readData(app.storage);
    const parentSale = d1.entries.find((e) => e.cid === 'c1' && e.amount === 300 && !e.del);
    const partPay = d1.entries.find((e) => e.partOf === parentSale.id && !e.del);
    assert.ok(parentSale && partPay, 'Credit sale and linked partOf payment must both exist');
    const balWithSale = balanceMap(d1)['c1'];

    // Delete the parent sale via editCard -> partOf payment must also be soft-deleted
    clickAct(app.doc, 'goLedger');
    clickAct(app.doc, 'open', 'c1');
    clickAct(app.doc, 'editEntry', parentSale.id);
    clickAct(app.doc, 'delEntry');
    await flush(20);

    const d2 = readData(app.storage);
    assert.ok(d2.entries.find((e) => e.id === parentSale.id).del, 'Parent deleted');
    assert.ok(d2.entries.find((e) => e.id === partPay.id).del, 'Linked partOf payment deleted together');
    assert.strictEqual(balanceMap(d2)['c1'], balWithSale - 200, 'Net 200 removed from balance');

    // Restore via Recycle bin -> both must restore together
    clickAct(app.doc, 'goSettings');
    await flush(20);
    clickAct(app.doc, 'binRestoreEntry', parentSale.id);
    await flush(20);
    const d3 = readData(app.storage);
    assert.strictEqual(balanceMap(d3)['c1'], balWithSale, 'Balance restored identically with both sale and partOf payment');

    // Test Web Share API usage when available
    const appShare = await bootApp({ shareFn: async () => {} });
    clickAct(appShare.doc, 'goSettings');
    await flush(20);
    clickAct(appShare.doc, 'dlBackup');
    await flush(20);
    assert.strictEqual(appShare.shares.length, 1, 'Web Share API should be invoked when available');
    assert.strictEqual(appShare.downloads.length, 0, 'Should not fall back to download when share succeeds');
    assert.strictEqual(app.consoleErrors.length, 0);
    assert.strictEqual(appShare.consoleErrors.length, 0);

    // Test Settings Backups list restore (must snapshot current state first)
    const appSnap = await bootApp({ clock: createClock(Date.UTC(2026, 11, 15, 10, 0, 0)) });
    clickAct(appSnap.doc, 'goSettings');
    appSnap.doc.getElementById('shopIn').value = 'First Shop';
    appSnap.clock.advance(6 * 60 * 1000);
    clickAct(appSnap.doc, 'saveShop');
    await flush(30);
    appSnap.doc.getElementById('shopIn').value = 'Second Shop';
    appSnap.clock.advance(6 * 60 * 1000);
    clickAct(appSnap.doc, 'saveShop');
    await flush(40);
    const snapBtns = Array.from(appSnap.doc.querySelectorAll('[data-act="restoreSnap"]'));
    assert.ok(snapBtns.length >= 2, 'Should list multiple snapshots in Backups list');
    // Restore the older snapshot (Second one in newest-first list, which had First Shop)
    const countBeforeRestore = (await getAllIdbSnapshots(appSnap.idb)).length;
    snapBtns[1].click();
    await flush(40);
    assert.strictEqual(readData(appSnap.storage).settings.shop, 'First Shop', 'Restoring snapshot should roll back shop name');
    const countAfterRestore = (await getAllIdbSnapshots(appSnap.idb)).length;
    assert.ok(countAfterRestore >= countBeforeRestore, 'Restoring must snapshot current data first so it can be undone');

    // Test weekly backup nudge on Home
    clickAct(appSnap.doc, 'goHome');
    assert.ok(appSnap.doc.querySelector('.nudge'), 'Weekly backup reminder nudge should appear on Home when lastBackup is 0');

    // Test empty localStorage with existing IDB snapshot offers restore
    const storageEmpty = createSharedStorage();
    const appEmpty = await bootApp({ storage: storageEmpty, idb: appSnap.idb, clock: appSnap.clock });
    await flush(40);
    assert.ok(appEmpty.doc.getElementById('restoreOfferCard'), 'Empty localStorage with existing snapshot should offer restore');
  });

  console.log('\n' + passed + ' app tests passed');
})();
