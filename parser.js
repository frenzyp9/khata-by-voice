/*
 * Khata by Voice - speech text parser
 * Understands Hindi (Devanagari), Roman Hindi and Hinglish sentences.
 * No API keys, no network: plain rules, so it runs anywhere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KhataParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEV_DIGITS = '०१२३४५६७८९';

  var NUMBER_WORDS = {
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6,
    saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14,
    pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, pachees: 25,
    tees: 30, chalis: 40, pachaas: 50, pachas: 50, saath: 60, sattar: 70, assi: 80,
    nabbe: 90, dedh: 1.5, dhai: 2.5,
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6,
    'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13,
    'चौदह': 14, 'पंद्रह': 15, 'पन्द्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18,
    'उन्नीस': 19, 'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50,
    'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5
  };
  var MULTIPLIERS = { sau: 100, 'सौ': 100, hazaar: 1000, hazar: 1000, 'हज़ार': 1000, 'हजार': 1000 };

  var RUPEE = ['rupaye', 'rupay', 'rupya', 'rupaya', 'rupees', 'rupee', 'रुपए', 'रुपये', 'रुपया', 'रुपय', 'रू'];
  var UNITS = {
    kilo: 'kg', kg: 'kg', 'किलो': 'kg', gram: 'g', gm: 'g', 'ग्राम': 'g',
    packet: 'packet', 'पैकेट': 'packet', litre: 'L', liter: 'L', 'लीटर': 'L',
    dozen: 'dozen', 'दर्जन': 'dozen', piece: 'pc', pc: 'pc', 'पीस': 'pc',
    bottle: 'bottle', 'बोतल': 'bottle', dabba: 'box', 'डिब्बा': 'box'
  };
  // Chrome often hears "उधार" as "उधर" / "उदार", and shopkeepers say "khate mein likh do" for udhaar.
  var CREDIT_WORDS = ['udhaar', 'udhar', 'udhari', 'udhaari', 'udhr', 'uthar', 'उधार', 'उधारी', 'उधर', 'उदार', 'उधारि', 'उधारे', 'उधार्', 'baaki', 'बाकी', 'baki', 'बकाया', 'bakaya',
    'khata', 'khate', 'खाता', 'खाते', 'credit', 'क्रेडिट', 'baad', 'बाद'];
  var PAYMENT_WORDS = ['diye', 'diya', 'jama', 'wapas', 'chukaye', 'chukaya', 'paid',
    'दिए', 'दिये', 'दिया', 'जमा', 'वापस', 'चुकाए', 'चुकाया'];
  var CASH_WORDS = ['naqad', 'nakad', 'cash', 'नकद', 'कैश'];
  var FILLERS = ['likh', 'लिख', 'lo', 'लो', 'do', 'दो', 'de', 'दे', 'ke', 'के', 'ka', 'का', 'ki', 'की',
    'liye', 'लिए', 'par', 'पर', 'me', 'mein', 'में', 'hai', 'है', 'aur', 'और', 'bhi', 'भी',
    'kar', 'कर', 'karo', 'करो', 'ko', 'को', 'ne', 'ने', 'se', 'से', 'ye', 'ये', 'wo', 'वो',
    'aaj', 'आज', 'abhi', 'अभी', 'sirf', 'सिर्फ'];
  var NAME_MARKERS = ['ko', 'को', 'ne', 'ने'];
  var OWNER_MARKERS = ['ka', 'का', 'ki', 'की', 'ke', 'के'];
  var HONORIFICS = ['ji', 'जी', 'bhaiya', 'भैया', 'bhai', 'भाई', 'didi', 'दीदी', 'sahab', 'साहब',
    'uncle', 'अंकल', 'aunty', 'आंटी', 'madam', 'मैडम', 'sir', 'सर'];
  var VERBS_BEFORE_DO = ['likh', 'लिख', 'de', 'दे', 'kar', 'कर', 'karo', 'करो', 'hata', 'हटा', 'mita', 'मिटा'];

  // Bargaining: "20 rupaye chhoot", "20 rupaye kam kar diye", "discount 30", "10 rupaye maaf"
  var DISCOUNT_WORDS = ['chhoot', 'chhut', 'choot', 'chut', 'छूट', 'छुट', 'discount', 'डिस्काउंट', 'डिस्काउन्ट',
    'off', 'ऑफ', 'kam', 'कम', 'maaf', 'maf', 'माफ', 'माफ़', 'riyayat', 'रियायत', 'kamti', 'कमी',
    'chhod', 'chod', 'छोड', 'छोड़'];
  var CONNECTORS = ['ki', 'की', 'ka', 'का', 'ke', 'के', 'par', 'पर'];
  var DISCOUNT_TAIL = ['kar', 'कर', 'karo', 'करो', 'do', 'दो', 'de', 'दे', 'diye', 'दिए', 'दिये', 'diya', 'दिया',
    'di', 'दी', 'dena', 'देना', 'gaya', 'गया', 'gayi', 'गयी', 'hai', 'है', 'kiya', 'किया', 'liya', 'लिया', 'lo', 'लो'];

  // Final-price bargaining: "120 ka tha, 100 mein diya"
  var WAS_WORDS = ['tha', 'था', 'thi', 'थी', 'the', 'थे'];
  var FINAL_TAIL = DISCOUNT_TAIL.concat(['lagaya', 'लगाया', 'laga', 'लगा', 'mein', 'में', 'me', 'tak', 'तक', 'ka', 'का', 'ki', 'की']);
  // Due dates: "shaniwar ko dega", "2 din mein dega", "agle hafte"
  var DUE_CUES = ['dega', 'देगा', 'dungi', 'दूंगी', 'dunga', 'दूंगा', 'denge', 'देंगे', 'dene', 'देने', 'tak', 'तक', 'wapas', 'वापस', 'chukayega', 'चुकाएगा', 'lautayega', 'लौटाएगा'];
  var DUE_PREFIX = ['agle', 'अगले', 'agli', 'अगली', 'next', 'is', 'इस'];
  var DUE_SUFFIX = ['mein', 'में', 'me', 'baad', 'बाद', 'ko', 'को', 'tak', 'तक', 'ke', 'के'];
  var DAY_WORDS = { kal: 1, 'कल': 1, parso: 2, 'परसों': 2, tomorrow: 1 };
  var WEEKDAYS = { somwar: 1, somvar: 1, monday: 1, 'सोमवार': 1, mangalwar: 2, mangalvar: 2, tuesday: 2, 'मंगलवार': 2,
    budhwar: 3, budhvar: 3, wednesday: 3, 'बुधवार': 3, guruwar: 4, guruvar: 4, veerwar: 4, virwar: 4, thursday: 4, 'गुरुवार': 4, 'वीरवार': 4, 'बृहस्पतिवार': 4,
    shukrawar: 5, shukravar: 5, friday: 5, 'शुक्रवार': 5, shaniwar: 6, shanivar: 6, saturday: 6, 'शनिवार': 6,
    raviwar: 0, ravivar: 0, itwar: 0, sunday: 0, 'रविवार': 0 };
  // Bill total: "total 80 rupees", "kul 80", "80 rupees total"
  var TOTAL_WORDS = ['total', 'टोटल', 'kul', 'कुल', 'jod', 'जोड़', 'jodkar', 'milakar', 'milake', 'मिलाकर', 'मिलाके'];
  var TOTAL_SKIP = ['ka', 'का', 'hua', 'हुआ', 'hai', 'है', 'milakar', 'milake', 'मिलाकर', 'मिलाके', 'bill', 'बिल', 'rakam', 'रकम'];
  // Voice corrections: "pichla entry delete karo", "pichla 50 nahi 60 tha"
  var UNDO_WORDS = ['delete', 'hatao', 'हटाओ', 'hata', 'हटा', 'mitao', 'मिटाओ', 'mita', 'मिटा', 'undo', 'remove'];
  var LAST_WORDS = ['pichla', 'पिछला', 'pichli', 'पिछली', 'last', 'aakhri', 'आखिरी', 'akhri'];
  var FIX_WORDS = ['badlo', 'बदलो', 'change', 'sudharo', 'सुधारो'];
  var DEL_CUST_WORDS = UNDO_WORDS.concat(['डिलीट', 'हटाएँ', 'हटाएं', 'hatado', 'hataiye', 'हटाइए']);
  var DEL_CUST_SKIP = ['customer', 'ग्राहक', 'grahak', 'account', 'khata', 'खाता', 'pura', 'पूरा', 'naam', 'नाम',
    'ko', 'को', 'karo', 'करो', 'kar', 'कर', 'do', 'दो', 'de', 'दे', 'dijiye', 'दीजिए', 'se', 'से'];

  function has(list, w) { return list.indexOf(w) !== -1; }
  function isOwn(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }

  // ---------- text normalisation ----------
  function normalize(text) {
    var t = String(text || '').toLowerCase();
    t = t.replace(/[०-९]/g, function (d) { return String(DEV_DIGITS.indexOf(d)); });
    t = t.replace(/₹/g, ' rupaye ');
    t = t.replace(/(^|\s)rs\.?(?=\s|\d|$)/g, ' rupaye ');
    t = t.replace(/(\d),(\d)/g, '$1$2');
    t = t.replace(/\.(?!\d)/g, ' ').replace(/(\D)\./g, '$1 ');
    t = t.replace(/[।,?!;:"'()\-]/g, ' ');
    t = t.replace(/(\d)([^\d\s.])/g, '$1 $2').replace(/([^\d\s.])(\d)/g, '$1 $2');
    return t.replace(/\s+/g, ' ').trim();
  }
  function tokenize(text) {
    var n = normalize(text);
    return n ? n.split(' ') : [];
  }

  // ---------- numbers ("ek sau bees" -> 120, "dedh sau" -> 150) ----------
  function numberAt(tokens, i) {
    var total = 0, cur = 0, seen = false, j = i;
    while (j < tokens.length) {
      var w = tokens[j];
      if (/^\d+(\.\d+)?$/.test(w)) {
        cur += parseFloat(w); seen = true;
      } else if (isOwn(NUMBER_WORDS, w)) {
        if ((w === 'do' || w === 'दो') && j === i && i > 0 &&
            (has(VERBS_BEFORE_DO, tokens[i - 1]) || has(DISCOUNT_WORDS, tokens[i - 1]))) break;
        cur += NUMBER_WORDS[w]; seen = true;
      } else if (isOwn(MULTIPLIERS, w)) {
        var m = MULTIPLIERS[w];
        if (!seen) { cur = 1; seen = true; }
        if (m === 100) cur = cur * 100;
        else { total += cur * 1000; cur = 0; }
      } else {
        break;
      }
      j++;
    }
    if (!seen) return null;
    return { value: total + cur, next: j };
  }

  function findNumbers(tokens) {
    var out = [], i = 0;
    while (i < tokens.length) {
      var r = numberAt(tokens, i);
      if (r) { out.push({ value: r.value, start: i, end: r.next }); i = r.next; }
      else i++;
    }
    return out;
  }

  // ---------- Devanagari -> rough Roman, used to match names across scripts ----------
  var CONS = {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh',
    'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd',
    'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r',
    'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ज़': 'j', 'फ़': 'f', 'ड़': 'd', 'ढ़': 'dh'
  };
  var VOWELS = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri' };
  var MATRAS = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ं': 'n', 'ँ': '', 'ः': 'h' };

  function translit(s) {
    s = String(s).replace(/़/g, ''); // drop nukta
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (isOwn(CONS, ch)) {
        out += CONS[ch];
        var nx = s[i + 1];
        if (nx === '्') { i++; }
        else if (nx && isOwn(MATRAS, nx)) { /* matra added on next loop */ }
        else out += 'a';
      } else if (isOwn(VOWELS, ch)) out += VOWELS[ch];
      else if (isOwn(MATRAS, ch)) out += MATRAS[ch];
      else out += ch;
    }
    return out;
  }

  // consonant skeleton: "Sharma", "sharmaa", "शर्मा" all become "shrm"
  function skeleton(word) {
    var t = translit(String(word).toLowerCase());
    t = t.replace(/w/g, 'v').replace(/ph/g, 'f').replace(/z/g, 'j').replace(/q/g, 'k');
    t = t.replace(/[aeiou]/g, '').replace(/[^a-z]/g, '');
    return t.replace(/(.)\1+/g, '$1');
  }

  function coreTokens(tokens) {
    return tokens.filter(function (t) { return !has(HONORIFICS, t); });
  }
  function skeletons(tokens) {
    return coreTokens(tokens).map(skeleton).filter(Boolean);
  }

  // Find which saved customers a spoken name could mean.
  // customers: [{id, name}], spoken: array of tokens
  function matchCustomers(spoken, customers) {
    var sp = skeletons(spoken);
    var exact = [], partial = [];
    if (!sp.length) return { exact: exact, partial: partial };
    customers.forEach(function (c) {
      var cs = skeletons(tokenize(c.name));
      if (!cs.length) return;
      if (cs.length === sp.length && cs.every(function (x, i) { return x === sp[i]; })) exact.push(c);
      else if (sp.every(function (x) { return cs.indexOf(x) !== -1; })) partial.push(c);
    });
    return { exact: exact, partial: partial };
  }

  function displayName(tokens) {
    return tokens.map(function (t) {
      return /^[a-z]/.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : t;
    }).join(' ');
  }

  // ---------- intents ----------
  function containsAny(tokens, list) {
    return tokens.some(function (t) { return has(list, t); });
  }

  function parseYesNo(text) {
    var t = tokenize(text);
    var no = ['nahi', 'nahin', 'nahi', 'नहीं', 'नही', 'no', 'galat', 'गलत', 'cancel', 'कैंसिल', 'रद्द', 'ruko', 'रुको', 'mat', 'मत', 'stop'];
    var yes = ['haan', 'han', 'ha', 'haa', 'हाँ', 'हां', 'हा', 'yes', 'sahi', 'सही', 'theek', 'ठीक', 'ok', 'okay',
      'bilkul', 'बिल्कुल', 'likho', 'लिखो', 'kar', 'कर', 'done', 'accha', 'achha', 'अच्छा'];
    if (containsAny(t, no)) return 'no';
    if (containsAny(t, yes)) return 'yes';
    return null;
  }

  function parseAmountOnly(text) {
    var nums = findNumbers(tokenize(text));
    return nums.length ? nums[0].value : null;
  }

  function parse(text) {
    var tokens = tokenize(text);
    if (!tokens.length) return { intent: 'empty' };

    var asksBalance = containsAny(tokens, ['kitna', 'कितना', 'kitne', 'कितने', 'balance', 'बैलेंस', 'batao', 'बताओ', 'dikhao', 'दिखाओ', 'kya', 'क्या']) &&
      containsAny(tokens, CREDIT_WORDS.concat(['hisaab', 'हिसाब', 'balance', 'बैलेंस']));
    var asksSummary = containsAny(tokens, ['aaj', 'आज']) && containsAny(tokens, ['hisaab', 'हिसाब', 'summary', 'सारांश', 'bikri', 'बिक्री']);

    if (containsAny(tokens, LAST_WORDS)) {
      var oi = -1;
      for (var oj = 0; oj < tokens.length; oj++) { if (has(OWNER_MARKERS, tokens[oj])) { oi = oj; break; } }
      var who = oi > 0 ? tokens.slice(0, oi) : [];
      var ns = findNumbers(tokens);
      if (containsAny(tokens, UNDO_WORDS)) return { intent: 'undo', nameTokens: who, name: displayName(who) };
      var saysNo = containsAny(tokens, ['nahi', 'nahin', 'नहीं', 'नही']);
      if (saysNo && ns.length >= 2) return { intent: 'fix', nameTokens: who, name: displayName(who), newAmount: ns[1].value };
      if (containsAny(tokens, FIX_WORDS) && ns.length >= 1) return { intent: 'fix', nameTokens: who, name: displayName(who), newAmount: ns[ns.length - 1].value };
    }
    if (asksSummary) return { intent: 'summary' };
    if (!containsAny(tokens, LAST_WORDS) && containsAny(tokens, DEL_CUST_WORDS) && !containsAny(tokens, ['entry', 'एंट्री']) && !findNumbers(tokens).length) {
      var whoCust = tokens.filter(function (t) { return !has(DEL_CUST_WORDS, t) && !has(DEL_CUST_SKIP, t); });
      return { intent: 'deleteCustomer', nameTokens: whoCust, name: displayName(whoCust) };
    }
    if (asksBalance || (containsAny(tokens, ['hisaab', 'हिसाब']) && containsAny(tokens, OWNER_MARKERS) && !containsAny(tokens, ['aaj', 'आज']))) {
      var idx = -1;
      for (var i = 0; i < tokens.length; i++) { if (has(OWNER_MARKERS, tokens[i])) { idx = i; break; } }
      var nameTokens = idx > 0 ? tokens.slice(0, idx) : [];
      return { intent: 'balance', nameTokens: nameTokens, name: displayName(nameTokens) };
    }
    return parseEntry(tokens);
  }

  // Finds one discount phrase. Returns {value, used} where used marks every token the phrase consumed
  // (the number, "rupaye", connectors like "ki", the discount word and trailing verbs like "kar diye").
  function findDiscount(rest) {
    var used = {}, value = 0;
    for (var d = 0; d < rest.length; d++) {
      if (!has(DISCOUNT_WORDS, rest[d])) continue;
      var val = null, tailFrom = d + 1, mark = [d];
      var after = numberAt(rest, d + 1);
      if (after) {
        // "chhoot 20 rupaye", "discount 30"
        val = after.value; tailFrom = after.next;
        for (var k = d + 1; k < after.next; k++) mark.push(k);
        if (has(RUPEE, rest[tailFrom])) { mark.push(tailFrom); tailFrom++; }
      } else {
        // "20 rupaye chhoot", "20 rupaye ki chhoot", "20 rupaye kam kar diye"
        var j = d - 1;
        while (j >= 0 && has(CONNECTORS, rest[j])) { mark.push(j); j--; }
        if (j >= 0 && has(RUPEE, rest[j])) { mark.push(j); j--; }
        var start = -1, v = null;
        if (j >= 0 && /^\d+(\.\d+)?$/.test(rest[j])) { start = j; v = parseFloat(rest[j]); }
        else {
          for (var s = j; s >= 0 && s >= j - 4; s--) {
            var r = numberAt(rest, s);
            if (r && r.next === j + 1) { start = s; v = r.value; }
          }
        }
        if (start < 0) continue;
        val = v;
        for (var q = start; q <= j; q++) mark.push(q);
      }
      if (val === null) continue;
      while (tailFrom < rest.length && has(DISCOUNT_TAIL, rest[tailFrom])) { mark.push(tailFrom); tailFrom++; }
      mark.forEach(function (idx) { used[idx] = true; });
      value = val;
      break;
    }
    return { value: value, used: used };
  }

  function numberEndingAt(rest, j) {
    for (var s = j; s >= 0 && s >= j - 4; s--) {
      var r = numberAt(rest, s);
      if (r && r.next === j + 1) return { value: r.value, start: s };
    }
    return null;
  }

  // "120 ka tha, 100 mein diya" -> price 120, discount 20
  function findFinalPrice(rest) {
    for (var t = 0; t < rest.length; t++) {
      if (!has(WAS_WORDS, rest[t])) continue;
      var mark = [t], j = t - 1;
      while (j >= 0 && (has(CONNECTORS, rest[j]) || has(RUPEE, rest[j]))) { mark.push(j); j--; }
      if (j < 0) continue;
      var A = numberEndingAt(rest, j);
      if (!A) continue;
      for (var q = A.start; q <= j; q++) mark.push(q);
      var rb = numberAt(rest, t + 1);
      if (!rb || rb.value >= A.value) continue;
      for (var q2 = t + 1; q2 < rb.next; q2++) mark.push(q2);
      var e = rb.next;
      if (has(RUPEE, rest[e])) { mark.push(e); e++; }
      while (e < rest.length && has(FINAL_TAIL, rest[e])) { mark.push(e); e++; }
      var used = {}; mark.forEach(function (k) { used[k] = true; });
      return { amount: A.value, discount: A.value - rb.value, used: used };
    }
    return null;
  }

  // "300 ka saman, 100 abhi diye, baaki udhaar" -> paid now: 100
  function findPaid(rest, usedAlready) {
    for (var p = 0; p < rest.length; p++) {
      if (usedAlready[p] || !has(PAYMENT_WORDS, rest[p])) continue;
      var j = p - 1, mark = [p];
      while (j >= 0 && (rest[j] === 'abhi' || rest[j] === 'अभी' || has(RUPEE, rest[j]))) { mark.push(j); j--; }
      if (j < 0) continue;
      var n = numberEndingAt(rest, j);
      if (!n) continue;
      for (var q = n.start; q <= j; q++) mark.push(q);
      var used = {}; mark.forEach(function (k) { used[k] = true; });
      return { value: n.value, used: used };
    }
    return null;
  }

  function findDue(rest, usedAlready) {
    var days = null, mark = [];
    var cue = rest.some(function (w, i) { return !usedAlready[i] && has(DUE_CUES, w); });
    for (var i = 0; i < rest.length && days === null; i++) {
      if (usedAlready[i]) continue;
      var w = rest[i];
      if (isOwn(DAY_WORDS, w) && cue) { days = DAY_WORDS[w]; mark.push(i); }
      else if (isOwn(WEEKDAYS, w) && cue) {
        var today = new Date().getDay();
        days = ((WEEKDAYS[w] - today + 7) % 7) || 7; mark.push(i);
      } else if (has(['din', 'दिन', 'days', 'day'], w) && i > 0) {
        var n = numberEndingAt(rest, i - 1);
        if (n && (cue || has(DUE_SUFFIX, rest[i + 1]))) { days = n.value; mark.push(i); for (var q = n.start; q < i; q++) mark.push(q); }
      } else if (has(['hafte', 'हफ्ते', 'hafta', 'हफ्ता', 'week'], w) && (cue || has(DUE_SUFFIX, rest[i + 1]) || has(DUE_PREFIX, rest[i - 1]))) {
        var wn = i > 0 ? numberEndingAt(rest, i - 1) : null;
        days = 7 * (wn ? wn.value : 1); mark.push(i); if (wn) for (var q2 = wn.start; q2 < i; q2++) mark.push(q2);
      } else if (has(['mahine', 'महीने', 'mahina', 'महीना', 'month'], w) && (cue || has(DUE_SUFFIX, rest[i + 1]) || has(DUE_PREFIX, rest[i - 1]))) {
        days = 30; mark.push(i);
      }
    }
    if (days === null) return null;
    var used = {}; mark.forEach(function (k) { used[k] = true; });
    var first = Math.min.apply(null, mark), last = Math.max.apply(null, mark);
    if (first > 0 && has(DUE_PREFIX, rest[first - 1])) used[first - 1] = true;
    for (var k = last + 1; k < rest.length && has(DUE_SUFFIX, rest[k]); k++) used[k] = true;
    rest.forEach(function (w2, k2) { if (has(DUE_CUES, w2)) used[k2] = true; });
    return { days: days, used: used };
  }

  // "total 80 rupees" -> 80, and "80 rupees total" -> 80 (the number after the word wins)
  function findTotal(rest, usedAlready) {
    for (var t = 0; t < rest.length; t++) {
      if (usedAlready[t] || !has(TOTAL_WORDS, rest[t])) continue;
      var mark = [t], k = t + 1;
      while (k < rest.length && has(TOTAL_SKIP, rest[k])) { mark.push(k); k++; }
      var after = k < rest.length && !usedAlready[k] ? numberAt(rest, k) : null;
      var val = null;
      if (after) {
        val = after.value;
        for (var q = k; q < after.next; q++) mark.push(q);
        if (has(RUPEE, rest[after.next])) mark.push(after.next);
      } else {
        var j = t - 1;
        while (j >= 0 && (has(RUPEE, rest[j]) || has(TOTAL_SKIP, rest[j]))) { mark.push(j); j--; }
        var n = j >= 0 && !usedAlready[j] ? numberEndingAt(rest, j) : null;
        if (!n) continue;
        val = n.value;
        for (var q2 = n.start; q2 <= j; q2++) mark.push(q2);
      }
      var used = {}; mark.forEach(function (x) { used[x] = true; });
      return { value: val, used: used };
    }
    return null;
  }

  function parseEntry(tokens) {
    var marker = -1, skip = 1, markerWord = null;
    for (var i = 1; i < tokens.length; i++) {
      if (has(NAME_MARKERS, tokens[i])) { marker = i; markerWord = tokens[i]; break; }
      // "Kavita ke naam par 50 rupaye jama", "Kavita ke khate mein 50 ..."
      if (has(['ke', 'के'], tokens[i]) && has(['naam', 'नाम', 'khate', 'खाते', 'khata', 'खाता'], tokens[i + 1])) {
        marker = i; markerWord = 'ko'; skip = has(['par', 'पर', 'mein', 'में', 'me'], tokens[i + 2]) ? 3 : 2; break;
      }
    }
    if (marker < 0) {
      // "Sharma ji ke 2 kilo chawal 50 rupees ..." : no ko/ne, so "ke" right after a short name marks the customer
      for (var ki = 1; ki <= 3 && ki < tokens.length - 1; ki++) {
        if (!has(['ke', 'के'], tokens[ki])) continue;
        var head = tokens.slice(0, ki);
        var clean = head.every(function (w, wi) { return !numberAt(head, wi) && !has(RUPEE, w) && !has(DISCOUNT_WORDS, w) && !isOwn(UNITS, w); });
        if (clean) { marker = ki; markerWord = 'ko'; skip = 1; }
        break;
      }
    }
    var nameTokens = marker > 0 ? tokens.slice(0, marker) : [];
    var rest = marker > 0 ? tokens.slice(marker + skip) : tokens.slice();

    var fp = findFinalPrice(rest);
    var disc = fp ? { value: fp.discount, used: fp.used } : findDiscount(rest);
    var isKo = markerWord === 'ko' || markerWord === 'को';
    var paid = 0;
    if (isKo) {
      var pd = findPaid(rest, disc.used);
      if (pd) {
        var merged = {}; Object.keys(disc.used).forEach(function (k) { merged[k] = true; });
        Object.keys(pd.used).forEach(function (k) { merged[k] = true; });
        var leftover = findNumbers(rest.map(function (w, i) { return merged[i] ? '_' : w; })).filter(function (n) { return !isOwn(UNITS, rest[n.end]); });
        if (leftover.length) { paid = pd.value; disc = { value: disc.value, used: merged }; }
      }
    }
    var due = findDue(rest, disc.used);
    if (due) { var m2 = {}; Object.keys(disc.used).forEach(function (k) { m2[k] = true; }); Object.keys(due.used).forEach(function (k) { m2[k] = true; }); disc = { value: disc.value, used: m2 }; }
    var tot = findTotal(rest, disc.used);
    if (tot) { var m3 = {}; Object.keys(disc.used).forEach(function (k) { m3[k] = true; }); Object.keys(tot.used).forEach(function (k) { m3[k] = true; }); disc = { value: disc.value, used: m3 }; }
    var work = rest.map(function (w, i) { return disc.used[i] ? '_' : w; });
    var nums = findNumbers(work);
    var consumed = {};
    Object.keys(disc.used).forEach(function (k) { consumed[k] = true; });
    var amount = null, qty = null, unit = null;

    nums.forEach(function (n) {
      for (var k = n.start; k < n.end; k++) consumed[k] = true;
      var after = rest[n.end];
      n.rupee = has(RUPEE, after);
      n.unit = isOwn(UNITS, after) ? UNITS[after] : null;
      if (n.rupee) consumed[n.end] = true;
      if (n.unit) consumed[n.end] = true;
    });

    var rupeeNum = nums.filter(function (n) { return n.rupee; })[0];
    if (rupeeNum) amount = rupeeNum.value;
    else if (markerWord === 'ne' || markerWord === 'ने') {
      var plain = nums.filter(function (n) { return !n.unit; })[0];
      if (plain) amount = plain.value;
    } else {
      var plains = nums.filter(function (n) { return !n.unit; });
      if (plains.length) amount = plains[plains.length - 1].value;
    }
    if (fp) amount = fp.amount;

    // words inside the discount phrase ("kam kar diye") must not count as payment words
    var free = rest.filter(function (w, i) { return !disc.used[i]; });
    // an entry for a customer is udhaar unless the shopkeeper says cash or payment: this is a credit ledger
    var type = isKo && !containsAny(free, CASH_WORDS) ? 'credit' : 'cash';
    if (paid) type = 'credit';
    else if (markerWord === 'ne' || markerWord === 'ने' || containsAny(free, PAYMENT_WORDS)) type = 'payment';
    else if (containsAny(free, CREDIT_WORDS)) type = 'credit';
    else if (containsAny(free, CASH_WORDS)) type = 'cash';

    // items: every "<number> <unit>" starts a new item ("2 kilo chawal 50 rupees 3 kilo cheeni 30 rupees").
    // A rupee number (or a plain number after the item) is that item's price.
    var items = [], cur = null;
    function flush() {
      if (cur && (cur.words.length || cur.qty !== null)) {
        var last = items[items.length - 1];
        if (!cur.words.length && last && last.qty === null) {
          last.qty = cur.qty; last.unit = cur.unit;
          if (cur.price != null && last.price == null) last.price = cur.price;
        } else items.push({ qty: cur.qty, unit: cur.unit, item: cur.words.join(' '), price: cur.price });
      }
      cur = null;
    }
    var starts = {}, priceAt = {};
    nums.forEach(function (n) { if (n.unit) starts[n.start] = n; else priceAt[n.start] = n; });
    function isWord(i) {
      var x = rest[i];
      return x !== undefined && !consumed[i] && !has(RUPEE, x) && !has(CREDIT_WORDS, x) && !has(PAYMENT_WORDS, x) && !has(CASH_WORDS, x) && !has(FILLERS, x) && !isOwn(UNITS, x);
    }
    rest.forEach(function (w, idx) {
      if (starts[idx]) { flush(); cur = { qty: starts[idx].value, unit: starts[idx].unit, words: [], price: null }; return; }
      var pn = priceAt[idx];
      if (pn) {
        if (!pn.rupee && cur && cur.price != null && isWord(pn.end)) {   // "... 50 rupees 3 biscuit 30 rupees": 3 is a quantity
          flush(); cur = { qty: pn.value, unit: null, words: [], price: null }; return;
        }
        if (cur || items.length) {
          var tgt = cur || items[items.length - 1];
          if (tgt.price == null) tgt.price = pn.value;
          else { flush(); cur = { qty: null, unit: null, words: [], price: pn.value }; }
        } else if (pn.rupee) cur = { qty: null, unit: null, words: [], price: pn.value };
        return;
      }
      if (consumed[idx]) return;
      if (has(RUPEE, w) || has(CREDIT_WORDS, w) || has(PAYMENT_WORDS, w) || has(CASH_WORDS, w) || has(FILLERS, w)) return;
      if (isOwn(UNITS, w)) return;
      if (!cur) cur = { qty: null, unit: null, words: [], price: null };
      cur.words.push(w);
    });
    flush();
    if (items.length) { qty = items[0].qty; unit = items[0].unit; }
    var priced = items.filter(function (it) { return it.price != null; });
    var itemsSum = priced.reduce(function (s2, it) { return s2 + it.price; }, 0);
    var totalMismatch = null;
    if (!fp) {
      if (priced.length) amount = itemsSum;
      else if (tot) amount = tot.value;
      if (tot && priced.length && tot.value !== itemsSum) totalMismatch = { stated: tot.value, sum: itemsSum };
    }

    var missing = [];
    if (!nameTokens.length) missing.push('name');
    if (amount === null || amount === undefined) missing.push('amount');

    return {
      intent: 'entry',
      nameTokens: nameTokens,
      name: displayName(nameTokens),
      item: items.map(function (it) { return it.item; }).filter(Boolean).join(', '),
      items: items,
      totalMismatch: totalMismatch,
      qty: qty,
      unit: unit,
      amount: amount,
      discount: disc.value || 0,
      paid: paid,
      dueDays: due ? due.days : null,
      type: type,
      missing: missing
    };
  }

  return {
    normalize: normalize,
    tokenize: tokenize,
    parse: parse,
    parseYesNo: parseYesNo,
    parseAmountOnly: parseAmountOnly,
    skeleton: skeleton,
    matchCustomers: matchCustomers,
    displayName: displayName
  };
});
