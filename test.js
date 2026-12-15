// Run with: node test.js
const assert = require('assert');
const P = require('./parser.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (e) { console.log('FAIL - ' + name + '\n       ' + e.message); process.exitCode = 1; }
}

test('Roman Hinglish credit entry', () => {
  const r = P.parse('Sharma ji ko 2 kilo chawal, 120 rupaye, udhaar');
  assert.strictEqual(r.intent, 'entry');
  assert.strictEqual(r.name, 'Sharma Ji');
  assert.strictEqual(r.qty, 2);
  assert.strictEqual(r.unit, 'kg');
  assert.strictEqual(r.item, 'chawal');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.type, 'credit');
});

test('Devanagari credit entry', () => {
  const r = P.parse('शर्मा जी को 2 किलो चावल 120 रुपये उधार');
  assert.strictEqual(r.intent, 'entry');
  assert.strictEqual(r.qty, 2);
  assert.strictEqual(r.unit, 'kg');
  assert.strictEqual(r.item, 'चावल');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.type, 'credit');
});

test('Payment received', () => {
  const r = P.parse('Sharma ji ne 50 rupaye diye');
  assert.strictEqual(r.type, 'payment');
  assert.strictEqual(r.amount, 50);
});

test('Number words: ek sau bees = 120, and "likh do" is not the number 2', () => {
  const r = P.parse('Sharma ji ko chawal ek sau bees rupaye udhaar likh do');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.item, 'chawal');
  assert.strictEqual(r.type, 'credit');
});

test('Number words: dedh sau = 150, amount without the word rupaye', () => {
  const r = P.parse('Ramesh ko dedh sau ka atta udhaar');
  assert.strictEqual(r.amount, 150);
  assert.strictEqual(r.item, 'atta');
});

test('Devanagari number words', () => {
  const r = P.parse('सुनीता दीदी को पचास रुपये उधार');
  assert.strictEqual(r.amount, 50);
  assert.strictEqual(r.type, 'credit');
});

test('Missing amount is reported', () => {
  const r = P.parse('Mohan ko 2 kilo cheeni udhaar');
  assert.ok(r.missing.indexOf('amount') !== -1);
  assert.strictEqual(r.qty, 2);
});

test('No marker means missing name', () => {
  const r = P.parse('120 rupaye udhaar');
  assert.ok(r.missing.indexOf('name') !== -1);
});

test('Balance question, Roman and Devanagari', () => {
  const a = P.parse('Sharma ji ka kitna baaki hai');
  assert.strictEqual(a.intent, 'balance');
  assert.strictEqual(a.name, 'Sharma Ji');
  const b = P.parse('शर्मा जी का कितना बाकी है');
  assert.strictEqual(b.intent, 'balance');
});

test('Daily summary', () => {
  assert.strictEqual(P.parse('aaj ka hisaab').intent, 'summary');
  assert.strictEqual(P.parse('आज का हिसाब').intent, 'summary');
});

test('Yes / no', () => {
  assert.strictEqual(P.parseYesNo('haan'), 'yes');
  assert.strictEqual(P.parseYesNo('हाँ सही है'), 'yes');
  assert.strictEqual(P.parseYesNo('nahi'), 'no');
  assert.strictEqual(P.parseYesNo('सही नहीं'), 'no');
  assert.strictEqual(P.parseYesNo('kuch bhi'), null);
});

test('Discount after the price (Roman)', () => {
  const r = P.parse('Sharma ji ko 2 kilo chawal 120 rupaye 20 rupaye chhoot udhaar');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.discount, 20);
  assert.strictEqual(r.type, 'credit');
  assert.strictEqual(r.item, 'chawal');
  assert.strictEqual(r.qty, 2);
});

test('"kam kar diye" is a discount, not a payment', () => {
  const r = P.parse('Ramesh ko 120 rupaye ka saman 20 rupaye kam kar diye udhaar');
  assert.strictEqual(r.type, 'credit');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.discount, 20);
});

test('"chhoot do" does not turn "do" into the number 2', () => {
  const r = P.parse('Sharma ji ko 120 rupaye ka chawal 20 rupaye ki chhoot do udhaar');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.discount, 20);
  assert.strictEqual(r.type, 'credit');
});

test('Discount word first: "discount 30 rupaye"', () => {
  const r = P.parse('Mohan ko tel 150 rupaye discount 30 rupaye cash');
  assert.strictEqual(r.amount, 150);
  assert.strictEqual(r.discount, 30);
  assert.strictEqual(r.type, 'cash');
});

test('Devanagari discount', () => {
  const r = P.parse('शर्मा जी को चावल 120 रुपये 20 रुपये छूट उधार');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.discount, 20);
  assert.strictEqual(r.type, 'credit');
});

test('Discount in number words: "bees rupaye kam"', () => {
  const r = P.parse('Sunita didi ko atta ek sau pachaas rupaye bees rupaye kam udhaar');
  assert.strictEqual(r.amount, 150);
  assert.strictEqual(r.discount, 20);
});

