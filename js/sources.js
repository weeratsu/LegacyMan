/* LegacyMan sources.js — Phase 2 (Nov 23 2026): READ-ONLY pull from CashMan / WealthMan / LoanMan Sheets.
 * Never writes to those Sheets. Result cached in localStorage 'lm_src' (so the page works offline).
 * Needs js/config-sources.js (gitignored). Exposes window.LMSRC = { load(force), data, at, err }.
 */
(function () {
  const CK = 'lm_src', cfg = window.LM_SOURCES || {};
  const n = v => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isNaN(x) ? 0 : x; };
  const S = window.LMSRC = { data: null, at: null, err: {} };
  try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (c) { S.data = c.data; S.at = c.at; } } catch (e) {}

  async function getJSON(url, opt) { const r = await fetch(url, opt); const j = await r.json(); if (!j || j.ok === false) throw new Error((j && j.error) || 'API error'); return j; }

  // ---- CashMan: accounts (type 'loan' = debt) + credit cards ----
  async function cashman() {
    const c = cfg.cashman; if (!c || !c.endpoint) throw new Error('ไม่ได้ตั้งค่า');
    const j = await getJSON(c.endpoint + '?token=' + encodeURIComponent(c.token)); const D = j.data || {};
    const fx = {}; (D.fx_log || []).slice().sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1).forEach(r => { fx[r.cur] = n(r.rate); });
    const bk = {}; (D.banks || []).forEach(b => { bk[b.id] = b.name || b.id; }); const bn = id => bk[id] || id || '';
    const acc = (D.accounts || []).filter(a => !a.deleted && !a.closed).map(a => { const cur = a.currency || 'THB', rate = cur === 'THB' ? 1 : (fx[cur] || 0);
      return { name: a.name, inst: bn(a.bank), no: a.acct_no || '', cur, bal: n(a.balance), thb: n(a.balance) * rate, as_of: a.balance_date || '', debt: a.type === 'loan', type: a.type || '' }; });
    // Nov 23 2026: card owed = D.card_due snapshot written by CashMan Card Bills (Effective, 0 when PAID). Fallback = Setup current_balance.
    const cd = (D.card_due && D.card_due.cards) || {}, cdAt = (D.card_due && D.card_due.at) || '';
    const cards = (D.cards || []).filter(x => !x.deleted).map(x => { const s = cd[x.name];
      return { name: x.name, inst: bn(x.bank), bal: s ? n(s.due) + n(s.inst) : n(x.current_balance), stmt: s ? n(s.due) : 0, instLeft: s ? n(s.inst) : 0, limit: n(x.credit_limit), as_of: s ? cdAt : '',
        paid: s ? !!s.paid : null, items: s && Array.isArray(s.items) ? s.items : [], deadline: s ? s.deadline || '' : '', src: s ? 'Card Bills' : 'Setup (อาจไม่อัปเดต)' }; });
    // Dec 3 2026: social security (SSO) figures from CashMan Retirement setup
    const R = D.retirement || {}; const sso = { start: R.sso_start_date || '', months: n(R.sso_contribution_months), acc: n(R.sso_accumulated), avg: n(R.sso_avg_salary), at: R.sso_updated_at || '' };
    // Dec 3 2026: vehicles from CashMan (no market value stored there)
    const DT = { insurance: 'ประกันภัย', prb: 'พ.ร.บ.', tax: 'ภาษีรถ', inspect: 'ตรอ.', book: 'เล่มทะเบียน' };
    const veh = (D.vehicles || []).filter(v => (v.status || 'active') === 'active').map(v => ({ name: v.name || '', plate: v.plate || '', year: v.year || '', owner: v.owner || '', odo: n(v.odo),
      docs: (v.docs || []).map(x => (DT[x.type] || x.type) + (x.expiry ? ' หมด ' + x.expiry : '')).join(' · ') }));
    const pvd = { bal: n(R.epf_balance), at: R.epf_updated_at || '', vest: R.epf_vesting_pct == null || R.epf_vesting_pct === '' ? null : n(R.epf_vesting_pct) };   // Dec 3 2026: PVD from CashMan Retirement
    const cmMod = D.last_modified || '';   // Dec 3 2026: when CashMan data was last saved
    return { acc, cards, sso, veh, pvd, cmMod };
  }
  // ---- WealthMan: holdings from Trades (units) x Securities (price) ----
  async function wealthman() {
    const c = cfg.wealthman; if (!c || !c.endpoint) throw new Error('ไม่ได้ตั้งค่า');
    const j = await getJSON(c.endpoint, { method: 'POST', body: JSON.stringify({ token: c.token, action: 'get' }) }); const D = j.data || {};
    const fxs = (D.FX || []).filter(r => n(r.rate) > 0).sort((a, b) => String(a.date) < String(b.date) ? -1 : 1), usd = fxs.length ? n(fxs[fxs.length - 1].rate) : 0;
    const px = {}; (D.Securities || []).forEach(s => { px[s.security] = s; });
    const OUT = /^(SELL|RED|SWO|SWITCH.?OUT)/i, h = {};
    (D.Trades || []).filter(t => t.deleted !== 'Y' && t.security).forEach(t => {
      const k = t.security, o = h[k] || (h[k] = { name: k, cls: t.asset_class || '', am: t.asset_manager || t.am_id || '', ccy: t.ccy || 'THB', units: 0, cost: 0 });
      const sgn = OUT.test(t.type || '') ? -1 : 1, u = n(t.units); o.units += sgn * u;
      const thb = n(t.total_thb) || (n(t.total_usd) * (n(t.fx_thb_usd) || usd)); o.cost += sgn * thb; });
    const list = Object.values(h).filter(o => o.units > 1e-6).map(o => { const p = px[o.name], price = p ? n(p.price) : 0;
      let val = price ? o.units * price * (o.ccy === 'USD' ? usd : 1) : 0, how = 'ราคาล่าสุด';
      if (!val || /gold/i.test(o.cls)) { val = Math.max(o.cost, 0); how = 'ต้นทุน'; }   // ทอง / ไม่มีราคา = ใช้ต้นทุน
      return Object.assign(o, { price, price_date: p ? p.price_date || '' : '', thb: val, how }); });
    // Dec 3 2026: lots with a sellable date (RMF / SSF / Thai ESG …) for the age timeline
    // Dec 3 2026: lots with a sellable date (RMF / SSF / Thai ESG). Sheet may lack sellable_date -> estimate from fund name:
    //   SSF = buy + 10y · RMF = later of (buy + 5y, age 55) · Thai ESG = buy + 5y   (estimate; WealthMan Settings rules are authoritative)
    const BY = 1981, addY = (iso, y) => (+iso.slice(0, 4) + y) + iso.slice(4, 10);
    const kind = t => { const s = ((t.fund_type || '') + ' ' + t.security).toUpperCase(); return /SSF/.test(s) ? 'SSF' : /RMF/.test(s) ? 'RMF' : /ESG/.test(s) ? 'Thai ESG' : ''; };
    const lots = (D.Trades || []).filter(t => t.deleted !== 'Y' && t.security && !OUT.test(t.type || '') && (t.sellable_date || kind(t)) && t.iso_date).map(t => {
      const k = kind(t), buy = String(t.iso_date).slice(0, 10); let dt = t.sellable_date ? String(t.sellable_date).slice(0, 10) : '', est = !dt;
      if (!dt) dt = k === 'SSF' ? addY(buy, 10) : k === 'RMF' ? [addY(buy, 5), (BY + 55) + buy.slice(4, 10)].sort().pop() : addY(buy, 5);
      const p = px[t.security], pr = p ? n(p.price) : 0, u = n(t.units);
      return { sec: t.security, ft: k || t.fund_type || 'กองทุน', date: dt, est, units: u, v: pr && u ? u * pr : n(t.total_thb) }; });
    // Dec 4 2026: WealthMan Net Worth snapshot (Settings key wm_networth) = single source of truth for totals
    let NW = null; try { const r = (D.Settings || []).find(r => String(r.key) === 'wm_networth'); if (r) NW = JSON.parse(String(r.json)); } catch (e) {}
    // Dec 4 2026: prefer WealthMan's own holdings snapshot (Settings key wm_holdings) so numbers match WealthMan exactly
    try { const parts = (D.Settings || []).filter(r => /^wm_holdings(#\d+)?$/.test(String(r.key))).sort((a, b) => (+String(a.key).split('#')[1] || 0) - (+String(b.key).split('#')[1] || 0));
      const H = parts.length ? JSON.parse(parts.map(r => String(r.json)).join('')) : null;
      if (Array.isArray(H) && H.length) { const f = nm => list.find(x => x.name === nm) || {};
        const L2 = H.map(h => ({ name: h.s, cls: h.cls || 'Other', am: f(h.s).am || '', ccy: h.ccy, units: n(h.units), price: f(h.s).price || 0, price_date: f(h.s).price_date || '',
          thb: h.mv != null ? n(h.mv) : n(h.inv), cost: n(h.inv), how: h.mv != null ? 'ราคาตลาด (WealthMan)' : 'ต้นทุน (WealthMan)' }));
        return { list: L2, usd, lots, src: 'wealthman', nw: NW }; } } catch (e) {}
    return { list, usd, lots, nw: NW };
  }
  // ---- LoanMan: money lent out (principal only, no interest) ----
  async function loanman() {
    const c = cfg.loanman; if (!c || !c.endpoint) throw new Error('ไม่ได้ตั้งค่า');
    const j = await getJSON(c.endpoint + '?token=' + encodeURIComponent(c.token)); const D = j.data || {};
    const ppl = {}; (D.people || []).forEach(p => { ppl[p.id] = p.name; });
    const list = (D.debtors || []).filter(d => d.status !== 'closed').map(d => { let bal = n(d.openP), last = d.start || '';
      (D.txns || []).filter(t => t.did === d.id).forEach(t => { bal += t.type === 'borrow' ? n(t.amt) : -n(t.amt); if ((t.date || '') > last) last = t.date; });
      // Dec 3 2026: use LoanMan's own balance-as-of-today (principal + interest accrued to date, no future interest) when stamped; else principal only
      const has = d.bal_now != null && d.bal_now !== '';
      return { name: ppl[d.pid] || d.name || '-', label: d.name || '', bal: has ? n(d.bal_now) : Math.max(bal, 0), P: has ? n(d.bal_P) : Math.max(bal, 0), I: has ? n(d.bal_I) : 0,
        bal_at: has ? d.bal_at || '' : '', how: has ? 'LoanMan (รวมดอกถึงวันนี้)' : 'ต้นอย่างเดียว (LoanMan ยังไม่ sync)', as_of: last, start: d.start || '' }; });
    // Dec 3 2026: one row per debtor = sum of ALL open contracts (incl. 0 / negative); latest movement = newest txn across them
    const per = {}; list.forEach(x => { const o = per[x.name] || (per[x.name] = { name: x.name, labels: [], bal: 0, P: 0, I: 0, as_of: '', start: '', bal_at: '', how: x.how, n: 0 });
      o.labels.push(x.label); o.bal += x.bal; o.P += x.P; o.I += x.I; o.n++; if (x.as_of > o.as_of) o.as_of = x.as_of; if (!o.start || (x.start && x.start < o.start)) o.start = x.start;
      if (x.bal_at > o.bal_at) o.bal_at = x.bal_at; if (/ต้น/.test(x.how)) o.how = x.how; });
    const grouped = Object.values(per).map(o => Object.assign(o, { label: o.n + ' สัญญา: ' + o.labels.join(', ') })).filter(o => Math.abs(o.bal) > 0.005);
    return { list: grouped };
    return { list };
  }

  // ---- Dec 3 2026: Insurance Plan Finder — policies of customers flagged legacy='Y' in IPF ----
  async function ipf() {
    const c = cfg.ipf; if (!c || !c.endpoint) throw new Error('ไม่ได้ตั้งค่า');
    const j = await getJSON(c.endpoint, { method: 'POST', body: JSON.stringify({ token: c.token, action: 'get' }) });
    const ST = { offer: 'เสนอ', bought: 'ซื้อแล้ว', active: 'มีผลบังคับ', lapsed: 'ขาดอายุ', surr: 'เวนคืน' };
    const list = [];
    (j.rows || []).filter(r => r.legacy === 'Y' || r.legacy === true).forEach(r => {
      let P = r.bought; if (typeof P === 'string') try { P = JSON.parse(P); } catch (e) { P = []; } P = !P ? [] : Array.isArray(P) ? P : [P];
      P.filter(x => ['bought', 'active', undefined, ''].includes(x.status)).forEach(x => list.push({
        who: r.name || '-', kind: (x.kind || (x.rider ? 'rider' : 'main')) === 'rider' ? 'เพิ่มเติม' : 'หลัก',
        name: x.name || x.rider || x.plan_name || '-', no: x.no || '', sa: n(x.sa), prem: n(x.prem), date: x.date || x.pd || '',
        status: ST[x.status] || 'ซื้อแล้ว', note: x.note || '', main: (x.kind || (x.rider ? 'rider' : 'main')) === 'main', payouts: x.payouts || [], pay: x.pay || [], py: +x.py || 0, end: x.end || '', sv: x.sv || null, div: x.div || null, div_acc: +x.div_acc || 0 }));
    });
    return { list };
  }
  S.load = async function (force) {
    if (!force && S.data && S.at && (Date.now() - new Date(S.at)) < 10 * 60 * 1000) return S;
    const d = Object.assign({}, S.data || {}); S.err = {};
    await Promise.all([['cashman', cashman], ['wealthman', wealthman], ['loanman', loanman], ['ipf', ipf]].map(async ([k, fn]) => {
      try { d[k] = await fn(); d[k].at = new Date().toISOString(); } catch (e) { S.err[k] = String(e.message || e); } }));
    S.data = d; S.at = new Date().toISOString();
    try { localStorage.setItem(CK, JSON.stringify({ data: d, at: S.at })); } catch (e) {}
    return S;
  };
  S.totals = function () { const d = S.data || {}; let a = 0, b = 0;
    ((d.cashman || {}).acc || []).forEach(x => { if (x.debt) b += Math.abs(x.thb); else a += x.thb; });
    ((d.cashman || {}).cards || []).forEach(x => { b += Math.abs(x.bal); });
    ((d.wealthman || {}).list || []).forEach(x => { a += x.thb; });
    ((d.loanman || {}).list || []).forEach(x => { a += x.bal; });
    return { a, b }; };
})();
