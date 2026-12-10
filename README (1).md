# Khata by Voice | खाता बाय वॉइस

A voice-first ledger for kirana shopkeepers. The shopkeeper **speaks** an entry in Hindi or Hinglish, and the app writes it into a dated ledger. Built for the Scaler x Wispr Flow hackathon (theme: Livelihoods and small business).

## The problem

Kirana owners track udhaar (credit) in memory or in messy notebooks. When a customer says "it was 40" and the shopkeeper says "it was 50", nobody can prove anything. Typing an entry takes longer than the customer stays, so entries are never written. Voice makes recording take about two seconds, with hands still busy and eyes still on the customer.

## What it does

- **Say an entry:** "शर्मा जी को 2 किलो चावल, 120 रुपये, उधार" (also works in Roman Hinglish)
- **Say a payment:** "शर्मा जी ने 50 रुपये दिए"
- **Bargaining / discount:** "शर्मा जी को चावल 120 रुपये, 20 रुपये की छूट, उधार" saves a ₹100 udhaar and keeps the ₹120 list price and ₹20 discount on record. On a payment, "90 रुपये दिए, 10 रुपये माफ़" clears ₹100 of the balance. Any amount works: type it in the discount box, tap a quick chip (₹5 to ₹50), or just say "तीस रुपये छूट" while the confirm card is open. The daily summary shows total discount given.
- **Ask a balance:** "शर्मा जी का कितना बाकी है?" (opens the full dated history and reads the balance aloud)
- **Daily summary:** "आज का हिसाब" (sales, new udhaar, payments, who owes the most, read aloud)
- **Reminder:** one tap writes a polite Hindi message, ready to copy or send on WhatsApp

Every entry is **read back and confirmed** before it is saved. The app keeps listening by itself, so the shopkeeper can just say "हाँ" or "नहीं" with busy hands; the big buttons are the backup. Nothing is saved without a yes. All screens show Hindi and English together.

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
- `test.js`: tests for the parser
- Speech in and out use the browser's built-in Web Speech API (`hi-IN`)
- Data is stored in the browser's `localStorage`, so it survives a refresh. Demo data is pre-loaded, and there is a reset link at the bottom of the Home screen.

## Known limits (honest list)

- Speech recognition in Chrome may send audio to the browser vendor's service, so it needs an internet connection and is not fully private.
- It has not been tested with real shopkeepers yet, and accents and noisy shops will cause mishearing. That is why every entry is confirmed first.
- Data lives on one device only. There is no sync or backup yet.
- iPhone Safari has limited speech recognition support. Use Chrome on Android or desktop.
- Only one discount per entry; "final price" phrasing ("120 ka tha, 100 mein diya") is not understood yet.
- If you used an older version, open the reset link at the bottom of Home to load demo entries that include discounts. Old saved entries keep working (no discount = 0).
- Item names are kept as spoken, with no product catalogue.

## What I'd build next

Pilot with five shops for two weeks, add WhatsApp reminders that send automatically, add more languages, and add cloud backup.