test('Waiver on a payment: "maaf"', () => {
  const r = P.parse('Sharma ji ne 90 rupaye diye 10 rupaye maaf');
  assert.strictEqual(r.type, 'payment');
  assert.strictEqual(r.amount, 90);
  assert.strictEqual(r.discount, 10);
});

test('No discount means 0', () => {
  assert.strictEqual(P.parse('Sharma ji ko 2 kilo chawal 120 rupaye udhaar').discount, 0);
});

test('Discount only, price missing, is reported', () => {
  const r = P.parse('Mohan ko 20 rupaye chhoot udhaar');
  assert.strictEqual(r.discount, 20);
  assert.ok(r.missing.indexOf('amount') !== -1);
});

test('Hands-free yes/no variants and discount-by-voice during confirm', () => {
  assert.strictEqual(P.parseYesNo('haan likho'), 'yes');
  assert.strictEqual(P.parseYesNo('accha done'), 'yes');
  assert.strictEqual(P.parseYesNo('cancel kar do'), 'no');
  assert.strictEqual(P.parseYesNo('mat likho'), 'no');
  assert.strictEqual(P.parse('तीस रुपये छूट').discount, 30);
  assert.strictEqual(P.parse('35 rupaye chhoot').discount, 35);
});

test('Final-price discount: "120 ka tha, 100 mein diya"', () => {
  const r = P.parse('Sharma ji ko chawal 120 ka tha 100 mein diya udhaar');
  assert.strictEqual(r.amount, 120);
  assert.strictEqual(r.discount, 20);
  assert.strictEqual(r.type, 'credit');
  assert.strictEqual(r.item, 'chawal');
});

test('Final-price in Devanagari', () => {
  const r = P.parse('रमेश को तेल 150 रुपये का था 130 में दिया नकद');
  assert.strictEqual(r.amount, 150);
  assert.strictEqual(r.discount, 20);
  assert.strictEqual(r.type, 'cash');
});

test('Multiple items in one sentence', () => {
  const r = P.parse('Sharma ji ko 2 kilo chawal 1 litre tel 300 rupaye udhaar');
  assert.strictEqual(r.items.length, 2);
  assert.deepStrictEqual([r.items[0].qty, r.items[0].unit, r.items[0].item], [2, 'kg', 'chawal']);
  assert.deepStrictEqual([r.items[1].qty, r.items[1].unit, r.items[1].item], [1, 'L', 'tel']);
  assert.strictEqual(r.amount, 300);
  assert.strictEqual(r.type, 'credit');
});

test('Part payment in the same sentence', () => {
  const r = P.parse('Sharma ji ko 300 ka saman 100 abhi diye baaki udhaar');
  assert.strictEqual(r.amount, 300);
  assert.strictEqual(r.paid, 100);
  assert.strictEqual(r.type, 'credit');
});

test('A plain payment is not mistaken for part payment', () => {
  const r = P.parse('Sharma ji ne 50 rupaye diye');
  assert.strictEqual(r.type, 'payment');
  assert.strictEqual(r.paid, 0);
});

test('Due dates: "2 din mein dega", "agle hafte", weekday', () => {
  assert.strictEqual(P.parse('Mohan ko 200 rupaye udhaar 2 din mein dega').dueDays, 2);
  assert.strictEqual(P.parse('Mohan ko 200 rupaye udhaar 2 din mein dega').amount, 200);
  assert.strictEqual(P.parse('Mohan ko 200 rupaye udhaar agle hafte dega').dueDays, 7);
  const d = P.parse('Mohan ko 200 rupaye udhaar shaniwar ko dega').dueDays;
  assert.ok(d >= 1 && d <= 7);
  assert.strictEqual(P.parse('Mohan ko 200 rupaye udhaar').dueDays, null);
});

test('Voice correction: delete last entry', () => {
  const r = P.parse('Sharma ji ka pichla entry delete karo');
  assert.strictEqual(r.intent, 'undo');
  assert.strictEqual(r.name, 'Sharma Ji');
  assert.strictEqual(P.parse('pichla entry hatao').intent, 'undo');
  assert.strictEqual(P.parse('पिछली एंट्री हटाओ').intent, 'undo');
});

test('Voice correction: "pichla 50 nahi 60 tha"', () => {
  const r = P.parse('Sharma ji ka pichla 50 nahi 60 tha');
  assert.strictEqual(r.intent, 'fix');
  assert.strictEqual(r.newAmount, 60);
  assert.strictEqual(r.name, 'Sharma Ji');
  assert.strictEqual(P.parse('pichla entry 80 badlo').newAmount, 80);
});

