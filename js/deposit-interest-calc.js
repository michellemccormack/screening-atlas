/* Security Deposit Interest Calculator (Screening Atlas). Plain JS, no backend, nothing leaves the browser.
   Rules are taken from the statutes linked in each result and on /security-deposit-interest-by-state/. */
(function (root) {
  'use strict';
  var SRC = {
    ma: ['M.G.L. c.186 s.15B(3)(b)', 'https://malegislature.gov/Laws/GeneralLaws/PartII/TitleI/Chapter186/Section15B'],
    ct: ['C.G.S. 47a-21(i)', 'https://www.cga.ct.gov/current/pub/chap_831.htm'],
    ctdob: ['CT Dept. of Banking deposit index table', 'https://portal.ct.gov/dob/rental-security-deposits/rental-security-deposits/deposit-index-and-interest-rates'],
    ny: ['N.Y. Gen. Oblig. Law 7-103', 'https://www.nysenate.gov/legislation/laws/GOB/7-103'],
    mn: ['Minn. Stat. 504B.178 subd. 2', 'https://www.revisor.mn.gov/statutes/cite/504B.178'],
    md: ['Md. Real Prop. 8-203(e)', 'https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=grp&section=8-203&enactments=false'],
    il: ['765 ILCS 715/1 and 715/2', 'https://www.ilga.gov/legislation/ilcs/ilcs3.asp?ActID=2203&ChapterID=62'],
    nh6: ['N.H. RSA 540-A:6, IV', 'https://gc.nh.gov/rsa/html/LV/540-A/540-A-6.htm'],
    nh5: ['N.H. RSA 540-A:5, I', 'https://gc.nh.gov/rsa/html/LV/540-A/540-A-5.htm'],
    oh: ['Ohio R.C. 5321.16(A)', 'https://codes.ohio.gov/ohio-revised-code/section-5321.16'],
    fl: ['Fla. Stat. 83.49(1)', 'https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0000-0099/0083/Sections/0083.49.html']
  };
  // Deposit index by calendar year, from the CT Department of Banking page (2012 onward, the years the statute ties to the index in 36a-26).
  var CT_INDEX = { 2012: 0.16, 2013: 0.11, 2014: 0.09, 2015: 0.08, 2016: 0.08, 2017: 0.08, 2018: 0.09, 2019: 0.15, 2020: 0.15, 2021: 0.08, 2022: 0.06, 2023: 0.27, 2024: 0.55, 2025: 0.52, 2026: 0.49, 2027: 0.52 };
  var COVERED = ['Connecticut', 'Florida', 'Illinois', 'Maryland', 'Massachusetts', 'Minnesota', 'New Hampshire', 'New York', 'Ohio'];
  var ALL = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'];

  var MS = 86400000;
  function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
  function dim(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
  function addMonths(ms, n) { var d = new Date(ms); var y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate(); var ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12; return Date.UTC(ty, tm, Math.min(day, dim(ty, tm))); }
  function fullMonths(a, b) { var x = new Date(a), y = new Date(b); var n = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + (y.getUTCMonth() - x.getUTCMonth()); if (y.getUTCDate() < x.getUTCDate()) n -= 1; return Math.max(0, n); }
  function days(a, b) { return Math.round((b - a) / MS); }
  function money(v) { return '$' + (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function pct(v) { return (Math.round(v * 1000) / 1000) + '%'; }
  function fmtDate(ms) { var d = new Date(ms); return ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'][d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
  function num(v) { if (v === '' || v === null || v === undefined) return null; var n = parseFloat(String(v).replace(/[$,%\s,]/g, '')); return isNaN(n) ? null : n; }
  function cite() { var out = []; for (var i = 0; i < arguments.length; i++) out.push({ label: SRC[arguments[i]][0], url: SRC[arguments[i]][1] }); return out; }

  // result: { kind: 'amount' | 'none' | 'needs' | 'error' | 'notcovered', amount, headline, lines[], notes[], cites[] }
  function calc(q) {
    var st = q.state, dep = num(q.deposit), start = parse(q.start), end = parse(q.end);
    if (!st) return { kind: 'needs', headline: 'Choose a state to begin.', lines: [], notes: [], cites: [] };
    if (COVERED.indexOf(st) < 0) return { kind: 'notcovered', headline: st + ' is not covered by this calculator.', lines: ['We have only checked the nine states in the menu against their statutes. That says nothing either way about whether ' + st + ' or a city there requires interest on deposits. Check the state statute and any local ordinance, or ask a local attorney or tenant-landlord agency.'], notes: [], cites: [] };
    if (dep === null || dep <= 0) return { kind: 'needs', headline: 'Enter the deposit amount.', lines: [], notes: [], cites: [] };
    if (start === null || end === null) return { kind: 'needs', headline: 'Enter both dates.', lines: [], notes: [], cites: [] };
    if (end <= start) return { kind: 'error', headline: 'The end date must be after the date the deposit was received.', lines: [], notes: [], cites: [] };
    var held = days(start, end), L = [], N = [], r;
    var out = function (kind, amount, headline, c) { return { kind: kind, amount: amount, headline: headline, lines: L, notes: N, cites: c }; };
    L.push('Deposit ' + money(dep) + ' held from ' + fmtDate(start) + ' to ' + fmtDate(end) + ' (' + held + ' days).');

    if (st === 'Massachusetts') {
      var c = cite('ma');
      if (end < addMonths(start, 12)) {
        L.push('Under c.186 s.15B(3)(b), interest is owed by a lessor who holds the deposit for one year or longer. This deposit was held less than a year (a year would end ' + fmtDate(addMonths(start, 12)) + ').');
        N.push('Rent paid in advance for the last month of the tenancy is treated separately and earns interest from the first day of the tenancy (15B(2)(a)). This tool does not calculate that.');
        return out('none', 0, 'No interest required on the deposit under this section (held under one year).', c);
      }
      var rate = 5, bank = num(q.bankRate);
      if (bank !== null && bank >= 0 && bank < 5) { rate = bank; L.push('Rate: the lesser amount the bank actually paid, ' + pct(bank) + ', instead of 5%.'); }
      else L.push('Rate: 5% a year (or the lesser amount the bank holding the deposit paid; enter that rate below if it was less).');
      var a = dep * rate / 100 * held / 365;
      L.push(money(dep) + ' x ' + pct(rate) + ' x ' + held + '/365 = ' + money(a) + '.');
      N.push('Interest is due at the end of each year of the tenancy; if the tenancy ends before an anniversary, all accrued interest is due within 30 days of termination. The statute does not compound it, and this estimate is simple interest by the day.');
      return out('amount', a, 'Estimated interest owed: ' + money(a), c);
    }

    if (st === 'Connecticut') {
      var c2 = cite('ct', 'ctdob');
      if (q.student) return out('none', 0, 'No interest required: Connecticut excludes housing owned or controlled by an educational institution and used to house its students and families.', c2);
      var y0 = new Date(start).getUTCFullYear(), y1 = new Date(end).getUTCFullYear();
      if (y0 < 2012) return { kind: 'error', headline: 'This calculator uses Connecticut deposit-index rates from 2012 on. Use a deposit date in 2012 or later.', lines: [], notes: [], cites: c2 };
      if (y1 > 2027) return { kind: 'error', headline: 'The Department of Banking has published the deposit index only through 2027. Use an end date in 2027 or earlier.', lines: [], notes: [], cites: c2 };
      var total = 0;
      for (var y = y0; y <= y1; y++) {
        var s = Math.max(start, Date.UTC(y, 0, 1)), e = Math.min(end, Date.UTC(y + 1, 0, 1));
        var d = days(s, e); if (d <= 0) continue;
        var diy = days(Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1));
        var part = dep * CT_INDEX[y] / 100 * d / diy; total += part;
        L.push(y + ': ' + money(dep) + ' x ' + pct(CT_INDEX[y]) + ' x ' + d + '/' + diy + ' = ' + money(part));
      }
      N.push('Connecticut sets a minimum: the rate must be not less than the deposit index for each calendar year. A landlord can pay more.');
      N.push('No interest accrues for a month in which the tenant was more than 10 days late with rent, unless the landlord charged a late fee. This estimate does not remove any such months.');
      N.push('The statute defines accrued interest as "compounded annually to the extent applicable" (47a-21(a)(1)). This estimate is simple interest by the day, so a deposit whose interest sat unpaid for years could come out slightly higher.');
      return out('amount', total, 'Estimated minimum interest owed: ' + money(total), c2);
    }

    if (st === 'New York') {
      var c3 = cite('ny'), rate3 = num(q.bankRate);
      if (q.units === 'fewer' && !q.interestBearing) return out('none', 0, 'No interest owed on these facts: the 6-or-more-unit interest-bearing account rule does not apply, and the deposit was not put in an interest-bearing account.', c3);
      if (rate3 === null) return { kind: 'needs', headline: 'Enter the annual rate the bank paid on the account holding the deposit.', lines: [], notes: [], cites: c3 };
      var net = Math.max(0, rate3 - 1), a3 = dep * net / 100 * held / 365;
      L.push('Bank rate ' + pct(rate3) + ' less the landlord\'s 1% a year administration expense = ' + pct(net) + ' to the tenant.');
      L.push(money(dep) + ' x ' + pct(net) + ' x ' + held + '/365 = ' + money(a3) + '.');
      N.push('New York passes through the interest the bank actually paid, less 1% of the deposit a year. This estimate uses the single rate you entered, simple by the day. Use the bank\'s statements for the real figure.');
      N.push('Buildings with six or more units must keep deposits in an interest-bearing account at the prevailing local rate. The interest is held in trust until repayment or paid annually.');
      return out('amount', a3, 'Estimated interest owed to the tenant: ' + money(a3), c3);
    }

    if (st === 'Minnesota') {
      var c4 = cite('mn'), sd = new Date(start), nextFirst = Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth() + 1, 1), ed = new Date(end), lastDay = Date.UTC(ed.getUTCFullYear(), ed.getUTCMonth(), dim(ed.getUTCFullYear(), ed.getUTCMonth()));
      var d4 = days(nextFirst, lastDay) + 1;
      if (d4 <= 0) return out('none', 0, 'No interest: the interest period (from the first day of the month after the deposit was paid) has not started.', c4);
      var a4 = dep * 0.01 * d4 / 365;
      L.push('Interest runs from the first day of the month after the deposit was fully paid (' + fmtDate(nextFirst) + ') to the last day of the month in which the landlord returns the deposit or the written statement (' + fmtDate(lastDay) + '): ' + d4 + ' days.');
      L.push(money(dep) + ' x 1% x ' + d4 + '/365 = ' + money(a4) + '.');
      N.push('Minnesota says "one percent per annum" simple, non-compounded interest but does not say how to count days. This estimate uses days over 365.');
      if (a4 < 1) { N.push('Any interest amount less than $1 is excluded.'); return out('none', 0, 'No interest owed: the computed amount (' + money(a4) + ') is under $1, which the statute excludes.', c4); }
      N.push('For the end date, enter the date the landlord returns the deposit (or the written statement of reasons); if it is late or a court judgment comes first, the period ends at the earlier of the compliance month or the judgment date.');
      return out('amount', a4, 'Estimated interest owed: ' + money(a4), c4);
    }

    if (st === 'Maryland') {
      var c5 = cite('md');
      if (dep < 50) return out('none', 0, 'No interest required: Maryland pays interest only on security deposits of $50 or more.', c5);
      if (end < addMonths(start, 6)) return out('none', 0, 'No interest required: Maryland requires the landlord to have held the deposit at least 6 months (6 months would end ' + fmtDate(addMonths(start, 6)) + ').', c5);
      var tr = num(q.treasury), rate5 = Math.max(1.5, tr === null ? 0 : tr), fm = fullMonths(start, end);
      var a5 = dep * rate5 / 100 * fm / 12;
      L.push('Rate: the greater of 1.5% and the 1-year Treasury yield curve rate on the first business day of the year' + (tr === null ? ' (not entered, so 1.5% is used as the floor)' : ' (you entered ' + pct(tr) + ')') + ' = ' + pct(rate5) + '.');
      L.push('Interest accrues in whole months only, not for any period shorter than a full month: ' + fm + ' full months.');
      L.push(money(dep) + ' x ' + pct(rate5) + ' x ' + fm + '/12 = ' + money(a5) + '.');
      if (tr === null) N.push('This is a minimum. If the Treasury rate for the year was above 1.5%, the interest is higher. Enter it above to include it.');
      N.push('The statute sets the rate by the year; if the tenancy spans years with different Treasury rates, calculate each year separately. Interest is not compounded.');
      return out('amount', a5, (tr === null ? 'Estimated minimum interest owed: ' : 'Estimated interest owed: ') + money(a5), c5);
    }

    if (st === 'Illinois') {
      var c6 = cite('il');
      if (q.units !== '25plus') return out('none', 0, 'No interest required under the Security Deposit Interest Act: it applies to lessors of residential property with 25 or more units in one building or a complex on contiguous parcels.', c6);
      if (q.publicHousing) return out('none', 0, 'No interest required: the Act does not apply to deposits for public housing.', c6);
      if (end <= addMonths(start, 6)) return out('none', 0, 'No interest required: the Act applies to a deposit held more than 6 months (6 months would end ' + fmtDate(addMonths(start, 6)) + ').', c6);
      var r6 = num(q.bankRate);
      if (r6 === null) return { kind: 'needs', headline: 'Enter the rate the largest Illinois commercial bank paid on minimum-deposit passbook savings as of December 31 of the year before the lease began.', lines: [], notes: [], cites: c6 };
      var a6 = dep * r6 / 100 * held / 365;
      L.push(money(dep) + ' x ' + pct(r6) + ' x ' + held + '/365 = ' + money(a6) + ', computed from the date of the deposit.');
      N.push('The lessor pays accumulated interest within 30 days after each 12-month rental period once it reaches $5, by cash or rent credit (unless the lessee is in default). All unpaid interest is due when the tenancy ends, however small.');
      N.push('A lessor who willfully fails to pay is liable for an amount equal to the security deposit, plus court costs and attorney fees.');
      return out('amount', a6, 'Estimated interest owed: ' + money(a6), c6);
    }

    if (st === 'New Hampshire') {
      var c7 = cite('nh6', 'nh5');
      if ((q.landlordType === 'single' || q.landlordType === 'owner5') && !q.over60) return out('none', 0, 'No interest required: RSA 540-A:5 does not treat this owner as a "landlord" for the deposit rules.', c7);
      if (end < addMonths(start, 12)) return out('none', 0, 'No interest required yet: New Hampshire requires interest when the landlord holds the deposit for one year or longer (a year would end ' + fmtDate(addMonths(start, 12)) + ').', c7);
      var r7 = num(q.bankRate);
      if (r7 === null) return { kind: 'needs', headline: 'Enter the rate paid on regular savings accounts at the bank, savings and loan or credit union holding the deposit.', lines: [], notes: [], cites: c7 };
      var a7 = dep * r7 / 100 * held / 365;
      L.push(money(dep) + ' x ' + pct(r7) + ' x ' + held + '/365 = ' + money(a7) + ', counted from the date the landlord received the deposit.');
      N.push('If the landlord mingles deposits in one account, the landlord pays the actual interest earned on that account proportionately to each tenant.');
      N.push('A tenant may request accrued interest every 3 years, 30 days before that year\'s tenancy ends.');
      return out('amount', a7, 'Estimated interest owed: ' + money(a7), c7);
    }

    if (st === 'Ohio') {
      var c8 = cite('oh'), rent = num(q.rent);
      if (rent === null || rent < 0) return { kind: 'needs', headline: 'Enter the monthly rent (Ohio charges interest only on the part of the deposit above $50 or one month\'s rent).', lines: [], notes: [], cites: c8 };
      if (end < addMonths(start, 6)) return out('none', 0, 'No interest required: Ohio requires interest if the tenant remains in possession six months or more (six months would end ' + fmtDate(addMonths(start, 6)) + ').', c8);
      var floor = Math.max(50, rent), excess = Math.max(0, dep - floor);
      if (excess === 0) return out('none', 0, 'No interest required: the deposit does not exceed the greater of $50 or one month\'s rent (' + money(floor) + ').', c8);
      var a8 = excess * 0.05 * held / 365;
      L.push('Interest applies only to the excess over the greater of $50 or one month\'s rent: ' + money(dep) + ' - ' + money(floor) + ' = ' + money(excess) + '.');
      L.push(money(excess) + ' x 5% x ' + held + '/365 = ' + money(a8) + '.');
      N.push('The statute says the interest is "computed and paid annually by the landlord to the tenant." It sets 5% per annum and does not say how to count partial years; this estimate uses days over 365.');
      return out('amount', a8, 'Estimated interest owed: ' + money(a8), c8);
    }

    if (st === 'Florida') {
      var c9 = cite('fl');
      if (q.holding === 'none') {
        N.push('Under 83.49(1)(a) the landlord may hold the deposit in a separate non-interest-bearing account. The landlord must tell the tenant in writing whether the tenant is entitled to interest (83.49(2)(c)).');
        return out('none', 0, 'No interest required: Florida lets the landlord hold the deposit in a separate non-interest-bearing account.', c9);
      }
      var a9 = dep * 0.05 * held / 365;
      if (q.holding === 'bond') {
        L.push('Surety-bond option (83.49(1)(c)): 5% a year simple interest on top of posting the bond. ' + money(dep) + ' x 5% x ' + held + '/365 = ' + money(a9) + '.');
        return out('amount', a9, 'Estimated interest owed: ' + money(a9), c9);
      }
      var r9 = num(q.bankRate);
      L.push('Interest-bearing account option (83.49(1)(b)): the tenant gets at least 75% of the annualized average interest rate payable on the account, or 5% a year simple, whichever the landlord elects.');
      L.push('At 5% simple: ' + money(dep) + ' x 5% x ' + held + '/365 = ' + money(a9) + '.');
      if (r9 !== null) { var a9b = dep * (r9 * 0.75) / 100 * held / 365; L.push('At 75% of your ' + pct(r9) + ' account rate (' + pct(r9 * 0.75) + '): ' + money(a9b) + '.'); N.push('The landlord chooses which method applies, so the amount owed is whichever one the landlord elected. Ask which was elected.'); return out('amount', a9, 'Estimated interest owed: ' + money(a9b) + ' at 75% of the account rate, or ' + money(a9) + ' at 5% simple (landlord elects)', c9); }
      N.push('To see the 75% method, enter the account\'s annualized average interest rate.');
      return out('amount', a9, 'Estimated interest owed at 5% simple: ' + money(a9) + ' (or 75% of the account\'s rate, if the landlord elected that)', c9);
    }
    return { kind: 'notcovered', headline: st + ' is not covered.', lines: [], notes: [], cites: [] };
  }

  // ---------- UI ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function build(rootEl, opts) {
    opts = opts || {};
    var h = '<form class="sdic" onsubmit="return false" novalidate>' +
      '<label>State<select id="sd-state"><option value="">Choose a state</option><optgroup label="Reviewed against the statute">' + COVERED.map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</optgroup><optgroup label="Not covered by this calculator">' + ALL.filter(function (s) { return COVERED.indexOf(s) < 0; }).map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</optgroup></select></label>' +
      '<label>Security deposit ($)<input id="sd-dep" type="number" inputmode="decimal" min="0" step="0.01" placeholder="e.g. 1500"></label>' +
      '<div class="sd-row"><label>Date the landlord received it<input id="sd-start" type="date"></label>' +
      '<label>Date it is returned or the tenancy ends<input id="sd-end" type="date"></label></div>' +
      '<div id="sd-extra"></div></form><div id="sd-out" class="sd-out" aria-live="polite"></div>';
    rootEl.innerHTML = h;
    var $ = function (i) { return rootEl.querySelector('#' + i); };
    var extra = $('sd-extra');
    function field(id, label, html, hint) { return '<label>' + label + html + (hint ? '<span class="sd-hint">' + hint + '</span>' : '') + '</label>'; }
    function inp(id, ph) { return '<input id="' + id + '" type="number" inputmode="decimal" min="0" step="0.01" placeholder="' + (ph || '') + '">'; }
    function extras(st) {
      var x = '';
      if (st === 'Massachusetts') x = field('x-bank', 'Rate the bank actually paid on the deposit (%), only if under 5%', inp('x-bank', 'optional'));
      if (st === 'Connecticut') x = '<label class="sd-chk"><input id="x-student" type="checkbox"> Housing owned or controlled by an educational institution and used to house its students and families</label>';
      if (st === 'New York') x = field('x-units', 'Units in the building', '<select id="x-units"><option value="six">6 or more</option><option value="fewer">Fewer than 6</option></select>') + '<label class="sd-chk" id="x-ib-wrap"><input id="x-ib" type="checkbox"> The landlord put the deposit in an interest-bearing account</label>' + field('x-bank', 'Annual rate the bank paid on that account (%)', inp('x-bank', 'e.g. 0.5'));
      if (st === 'Maryland') x = field('x-tr', '1-year Treasury yield curve rate on the first business day of the year (%), optional', inp('x-tr', 'optional'), 'Leave blank to use the 1.5% minimum.');
      if (st === 'Illinois') x = field('x-units', 'Units in the building or complex of contiguous parcels', '<select id="x-units"><option value="25plus">25 or more</option><option value="under">Fewer than 25</option></select>') + '<label class="sd-chk"><input id="x-pub" type="checkbox"> Public housing</label>' + field('x-bank', 'Passbook rate of the largest Illinois commercial bank on Dec. 31 before the lease began (%)', inp('x-bank'));
      if (st === 'New Hampshire') x = field('x-lt', 'Landlord type', '<select id="x-lt"><option value="std">Landlord with other rental property</option><option value="single">Owns one single-family home and no other rental property</option><option value="owner5">Rents a unit in an owner-occupied building of 5 units or fewer</option></select>') + '<label class="sd-chk" id="x-60-wrap"><input id="x-60" type="checkbox"> The unit is occupied by someone 60 or older</label>' + field('x-bank', 'Regular savings account rate at the institution holding the deposit (%)', inp('x-bank'));
      if (st === 'Ohio') x = field('x-rent', 'Monthly rent ($)', inp('x-rent', 'e.g. 1200'));
      if (st === 'Florida') x = field('x-hold', 'How is the landlord holding the deposit?', '<select id="x-hold"><option value="ib">In a separate interest-bearing account</option><option value="none">In a separate non-interest-bearing account</option><option value="bond">Under a surety bond</option></select>') + field('x-bank', 'Annualized average interest rate on the account (%), optional', inp('x-bank', 'optional'));
      return x;
    }
    var curState = '';
    function read() {
      var v = function (i) { var e = $(i); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };
      return { state: $('sd-state').value, deposit: $('sd-dep').value, start: $('sd-start').value, end: $('sd-end').value, bankRate: v('x-bank'), student: v('x-student'), units: v('x-units'), interestBearing: v('x-ib'), treasury: v('x-tr'), publicHousing: v('x-pub'), landlordType: v('x-lt'), over60: v('x-60'), rent: v('x-rent'), holding: v('x-hold') };
    }
    function render() {
      var q = read();
      if (q.state !== curState) { curState = q.state; extra.innerHTML = extras(q.state); Array.prototype.forEach.call(extra.querySelectorAll('input,select'), function (e) { e.addEventListener('input', render); e.addEventListener('change', render); }); q = read(); }
      var ib = $('x-ib-wrap'); if (ib) ib.style.display = (q.units === 'fewer') ? '' : 'none';
      var w60 = $('x-60-wrap'); if (w60) w60.style.display = (q.landlordType === 'single' || q.landlordType === 'owner5') ? '' : 'none';
      var r = calc(q), o = $('sd-out'), h = '';
      var cls = r.kind === 'amount' ? 'sd-amount' : (r.kind === 'none' ? 'sd-none' : (r.kind === 'error' ? 'sd-error' : 'sd-info'));
      h += '<div class="' + cls + '"><strong>' + esc(r.headline) + '</strong></div>';
      if (r.lines.length) h += '<ul>' + r.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
      if (r.notes.length) h += '<p class="sd-notes">' + r.notes.map(esc).join('<br>') + '</p>';
      if (r.cites.length) h += '<p class="sd-cites">Statutes: ' + r.cites.map(function (c) { return '<a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.label) + '</a>'; }).join(' · ') + '</p>';
      if (r.kind === 'amount' || r.kind === 'none') h += '<p class="sd-legal"><strong>Not legal advice.</strong> This is a general estimate from published statutes, not a legal opinion. Local ordinances, lease terms and court rulings can change the answer. Check the cited statute or ask an attorney before relying on it.</p>';
      o.innerHTML = h;
    }
    ['sd-state', 'sd-dep', 'sd-start', 'sd-end'].forEach(function (i) { $(i).addEventListener('input', render); $(i).addEventListener('change', render); });
    render();
  }

  var api = { calc: calc, build: build, COVERED: COVERED, CT_INDEX: CT_INDEX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SDIC = api;
  if (typeof document !== 'undefined') { var go = function () { var el = document.getElementById('sdic-root'); if (el) build(el); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); }
})(typeof window !== 'undefined' ? window : this);
