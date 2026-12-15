# Khata by Voice | खाता बाय वॉइस

A voice-first ledger for kirana shopkeepers. The shopkeeper **speaks** an entry in Hindi or Hinglish, and the app writes it into a dated ledger. Built for the Scaler x Wispr Flow hackathon (theme: Livelihoods and small business).

## The problem

Kirana owners track udhaar (credit) in memory or in messy notebooks. When a customer says "it was 40" and the shopkeeper says "it was 50", nobody can prove anything. Typing an entry takes longer than the customer stays, so entries are never written. Voice makes recording take about two seconds, with hands still busy and eyes still on the customer.

## What it does

- **Say an entry:** "शर्मा जी को 2 किलो चावल, 120 रुपये, उधार" (also works in Roman Hinglish)
- **Say a payment:** "शर्मा जी ने 50 रुपये दिए"
- **Bargaining / discount:** "शर्मा जी को चावल 120 रुपये, 20 रुपये की छूट, उधार" saves a ₹100 udhaar and keeps the ₹120 list price and ₹20 discount on record. On a payment, "90 रुपये दिए, 10 रुपये माफ़" clears ₹100 of the balance. Any amount works: type it in the discount box, tap a quick chip (₹5 to ₹50), or just say "तीस रुपये छूट" while the confirm card is open. The daily summary shows total discount given.
- **Bargain in the customer's words:** "शर्मा जी को चावल 120 का था, 100 में दिया, उधार" saves ₹120 with ₹20 discount.
- **A full bill in one sentence:** "शर्मा जी के 2 किलो चावल 50 रुपये, 3 किलो चीनी 30 रुपये, टोटल 80, 5 रुपये छूट, उधार" (or "नकद"). Each item and its price is kept as a line of the bill under that customer, for cash and credit both, so there is a record of what they took. The bill shows on the customer's page, the receipt and the CSV. If the spoken total doesn't match the items, the app warns you and saves the item total.
- **Several items, part payment, due date:** "2 किलो चावल 1 लीटर तेल 300 रुपये उधार"; "300 का सामान, 100 अभी दिए, बाकी उधार"; "200 उधार, शनिवार को देगा" / "2 दिन में देगा".
- **Fix by voice:** "शर्मा जी का पिछला एंट्री हटाओ" or "पिछला 50 नहीं 60 था". The app reads it back and waits for a yes.
- **Ask a balance:** "शर्मा जी का कितना बाकी है?" (opens the full dated history and reads the balance aloud)
- **Daily summary:** "आज का हिसाब" (sales, new udhaar, payments, who owes the most, read aloud)
- **Reminder:** one tap writes a polite Hindi message, ready to copy or send on WhatsApp

Every entry is **read back and confirmed** before it is saved. The app keeps listening by itself, so the shopkeeper can just say "हाँ" or "नहीं" with busy hands; the big buttons are the backup. Nothing is saved without a yes. The app opens in Hindi. Settings has a Hindi / English switch, and the spoken replies and the microphone follow it. Words you speak can still mix Hindi and English.

## Trust and safety

- **Edit / delete any entry:** open a customer and tap an entry. Nothing is truly erased: deletes are marked, can be restored, and every change is recorded in the **Change history** (⚙️ Settings) with the before and after amounts.
- **Backup:** ⚙️ Settings → download a backup file, restore it later, or export a **CSV** for Excel. The app reminds you weekly.
- **PIN lock:** optional 4 to 6 digit PIN. It stops casual snooping only; data stays on the phone and is not encrypted.
- **Install as an app + works offline:** in Chrome use "Add to Home screen". Files are cached, so the ledger opens without internet (voice recognition still needs internet in Chrome).

## Getting money back

- **Recover tab (वसूली):** everyone who owes, sorted by amount or oldest first, with days pending and an **Overdue** badge when the promised date has passed.
- **WhatsApp reminder in one tap:** save a phone number per customer; the message is in Hindi and English and includes the shop name.
- **Receipt:** a printable statement per customer (Print / Save as PDF, or share on WhatsApp), so both sides have proof.
- **Weekly nudge** on the home screen for dues older than 30 days, missed promises and backups.

## When things go wrong

| Situation | What the app does |
| --- | --- |
| Silence | Says "बोलिए, मैं सुन रहा हूँ", then after two tries points to the typed box |
| Low-confidence or empty speech | Asks "दोबारा बोलिए", then falls back to typing |
| Amount missing | Asks "कितने रुपये?" |
| Discount said before the price, or a discount bigger than the price | Shown on the confirm card; fix in the discount box or say it again |
| Number said in words (पचास, ek sau bees, dedh sau) | Understood |
| Hindi and English mixed in one sentence | Understood |
| Name spoken in Devanagari but saved in Roman (शर्मा = Sharma) | Matched by sound skeleton |
| Two customers share a name (Ramesh Kumar, Ramesh Yadav) | Asks "कौन से रमेश?" with big buttons |
| Mic blocked, no internet, unsupported browser | Clear message, typed input still works |

## Run it (no API keys, no installs)

The app is plain HTML and JavaScript and needs **no secret keys**.

```bash
python3 -m http.server 8000
# open http://localhost:8000 in Chrome
```

Or open the hosted version (GitHub Pages / Netlify) if the link is in the submission.

Use **Chrome or Edge** on desktop or Android. Speech recognition does not work from a `file://` page, so use `localhost` or an `https` link. Allow the microphone when asked.

Run the parser tests (needs Node 14+, no packages):

```bash
node test.js
```

## How it works

- `index.html`: the three screens (Home, Ledger, Daily Summary) and the voice conversation
- `parser.js`: turns a sentence into customer, item, quantity, amount and type, using plain rules (no AI service, no keys)
- `manifest.json`, `sw.js`, `icon-*.png`: make it installable and available offline
- `test.js`: tests for the parser
- Speech in and out use the browser's built-in Web Speech API (`hi-IN`)
- Data is stored in the browser's `localStorage`, so it survives a refresh. Demo data is pre-loaded, and there is a reset link at the bottom of the Home screen.

## Known limits (honest list)

- Speech recognition in Chrome may send audio to the browser vendor's service, so it needs an internet connection and is not fully private.
- It has not been tested with real shopkeepers yet, and accents and noisy shops will cause mishearing. That is why every entry is confirmed first.
- Data lives on one device only. There is no sync or backup yet.
- iPhone Safari has limited speech recognition support. Use Chrome on Android or desktop.
- Cloud backup is not built (it needs your own account keys); use the backup file for now.
- Only one discount per entry; "final price" phrasing ("120 ka tha, 100 mein diya") is not understood yet.
- If you used an older version, open the reset link at the bottom of Home to load demo entries that include discounts. Old saved entries keep working (no discount = 0).
- Item names are kept as spoken, with no product catalogue.

## What I'd build next

Pilot with five shops for two weeks, add WhatsApp reminders that send automatically, add more languages, and add cloud backup.