test('Credit is the default and mis-heard udhaar still counts', () => {
  assert.strictEqual(P.parse('Sharma ji ko 2 kilo chawal 120 rupaye').type, 'credit');
  assert.strictEqual(P.parse('शर्मा जी को चावल 120 रुपये उधर').type, 'credit');
  assert.strictEqual(P.parse('शर्मा जी को चावल 120 रुपये खाते में लिख दो').type, 'credit');
  assert.strictEqual(P.parse('Sharma ji ko chawal 120 rupaye nakad').type, 'cash');
  assert.strictEqual(P.parse('शर्मा जी को चावल 120 रुपये कैश').type, 'cash');
  assert.strictEqual(P.parse('Sharma ji ne 50 rupaye diye').type, 'payment');
});

test('"ke naam par" names the customer', () => {
  const a = P.parse('कविता के नाम पर 50 रुपए जमा');
  assert.strictEqual(a.name, 'कविता');
  assert.strictEqual(a.type, 'payment');
  assert.strictEqual(a.amount, 50);
  const b = P.parse('Kavita ke naam par 200 rupaye udhaar');
  assert.strictEqual(b.name, 'Kavita');
  assert.strictEqual(b.type, 'credit');
  assert.strictEqual(b.amount, 200);
});

test('Names match across scripts and spellings', () => {
  assert.strictEqual(P.skeleton('शर्मा'), P.skeleton('Sharma'));
  assert.strictEqual(P.skeleton('Sharmaa'), P.skeleton('sharma'));
  const customers = [{ id: 1, name: 'Sharma ji' }, { id: 2, name: 'Ramesh Kumar' }, { id: 3, name: 'Ramesh Yadav' }];
  assert.strictEqual(P.matchCustomers(P.tokenize('शर्मा जी'), customers).exact[0].id, 1);
  assert.strictEqual(P.matchCustomers(P.tokenize('ramesh'), customers).partial.length, 2);
  assert.strictEqual(P.matchCustomers(P.tokenize('Ramesh Kumar'), customers).exact[0].id, 2);
  assert.strictEqual(P.matchCustomers(P.tokenize('Geeta'), customers).exact.length, 0);
});

test('Itemised bill with prices, total and discount (nakad / udhaar)', () => {
  const say = 'Sharma ji ke 2 kilo chawal 50 rupees 3 kilo cheeni 30 rupees total 80 rupees 5 rupees ki choot ';
  const c = P.parse(say + 'nakad'), u = P.parse(say + 'udhar');
  assert.strictEqual(c.type, 'cash'); assert.strictEqual(u.type, 'credit');
  [c, u].forEach(r => {
    assert.strictEqual(r.name, 'Sharma Ji');
    assert.strictEqual(r.amount, 80); assert.strictEqual(r.discount, 5);
    assert.strictEqual(r.totalMismatch, null);
    assert.deepStrictEqual(r.items.map(i => [i.qty, i.unit, i.item, i.price]), [[2, 'kg', 'chawal', 50], [3, 'kg', 'cheeni', 30]]);
  });
});

test('Itemised bill in Devanagari', () => {
  const r = P.parse('शर्मा जी के 2 किलो चावल 50 रुपये 3 किलो चीनी 30 रुपये टोटल 80 रुपये 5 रुपये की छूट उधार');
  assert.strictEqual(r.amount, 80); assert.strictEqual(r.discount, 5); assert.strictEqual(r.type, 'credit');
  assert.strictEqual(r.items.length, 2); assert.strictEqual(r.items[1].price, 30);
});

test('A wrong spoken total is flagged, items win', () => {
  const r = P.parse('Sharma ji ke 2 kilo chawal 50 rupees 3 kilo cheeni 30 rupees total 90 rupees nakad');
  assert.strictEqual(r.amount, 80);
  assert.deepStrictEqual(r.totalMismatch, { stated: 90, sum: 80 });
});

test('"ke 50 rupaye jama" names the customer; "5 rupaye ki chhoot" alone does not', () => {
  const r = P.parse('Kavita ke 50 rupaye jama');
  assert.strictEqual(r.name, 'Kavita'); assert.strictEqual(r.type, 'payment'); assert.strictEqual(r.amount, 50);
  assert.deepStrictEqual(P.parse('5 rupaye ki chhoot').nameTokens, []);
});

test('Delete customer voice intent (Roman & Devanagari)', () => {
  const a = P.parse('Ramesh ko hata do');
  assert.strictEqual(a.intent, 'deleteCustomer');
  assert.strictEqual(a.name, 'Ramesh');
  const b = P.parse('रमेश कुमार को हटा दो');
  assert.strictEqual(b.intent, 'deleteCustomer');
  assert.strictEqual(b.name, 'रमेश कुमार');
  const c = P.parse('delete Sharma ji');
  assert.strictEqual(c.intent, 'deleteCustomer');
  assert.strictEqual(c.name, 'Sharma Ji');
  assert.strictEqual(P.parse('Sharma ji ka pichla entry delete karo').intent, 'undo');
});

console.log('\n' + passed + ' passed');
