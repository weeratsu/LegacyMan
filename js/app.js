/* LegacyMan app.js — Phase 1 (Nov 23 2026): menu, home, manual categories + checklist, localStorage.
 * Data: localStorage 'lm_data' = { items:{cat:[...]}, steps:[...], updated_at }.
 * Phase 2 will add read-only data from CashMan / WealthMan / LoanMan Sheets. Phase 3 = encryption + public page.
 * Passwords are NEVER stored here (REQUIREMENTS §12: separate encrypted PDF).
 */
(function () {
  const KEY = 'lm_data';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
  const fmt = n => num(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  const today = () => new Date().toISOString().slice(0, 10);
  const dmy = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1800); }

  // ---------- field sets ----------
  const F = {
    name: { l: 'ชื่อรายการ', full: 1 }, inst: { l: 'สถาบัน / บริษัท' }, no: { l: 'เลขบัญชี / กรมธรรม์ / เลขที่' },
    amount: { l: 'ยอดล่าสุด (บาท)', t: 'number' }, as_of: { l: 'ยอด ณ วันที่', t: 'date' },
    benef: { l: 'ผู้รับผลประโยชน์' }, contact: { l: 'ติดต่อ / เบอร์โทร' }, doc: { l: 'ลิงก์เอกสารใน Drive', t: 'url', full: 1 },
    where: { l: 'ที่เก็บเอกสารตัวจริง', full: 1 }, note: { l: 'หมายเหตุ', t: 'area', full: 1 },
    sum: { l: 'ทุนประกัน (บาท)', t: 'number' }, claim: { l: 'เบอร์เคลม' }, expire: { l: 'วันหมดอายุ', t: 'date' },
    deed: { l: 'เลขโฉนด / ทะเบียน' }, value: { l: 'มูลค่าประเมิน (บาท)', t: 'number' }, loan: { l: 'ยอดผ่อนคงเหลือ (บาท)', t: 'number' },
    role: { l: 'บทบาท / เกี่ยวข้องเรื่อง' }, phone: { l: 'เบอร์โทร' }, email: { l: 'อีเมล' },
    order: { l: 'ลำดับทายาท', t: 'number' }, docs: { l: 'เอกสารที่ต้องใช้', t: 'area', full: 1 },
    otp: { l: 'เบอร์ / อีเมลรับ OTP' }, cancel: { l: 'ต้องยกเลิก?', t: 'yn' }, text: { l: 'ข้อความ', t: 'area', full: 1 },
  };
  // kind: asset = นับเป็นทรัพย์สิน, debt = นับเป็นหนี้, '' = ไม่นับยอด
  const CATS = [
    { id: 'insurance', g: 'ทรัพย์สิน', ic: '🛡️', n: 'ประกันชีวิต', kind: 'asset', amt: 'sum', f: ['name', 'inst', 'no', 'sum', 'benef', 'claim', 'expire', 'contact', 'doc', 'where', 'note'] },
    { id: 'sso', g: 'ทรัพย์สิน', ic: '🏥', n: 'ประกันสังคม', kind: '', f: ['name', 'no', 'amount', 'as_of', 'benef', 'contact', 'doc', 'note'] },
    { id: 'pvd', g: 'ทรัพย์สิน', ic: '💼', n: 'กองทุนสำรองเลี้ยงชีพ / นายจ้าง', kind: 'asset', f: ['name', 'inst', 'no', 'amount', 'as_of', 'benef', 'contact', 'doc', 'note'] },
    { id: 'property', g: 'ทรัพย์สิน', ic: '🏠', n: 'บ้าน / ที่ดิน / คอนโด / รถ', kind: 'asset', amt: 'value', f: ['name', 'deed', 'value', 'loan', 'as_of', 'where', 'inst', 'doc', 'note'] },
    { id: 'debt', g: 'หนี้', ic: '💳', n: 'หนี้ (บัตร / สินเชื่อ / ผ่อน)', kind: 'debt', f: ['name', 'inst', 'no', 'amount', 'as_of', 'contact', 'doc', 'note'] },
    { id: 'heirs', g: 'ครอบครัว', ic: '👪', n: 'ทายาทตามกฎหมาย', kind: '', f: ['name', 'order', 'docs', 'note'] },
    { id: 'executor', g: 'ครอบครัว', ic: '⚖️', n: 'ผู้จัดการมรดก', kind: '', f: ['name', 'docs', 'contact', 'note'] },
    { id: 'contacts', g: 'ครอบครัว', ic: '📇', n: 'ผู้ติดต่อสำคัญ', kind: '', f: ['name', 'role', 'phone', 'email', 'note'] },
    { id: 'wishes', g: 'ครอบครัว', ic: '💌', n: 'ความประสงค์', kind: '', f: ['name', 'text'] },
    { id: 'docs', g: 'เอกสาร', ic: '📁', n: 'เอกสารส่วนตัว', kind: '', f: ['name', 'where', 'doc', 'note'] },
    { id: 'digital', g: 'เอกสาร', ic: '🌐', n: 'บัญชีดิจิทัล / ตัดอัตโนมัติ', kind: '', f: ['name', 'inst', 'otp', 'amount', 'cancel', 'note'] },
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
  const DEFAULT_STEPS = [
    'ขอใบมรณบัตร (สำนักงานเขต / อำเภอ ภายใน 24 ชม.)',
    'แจ้งบริษัทประกันชีวิตทุกฉบับ เพื่อเคลมสินไหม (ดูหมวด ประกันชีวิต)',
    'แจ้งประกันสังคม ขอเงินค่าทำศพ / เงินสงเคราะห์กรณีตาย',
    'แจ้ง HR บริษัท เรื่องเงินเดือนค้าง / กองทุนสำรองเลี้ยงชีพ',
    'ยื่นคำร้องตั้งผู้จัดการมรดกที่ศาล (ถ้าไม่มีพินัยกรรม)',
    'แจ้งธนาคารทุกแห่ง อายัด / ปิดบัญชี (ดูข้อมูลเงินฝาก)',
    'ชำระ / แจ้งเจ้าหนี้ บัตรเครดิต สินเชื่อ (ดูหมวด หนี้)',
    'ยกเลิก subscription / รายการตัดอัตโนมัติ (ดูหมวด บัญชีดิจิทัล)',
    'ยื่นภาษีเงินได้ของปีที่เสียชีวิต (ใช้ 50 ทวิ)',
  ];

  // ---------- storage ----------
  function load() {
    let d; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    d = d || {}; d.items = d.items || {}; CATS.forEach(c => { d.items[c.id] = d.items[c.id] || []; });
    if (!d.steps) d.steps = DEFAULT_STEPS.map(t => ({ id: uid(), text: t, done: '' }));
    return d;
  }
  let D = load();
  // Dec 3 2026: these 2 policies now come from IPF — remove the manually pasted copies once
  if (!D._ipf_dedup) { D.items.insurance = D.items.insurance.filter(x => !['3088463667', 'T242653943'].includes(String(x.no || ''))); D._ipf_dedup = 1; localStorage.setItem(KEY, JSON.stringify(D)); }
  function save() { D.updated_at = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(D)); }

  // ---------- totals ----------
  function catTotal(c) { return D.items[c.id].reduce((s, x) => s + num(x[c.amt || 'amount']), 0); }
  function totals() {
    let a = 0, b = 0;
    CATS.forEach(c => { if (c.kind === 'asset') a += catTotal(c); if (c.kind === 'debt') b += catTotal(c); });
    D.items.property.forEach(x => { b += num(x.loan); });   // ยอดผ่อนบ้าน/รถ = หนี้
    const s = window.LMSRC ? LMSRC.totals() : { a: 0, b: 0 }; s.a += (cmPvd().bal || 0); s.a += ipfList().filter(x => x.kind === 'หลัก').reduce((t, x) => t + x.sa, 0);
    return { a: a + s.a, b: b + s.b, ma: a, mb: b, sa: s.a, sb: s.b };
  }
  const SRC = { cash: { ic: '🏦', n: 'เงินฝาก / กระเป๋าเงิน', from: 'CashMan' }, invest: { ic: '📈', n: 'การลงทุน', from: 'WealthMan' },
    lent: { ic: '🤝', n: 'เงินให้คนอื่นยืม', from: 'LoanMan' } };

  // ---------- nav ----------
  let cur = (location.hash || '#home').slice(1);
  function renderNav() {
    let h = '<div class="dl-sb-brand"><img src="assets/favicon-32.png" alt="" style="width:26px;height:26px;border-radius:6px;vertical-align:middle;margin-right:8px">LegacyMan</div><div class="sb-grp">ภาพรวม</div>' +
      `<a data-nav="home"><span class="ic">🏠</span><span>หน้าแรก</span></a>` +
      `<a data-nav="mine"><span class="ic">🙋</span><span>ของผมเอง</span></a><a data-nav="payout"><span class="ic">💐</span><span>ถ้าเสียชีวิตวันนี้</span></a><a data-nav="steps"><span class="ic">✅</span><span>ขั้นตอนที่ต้องทำ</span><span class="n">${D.steps.filter(s => s.done).length}/${D.steps.length}</span></a>` +
      '<div class="sb-grp">จากแอปอื่น (อ่านอย่างเดียว)</div>' +
      Object.keys(SRC).map(k => `<a data-nav="${k}"><span class="ic">${SRC[k].ic}</span><span>${SRC[k].n}</span><span class="n">${srcCount(k) || '⚪'}</span></a>`).join('');
    let g = '';
    CATS.forEach(c => { if (c.g !== g) { g = c.g; h += `<div class="sb-grp">${g}</div>`; }
      h += `<a data-nav="${c.id}"><span class="ic">${c.ic}</span><span>${c.n}</span><span class="n">${(D.items[c.id].length + (c.id === 'insurance' ? ipfList().length : 0) + (c.id === 'pvd' && cmPvd().bal ? 1 : 0) + cmExtra(c.id)) || '⚪'}</span></a>`; });
    h += '<div class="sb-grp">ตั้งค่า</div><a data-nav="backup"><span class="ic">💾</span><span>สำรอง / นำเข้า</span></a>';
    $('nav').innerHTML = h;
    $('nav').querySelectorAll('a').forEach(a => { a.classList.toggle('active', a.dataset.nav === cur); a.onclick = () => go(a.dataset.nav); });
  }
  function go(v) { cur = v; location.hash = v; render(); window.scrollTo(0, 0); }
  window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v !== cur) { cur = v; render(); } });

  // ---------- views ----------
  function render() { renderNav(); const v = $('view');
    if (cur === 'home') v.innerHTML = vHome(); else if (cur === 'steps') v.innerHTML = vSteps();
    else if (SRC[cur]) v.innerHTML = vSrc(cur);
    else if (cur === 'payout') v.innerHTML = vPayout();
    else if (cur === 'mine') v.innerHTML = vMine();
    else if (cur === 'minetl') v.innerHTML = vMineTL();
    else if (cur === 'backup') v.innerHTML = vBackup(); else if (CAT[cur]) v.innerHTML = vCat(CAT[cur]); else { cur = 'home'; v.innerHTML = vHome(); }
    bind(); }

  function vHome() {
    const t = totals(), done = D.steps.filter(s => s.done).length, next = D.steps.filter(s => !s.done).slice(0, 5);
    const sd = (window.LMSRC && LMSRC.data) || {}, sum = (l, f) => (l || []).reduce((s, x) => s + f(x), 0);
    const srcRows = [['cash', sum((sd.cashman || {}).acc, x => x.debt ? 0 : x.thb), 0], ['invest', sum((sd.wealthman || {}).list, x => x.thb), 0], ['lent', sum((sd.loanman || {}).list, x => x.bal), 0]]
      .map(([k, v]) => `<tr data-go="${k}" style="cursor:pointer"><td>${SRC[k].ic} ${SRC[k].n} <span class="tag">${SRC[k].from}</span></td><td></td><td class="r">${fmt(v)}</td></tr>`).join('');
    const srcDebt = sum((sd.cashman || {}).acc, x => x.debt ? Math.abs(x.thb) : 0) + sum((sd.cashman || {}).cards, x => Math.abs(x.bal));
    const rows = CATS.filter(c => c.kind).map(c => { const v = catTotal(c);
      return `<tr data-go="${c.id}" style="cursor:pointer"><td>${c.ic} ${c.n}</td><td class="r">${D.items[c.id].length}</td><td class="r" style="color:${c.kind === 'debt' ? 'var(--error)' : 'inherit'}">${fmt(v)}</td></tr>`; }).join('');
    const loan = D.items.property.reduce((s, x) => s + num(x.loan), 0);
    return `<div class="hd"><div><h1>ข้อมูลสำหรับครอบครัว</h1><p class="sub">กรอกเองล่าสุด ${D.updated_at ? dmy(D.updated_at.slice(0, 10)) : '-'} · ดึงจากแอปอื่นล่าสุด ${srcAt()}</p></div>
      <button class="btn secondary" id="srcReload">🔄 ดึงข้อมูลใหม่</button></div>${srcErr()}
    <div class="kpis"><div class="kpi pos" data-kpi="a" style="cursor:pointer" title="คลิกดูรายการ"><div class="l">ทรัพย์สินรวม ›</div><div class="v">฿${fmt(t.a)}</div></div>
      <div class="kpi neg" data-kpi="b" style="cursor:pointer" title="คลิกดูรายการ"><div class="l">หนี้รวม ›</div><div class="v">฿${fmt(t.b)}</div></div>
      <div class="kpi" data-kpi="n" style="cursor:pointer" title="คลิกดูรายการ"><div class="l">สุทธิ ›</div><div class="v">฿${fmt(t.a - t.b)}</div></div>
      <div class="kpi" data-go="steps" style="cursor:pointer"><div class="l">ขั้นตอนที่ทำแล้ว ›</div><div class="v">${done}/${D.steps.length}</div><div class="bar"><i style="width:${D.steps.length ? done / D.steps.length * 100 : 0}%"></i></div></div></div>
    ${(() => { const { IN, OUT } = payout(), s = l => l.reduce((t, x) => t + x.v, 0); return `<div class="card" data-go="payout" style="cursor:pointer;border-color:var(--primary)"><div class="hd"><h3 style="margin:0">💐 ถ้าเสียชีวิตวันนี้ ›</h3><span>ได้รับ <b style="color:var(--success)">฿${fmt(s(IN))}</b> · หนี้ <b style="color:var(--error)">฿${fmt(s(OUT))}</b> · สุทธิ <b>฿${fmt(s(IN) - s(OUT))}</b></span></div></div>`; })()}${vCover()}<div class="card"><div class="hd"><h3>✅ สิ่งที่ต้องทำก่อน</h3>
      <div class="steps">${next.map((s, i) => `<label><b>${i + 1}.</b> ${esc(s.text)}</label>`).join('') || '<div class="empty">ทำครบทุกขั้นตอนแล้ว</div>'}</div></div>
    <div class="card"><h3>💰 ยอดรวมแยกตามหมวด</h3><table><thead><tr><th>หมวด</th><th class="r">รายการ</th><th class="r">ยอด (บาท)</th></tr></thead>
      <tbody>${srcRows}${rows}${srcDebt ? `<tr data-go="cash" style="cursor:pointer"><td>💳 หนี้จาก CashMan (บัตร / สินเชื่อ) <span class="tag">CashMan</span></td><td></td><td class="r" style="color:var(--error)">${fmt(srcDebt)}</td></tr>` : ''}${loan ? `<tr data-go="property" style="cursor:pointer"><td>🏠 ยอดผ่อนบ้าน/รถคงเหลือ</td><td></td><td class="r" style="color:var(--error)">${fmt(loan)}</td></tr>` : ''}</tbody></table></div>`;
  }

  // ---------- read-only source views (Phase 2) ----------
  // Dec 3 2026: KPI breakdown popup — every line that makes up ทรัพย์สินรวม / หนี้รวม, grouped by source
  function kpiLines() { const d = (window.LMSRC && LMSRC.data) || {}, A = [], B = [], add = (arr, g, go, n, v) => { if (Math.abs(v) > 0.005) arr.push({ g, go, n, v }); };
    ((d.cashman || {}).acc || []).forEach(x => x.debt ? add(B, 'CashMan · สินเชื่อ', 'cash', x.name + ' (' + x.inst + ')', Math.abs(x.thb)) : add(A, 'CashMan · เงินฝาก', 'cash', x.name + ' (' + x.inst + ')', x.thb));
    ((d.cashman || {}).cards || []).forEach(x => add(B, 'CashMan · บัตรเครดิต (บิลค้าง + ผ่อนคงเหลือ)', 'cash', x.name, Math.abs(x.bal)));
    ((d.wealthman || {}).list || []).forEach(x => add(A, 'WealthMan · การลงทุน', 'invest', x.name, x.thb));
    ((d.loanman || {}).list || []).forEach(x => add(A, 'LoanMan · เงินให้ยืม', 'lent', x.name, x.bal));
    if (cmPvd().bal) add(A, 'CashMan · กองทุนสำรองเลี้ยงชีพ', 'pvd', 'ยอดกองทุน', cmPvd().bal);
    ipfList().filter(x => x.kind === 'หลัก').forEach(x => add(A, 'IPF · ประกันชีวิต (ทุนประกัน)', 'insurance', x.who + ' · ' + x.name, x.sa));
    CATS.forEach(c => { if (!c.kind) return; D.items[c.id].forEach(x => add(c.kind === 'debt' ? B : A, 'กรอกเอง · ' + c.n, c.id, x.name, num(x[c.amt || 'amount']))); });
    D.items.property.forEach(x => add(B, 'กรอกเอง · ยอดผ่อนบ้าน/รถ', 'property', x.name, num(x.loan)));
    return { A, B }; }
  function kpiPop(which) { const { A, B } = kpiLines(), sum = l => l.reduce((s, x) => s + x.v, 0);
    const sec = (title, l, col) => { const g = {}; l.forEach(x => (g[x.g] = g[x.g] || []).push(x));
      return `<h3 style="margin:10px 0 6px;color:${col}">${title} ฿${fmt(sum(l))}</h3>` + Object.keys(g).map(k => `<details ${Object.keys(g).length < 4 ? 'open' : ''} style="margin-bottom:6px">
        <summary style="cursor:pointer;display:flex;justify-content:space-between;font-weight:600"><span>${esc(k)} (${g[k].length})</span><span>฿${fmt(sum(g[k]))}</span></summary>
        <table style="margin-top:4px">${g[k].sort((a, b) => b.v - a.v).map(x => `<tr data-popgo="${x.go}" style="cursor:pointer"><td>${esc(x.n)}</td><td class="r">${fmt(x.v)}</td></tr>`).join('')}</table></details>`).join(''); };
    const body = which === 'a' ? sec('ทรัพย์สินรวม', A, 'var(--success)') : which === 'b' ? sec('หนี้รวม', B, 'var(--error)')
      : sec('ทรัพย์สินรวม', A, 'var(--success)') + sec('หนี้รวม', B, 'var(--error)') + `<h3 style="margin-top:12px">สุทธิ = ฿${fmt(sum(A))} − ฿${fmt(sum(B))} = ฿${fmt(sum(A) - sum(B))}</h3>`;
    const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = `<div class="box" style="width:min(640px,96vw)">${body}<p class="sub" style="margin:8px 0 0">คลิกรายการเพื่อไปหน้านั้น</p><div class="foot"><span></span><button class="btn" data-x="ok">ปิด</button></div></div>`;
    document.body.appendChild(ov); const close = () => { ov.remove(); document.removeEventListener('keydown', key, true); };
    const key = e => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } }; document.addEventListener('keydown', key, true);
    ov.onclick = e => { if (e.target === ov || e.target.dataset.x) return close(); const r = e.target.closest('[data-popgo]'); if (r) { close(); go(r.dataset.popgo); } }; }
  document.addEventListener('click', e => { const k = e.target.closest('[data-kpi]'); if (k) kpiPop(k.dataset.kpi); });

  // Dec 3 2026: investment summary by asset class (value + % of total), click a row = filter the table below
  const CLS_TH = { offshore: 'หุ้น / ETF ต่างประเทศ', mutual_fund: 'กองทุนรวม', gold: 'ทองคำ', thai_stock: 'หุ้นไทย', crypto: 'คริปโต', bond: 'ตราสารหนี้', other: 'อื่น ๆ' };
  const CLS_C = ['#9333ea', '#3b82f6', '#f59e0b', '#22c55e', '#ef4444', '#14b8a6', '#9ca3af'];
  function invSummary(list) {
    const g = {}; (list || []).forEach(x => { const k = String(x.cls || 'other').toLowerCase().replace(/\s+/g, '_'); const o = g[k] || (g[k] = { k, raw: x.cls || '', v: 0, n: 0 }); o.v += x.thb; o.n++; });
    const rows = Object.values(g).sort((a, b) => b.v - a.v), tot = rows.reduce((s, r) => s + r.v, 0) || 1;
    const bar = rows.map((r, i) => `<i title="${esc(CLS_TH[r.k] || r.k)} ${(r.v / tot * 100).toFixed(1)}%" style="display:inline-block;height:100%;width:${r.v / tot * 100}%;background:${CLS_C[i % CLS_C.length]}"></i>`).join('');
    return `<div class="card"><div class="hd"><h3>📊 สรุปตามประเภทสินทรัพย์</h3><span class="sub" style="margin:0">รวม ฿${fmt(tot)}</span></div>
      <div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin-bottom:12px;background:var(--surface-hover)">${bar}</div>
      <table><thead><tr><th>ประเภท</th><th class="r">จำนวนหลักทรัพย์</th><th class="r">มูลค่า (บาท)</th><th class="r">สัดส่วน</th></tr></thead><tbody>${rows.map((r, i) =>
        `<tr data-cls="${esc(r.raw)}" style="cursor:pointer">
<td><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${CLS_C[i % CLS_C.length]};margin-right:6px"></span>${esc(CLS_TH[r.k] || r.k)}</td><td class="r">${r.n}</td><td class="r">${fmt(r.v)}</td><td class="r">${(r.v / tot * 100).toFixed(1)}%</td></tr>`).join('')}</tbody></table>
      <p class="sub" style="margin:8px 0 0">คลิกประเภทเพื่อกรองตารางด้านล่าง</p></div>`;
  }
  document.addEventListener('click', e => { const tr = e.target.closest('tr[data-cls]'); if (!tr) return;
    const boxes = document.querySelectorAll('#view input[type=search]'), box = boxes[boxes.length - 1]; if (!box) return;
    box.value = box.value === tr.dataset.cls ? '' : tr.dataset.cls; box.dispatchEvent(new Event('input')); box.scrollIntoView({ block: 'center', behavior: 'smooth' }); });

  // Nov 23 2026: coverage overview — which sections have data (✅) and which are still empty (⚪)
  function srcCount(k) { const d = (window.LMSRC && LMSRC.data) || {};
    if (k === 'cash') { const c = d.cashman || {}; return (c.acc || []).length + (c.cards || []).length; }
    if (k === 'invest') return ((d.wealthman || {}).list || []).length; return ((d.loanman || {}).list || []).length; }
  function coverage() {
    const out = [{ id: 'steps', ic: '✅', n: 'ขั้นตอนที่ต้องทำ', g: 'ภาพรวม', cnt: D.steps.filter(s => s.done).length, txt: D.steps.filter(s => s.done).length + '/' + D.steps.length + ' ทำแล้ว' }];
    Object.keys(SRC).forEach(k => { const n = srcCount(k); out.push({ id: k, ic: SRC[k].ic, n: SRC[k].n, g: 'จากแอปอื่น', cnt: n, txt: n ? n + ' รายการ · ' + SRC[k].from : 'ยังไม่มีข้อมูล' }); });
    CATS.forEach(c => { const n = D.items[c.id].length + (c.id === 'insurance' ? ipfList().length : 0) + (c.id === 'pvd' && cmPvd().bal ? 1 : 0) + cmExtra(c.id) + (c.id === 'sso' && (((((window.LMSRC && LMSRC.data) || {}).cashman) || {}).sso || {}).months ? 1 : 0); out.push({ id: c.id, ic: c.ic, n: c.n, g: c.g, cnt: n, txt: n ? n + ' รายการ' : 'ยังไม่ได้ใส่' }); });
    return out; }
  function vCover() { const L = coverage(), ok = L.filter(x => x.cnt > 0).length;
    return `<div class="card"><div class="hd"><h3>📋 ความครบถ้วนของข้อมูล</h3><span class="sub" style="margin:0">${ok}/${L.length} หมวดมีข้อมูลแล้ว</span></div>
      <div class="bar" style="margin-bottom:12px"><i style="width:${ok / L.length * 100}%"></i></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">${L.map(x => `<div data-go="${x.id}" style="cursor:pointer;display:flex;gap:8px;align-items:center;padding:8px 10px;border:1px solid var(--border-light);border-radius:8px;background:${x.cnt ? 'var(--surface)' : 'var(--surface2)'}">
        <span style="font-size:15px">${x.cnt ? '✅' : '⚪'}</span><span>${x.ic}</span><div style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x.n}</div>
        <div style="font-size:11px;color:${x.cnt ? 'var(--success)' : 'var(--muted)'}">${x.txt}</div></div></div>`).join('')}</div></div>`; }

  function srcAt() { if (!window.LMSRC || !LMSRC.at) return 'ยังไม่เคยดึง'; const d = new Date(LMSRC.at); return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); }
  function srcErr(k) { const e = (window.LMSRC && LMSRC.err) || {}, ks = k ? [k] : Object.keys(e);
    const m = ks.filter(x => e[x]).map(x => `${x}: ${esc(e[x])}`); return m.length ? `<div class="card" style="border-color:var(--warning)">⚠️ ดึงข้อมูลไม่สำเร็จ — ${m.join(' · ')} (แสดงข้อมูลที่ดึงไว้ครั้งก่อน)</div>` : ''; }
  function vSrc(k) {
    const d = ((window.LMSRC && LMSRC.data) || {}), s = SRC[k], key = { cash: 'cashman', invest: 'wealthman', lent: 'loanman' }[k], src = d[key];
    const head = `<div class="hd"><div><h1>${s.ic} ${s.n}</h1><p class="sub">จาก ${s.from} · อ่านอย่างเดียว (แก้ในแอป ${s.from}) · ดึงล่าสุด ${src && src.at ? dmy(src.at.slice(0, 10)) : '-'}</p></div>
      <button class="btn secondary" id="srcReload">🔄 ดึงข้อมูลใหม่</button></div>${srcErr(key)}`;
    if (!src) return head + '<div class="card empty">ยังไม่มีข้อมูล — กด 🔄 ดึงข้อมูลใหม่</div>';
    const tbl = (cols, rows) => `<div class="card" style="padding:0;overflow-x:auto"><table><thead><tr>${cols.map(c => `<th${c[1] ? ' class="r"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${cols.length}" class="empty">ไม่มีรายการ</td></tr>`}</tbody></table></div>`;
    if (k === 'cash') {
      const a = src.acc.filter(x => !x.debt), dbt = src.acc.filter(x => x.debt);
      return head + '<h3>บัญชีเงินฝาก / e-Wallet</h3>' + tbl([['ชื่อบัญชี'], ['ธนาคาร'], ['เลขบัญชี'], ['ยอด', 1], ['สกุล'], ['ยอด (บาท)', 1], ['ณ วันที่']],
        a.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.inst)}</td><td>${esc(x.no)}</td><td class="r">${fmt(x.bal)}</td><td>${esc(x.cur)}</td><td class="r">${fmt(x.thb)}</td><td>${dmy(x.as_of)}</td></tr>`)) +
        '<h3>หนี้ (บัตรเครดิต / สินเชื่อ)</h3>' + tbl([['ชื่อ'], ['สถาบัน'], ['บิลค้าง', 1], ['ผ่อนคงเหลือ', 1], ['รวม (บาท)', 1], ['สถานะบิล'], ['ครบกำหนด'], ['ยอดจาก']],
        dbt.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.inst)}</td><td></td><td></td><td class="r">${fmt(Math.abs(x.thb))}</td><td></td><td></td><td>บัญชี loan</td></tr>`)
          .concat(src.cards.map(x => `<tr><td>💳 ${esc(x.name)}</td><td>${esc(x.inst)}</td><td class="r">${x.paid == null ? '' : fmt(x.stmt)}</td><td class="r">${x.instLeft ? fmt(x.instLeft) : ''}</td><td class="r"><b>${fmt(Math.abs(x.bal))}</b></td><td>${x.paid == null ? '' : x.paid ? '✅ จ่ายแล้ว' : (x.stmt > 0 ? '⏳ ยังไม่จ่าย' : '—')}</td><td>${dmy(x.deadline)}</td><td>${esc(x.src || '')}</td></tr>`)));
    }
    if (k === 'invest') return head + invSummary(src.list) + `<p class="sub">USD = ${fmt(src.usd)} บาท · ${src.src === 'wealthman' ? 'ตัวเลขตรงกับ WealthMan Dashboard' : 'ทองคำ / รายการที่ไม่มีราคาล่าสุด ใช้ต้นทุนแทน'}</p>` +
      tbl([['หลักทรัพย์'], ['ชนิด'], ['Asset Manager'], ['จำนวน', 1], ['ราคา', 1], ['ราคา ณ'], ['มูลค่า (บาท)', 1], ['คิดจาก']],
        src.list.slice().sort((a, b) => b.thb - a.thb).map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.cls)}</td><td>${esc(x.am)}</td><td class="r">${fmt(x.units)}</td><td class="r">${x.price ? fmt(x.price) + ' ' + esc(x.ccy) : ''}</td><td>${esc(x.price_date)}</td><td class="r">${fmt(x.thb)}</td><td>${x.how}</td></tr>`));
    return head + '<div class="card" style="border-color:var(--info,#3b82f6)">ℹ️ <b>ยอดคงค้าง ณ วันนี้</b> = เงินต้นคงเหลือ + ดอกเบี้ยที่เกิดขึ้นแล้วจนถึงวันนี้ · <b>ไม่รวม</b>ดอกเบี้ยที่จะเกิดในอนาคต · คำนวณโดย LoanMan ตอน sync ล่าสุด</div>' +
      tbl([['ผู้ยืม'], ['สัญญา'], ['เริ่ม'], ['เคลื่อนไหวล่าสุด'], ['เงินต้น', 1], ['ดอกถึงวันนี้', 1], ['คงค้าง ณ วันนี้ (บาท)', 1], ['คำนวณ ณ'], ['ที่มา']],
        src.list.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.label)}</td><td>${dmy(x.start)}</td><td>${dmy(x.as_of)}</td><td class="r">${fmt(x.P)}</td><td class="r">${x.I ? fmt(x.I) : ''}</td><td class="r"><b>${fmt(x.bal)}</b></td><td>${dmy(x.bal_at)}</td><td>${esc(x.how)}</td></tr>`));
  }

  function vSteps() {
    return `<div class="hd"><div><h1>ขั้นตอนที่ต้องทำ</h1><p class="sub">ติ๊กเมื่อทำเสร็จ · แก้ / เพิ่ม / ลบ ได้เอง</p></div>
      <div><button class="btn secondary" id="stReset">คืนค่าเริ่มต้น</button> <button class="btn" id="stAdd">+ เพิ่มขั้นตอน</button></div></div>
    <div class="card steps">${D.steps.map((s, i) => `<label><input type="checkbox" data-st="${s.id}" ${s.done ? 'checked' : ''}>
      <span class="${s.done ? 'done' : ''}"><b>${i + 1}.</b> ${esc(s.text)}</span>
      <span class="ts">${s.done ? 'ทำแล้ว ' + dmy(s.done) : ''}</span>
      <button class="btn secondary sm" data-ste="${s.id}">✏️</button><button class="btn secondary sm" data-std="${s.id}">🗑️</button></label>`).join('') || '<div class="empty">ยังไม่มีขั้นตอน</div>'}</div>`;
  }

  function cell(c, x, k) { const f = F[k], v = x[k];
    if (v == null || v === '') return '';
    if (f.t === 'number') return fmt(v); if (f.t === 'date') return dmy(v);
    if (f.t === 'url') return `<a class="lk" href="${esc(v)}" target="_blank" rel="noopener">เปิด ↗</a>`;
    if (f.t === 'yn') return v === 'Y' ? '<span class="tag">ต้องยกเลิก</span>' : '';
    return esc(v).replace(/\n/g, '<br>'); }
  // Dec 3 2026: life insurance from Insurance Plan Finder (customers flagged "แสดงใน LegacyMan"), read-only
  function ipfList() { return (((window.LMSRC && LMSRC.data) || {}).ipf || {}).list || []; }
  function vIpf() { const l = ipfList(), m = l.filter(x => x.kind === 'หลัก'), r = l.filter(x => x.kind !== 'หลัก'), e = (window.LMSRC && LMSRC.err && LMSRC.err.ipf) || '';
    const tb = (rows, sa) => `<table><thead><tr><th>เจ้าของ</th><th>แผน</th><th>เลขกรมธรรม์</th><th class="r">${sa}</th><th class="r">เบี้ย/ปี</th><th>วันที่ซื้อ</th><th>สถานะ</th></tr></thead><tbody>${rows.map(x =>
      `<tr><td>${esc(x.who)}</td><td>${esc(x.name)}</td><td>${esc(x.no)}</td><td class="r">${fmt(x.sa)}</td><td class="r">${fmt(x.prem)}</td><td>${dmy(x.date)}</td><td>${esc(x.status)}</td></tr>`).join('')}</tbody></table>`;
    if (e) return `<div class="card">⚠️ ดึงข้อมูลจาก Insurance Plan Finder ไม่ได้: ${esc(e)}</div>`;
    if (!l.length) return '<div class="card empty">ยังไม่มีข้อมูลจาก Insurance Plan Finder — ใน IPF เปิดหน้าลูกค้าแล้วติ๊ก 📜 แสดงใน LegacyMan</div>';
    return `<p class="sub">จาก Insurance Plan Finder <span class="tag">อ่านอย่างเดียว</span> · แก้ข้อมูลได้ใน IPF</p>
    <h3>📄 สัญญาหลัก (ประกันชีวิต)</h3>
    <div class="card" style="border-color:var(--success)">✅ <b>เสียชีวิตไม่ว่ากรณีใด</b> ผู้รับผลประโยชน์ได้รับตามทุนประกัน (ยกเว้นข้อยกเว้นในกรมธรรม์ เช่น ฆ่าตัวตายภายใน 1 ปีแรก) · ยอดนี้นับรวมใน "ทรัพย์สินรวม" · รวม ${m.length} ฉบับ ทุน ฿${fmt(m.reduce((s, x) => s + x.sa, 0))}</div>
    <div class="card" style="padding:0;overflow-x:auto">${m.length ? tb(m, 'ทุนประกัน') : '<div class="empty">ไม่มี</div>'}</div>
    ${r.length ? `<h3>➕ สัญญาเพิ่มเติม (สุขภาพ / โรคร้ายแรง)</h3>
    <div class="card" style="border-color:var(--warning)">⚠️ <b>ไม่ใช่เงินที่ได้แน่นอนเมื่อเสียชีวิต</b> จ่ายเฉพาะเมื่อเข้าเงื่อนไข เช่น ตรวจพบ / เสียชีวิตจากโรคร้ายแรงหรือมะเร็งตามที่ระบุในกรมธรรม์ หรือเป็นค่ารักษาพยาบาล · <b>ไม่นับ</b>ใน "ทรัพย์สินรวม" · ถ้ามีการเจ็บป่วยก่อนเสียชีวิต ให้แจ้งบริษัทประกันพร้อมเอกสารแพทย์เพื่อตรวจสอบสิทธิ์</div>
    <div class="card" style="padding:0;overflow-x:auto">${tb(r, 'ทุน / หน่วย')}</div>` : ''}`; }

  // Dec 3 2026: social security block (from CashMan) + what the family can claim
  function vSso() { const x = ((((window.LMSRC && LMSRC.data) || {}).cashman) || {}).sso;
    const w = Math.min((x && x.avg) || 17500, 17500), mo = (x && x.months) || 0;
    const grant = mo >= 120 ? w * 6 : mo >= 36 ? w * 1.5 : 0, gtxt = mo >= 120 ? '6 เท่าของค่าจ้างเฉลี่ย' : mo >= 36 ? '1.5 เท่าของค่าจ้างเฉลี่ย' : 'ยังส่งไม่ถึง 36 เดือน';
    const info = `<div class="card" style="border-color:var(--info,#3b82f6);line-height:1.8">ℹ️ <b>สิทธิ์ที่ทายาทควรยื่นขอกับประกันสังคม</b> (ควรยื่นโดยเร็ว — เช็กกำหนดเวลายื่นกับ สปส.)
      <table style="margin:8px 0"><thead><tr><th>สิทธิ์</th><th>จ่ายให้</th><th>เงื่อนไข / วิธีคิด</th><th class="r">ประมาณ (บาท)</th></tr></thead><tbody>
        <tr><td><b>1. ค่าทำศพ</b></td><td>ผู้จัดการศพ</td><td>เหมาจ่าย</td><td class="r"><b>50,000</b></td></tr>
        <tr><td><b>2. เงินสงเคราะห์กรณีตาย</b></td><td>ผู้มีสิทธิ์ / ทายาท</td><td>ส่งครบ 36 เดือนขึ้นไป · 36–119 เดือน = 1.5 เท่า · 120 เดือนขึ้นไป = 6 เท่า ของค่าจ้างเฉลี่ย (เพดาน 17,500)<br><span class="sub">ของคุณ: ${mo ? fmt(mo) + ' เดือน → ' + gtxt : 'ยังไม่มีข้อมูลเดือนที่ส่ง'}</span></td><td class="r"><b>${mo ? fmt(grant) : '-'}</b><br><span class="sub">สูงสุด 105,000</span></td></tr>
        <tr><td><b>3. เงินบำเหน็จชราภาพ</b></td><td>ทายาท</td><td>เงินสะสมกรณีชราภาพ (ถ้ายังไม่ได้รับ) ดูยอดจริงในแอป SSO+</td><td class="r"><b>${x && x.acc ? fmt(x.acc) : '-'}</b></td></tr>
        <tr><td colspan="3" style="text-align:right"><b>รวมประมาณ</b></td><td class="r"><b>${fmt(50000 + grant + ((x && x.acc) || 0))}</b></td></tr></tbody></table>
      <div><b>เอกสาร:</b> ใบมรณบัตร · บัตรประชาชน · ทะเบียนบ้าน · สมุดบัญชีของผู้ยื่น</div>
      <div class="sub" style="margin:4px 0 0">ตัวเลขเป็นค่าประมาณ (อัตราปี 2569–2571 เพดานค่าจ้าง 17,500) — ตรวจสอบกับสำนักงานประกันสังคม (www.sso.go.th หรือแอป SSO+) ก่อนยื่น</div></div>`;
    if (!x || !(x.months || x.acc || x.start)) return info + '<div class="card empty">ยังไม่มีข้อมูลประกันสังคมใน CashMan (ตั้งค่าที่ CashMan › Retirement)</div>';
    return info + `<h3>จาก CashMan <span class="tag">อ่านอย่างเดียว</span></h3>${cmStamp('sso')}<div class="kpis">
      <div class="kpi"><div class="l">เริ่มส่งเงินสมทบ</div><div class="v" style="font-size:16px">${dmy(x.start) || '-'}</div></div>
      <div class="kpi"><div class="l">ส่งมาแล้ว</div><div class="v">${fmt(x.months)} เดือน</div></div>
      <div class="kpi"><div class="l">เงินสะสมชราภาพ (ประมาณ)</div><div class="v">฿${fmt(x.acc)}</div></div>
      <div class="kpi"><div class="l">ค่าจ้างเฉลี่ยที่ใช้คิดสิทธิ์</div><div class="v">฿${fmt(x.avg)}</div></div></div><h3>กรอกเอง (เลขผู้ประกันตน / ผู้รับผลประโยชน์)</h3>`; }

  // Dec 3 2026: "if I die today" — what the family receives vs. what must be paid off
  function payout() { const d = (window.LMSRC && LMSRC.data) || {}, sum = (l, f) => (l || []).reduce((s, x) => s + f(x), 0);
    const ip = ipfList(), sso = (d.cashman || {}).sso || {}, w = Math.min(sso.avg || 17500, 17500), mo = sso.months || 0;
    const IN = [
      { ic: '🛡️', n: 'ประกันชีวิต (สัญญาหลัก)', v: sum(ip.filter(x => x.kind === 'หลัก'), x => x.sa) + sum(D.items.insurance, x => num(x.sum)), go: 'insurance', when: 'เคลมกับบริษัทประกัน · ได้ภายใน ~1–2 เดือน', sure: 1 },
      { ic: '🏥', n: 'ประกันสังคม — ค่าทำศพ', v: 50000, go: 'sso', when: 'ยื่นที่ สปส.', sure: 1 },
      { ic: '🏥', n: 'ประกันสังคม — เงินสงเคราะห์กรณีตาย', v: mo >= 120 ? w * 6 : mo >= 36 ? w * 1.5 : 0, go: 'sso', when: mo ? fmt(mo) + ' เดือนที่ส่ง · ตัวเลขประมาณ' : 'ยังไม่มีข้อมูลเดือนที่ส่ง', sure: 0 },
      { ic: '🏥', n: 'ประกันสังคม — บำเหน็จชราภาพ', v: sso.acc || 0, go: 'sso', when: 'เงินสะสม (ถ้ายังไม่ได้รับ)', sure: 0 },
      { ic: '💼', n: 'กองทุนสำรองเลี้ยงชีพ / นายจ้าง', v: sum(D.items.pvd, x => num(x.amount)) + (cmPvd().bal || 0), go: 'pvd', when: 'ยื่นผ่าน HR / บลจ.', sure: 1 },
      { ic: '🏦', n: 'เงินฝาก / e-Wallet', v: sum((d.cashman || {}).acc, x => x.debt ? 0 : x.thb), go: 'cash', when: 'ต้องมีคำสั่งศาลตั้งผู้จัดการมรดกก่อนถอน', sure: 1 },
      { ic: '📈', n: 'การลงทุน (มูลค่าตลาดวันนี้)', v: sum((d.wealthman || {}).list, x => x.thb), go: 'invest', when: 'ราคาขึ้นลงได้ · ต้องโอน/ขายผ่านผู้จัดการมรดก', sure: 0 },
      { ic: '🤝', n: 'เงินที่คนอื่นยืม (ตามเก็บ)', v: sum((d.loanman || {}).list, x => Math.max(x.bal, 0)), go: 'lent', when: 'ขึ้นกับลูกหนี้ยอมจ่าย', sure: 0 },
      { ic: '🏠', n: 'บ้าน / ที่ดิน / รถ (มูลค่าประเมิน)', v: sum(D.items.property, x => num(x.value)), go: 'property', when: 'ไม่ใช่เงินสด · ต้องโอนกรรมสิทธิ์ / ขาย', sure: 0 } ].filter(x => x.v > 0.005);
    const OUT = [
      { ic: '💳', n: 'บัตรเครดิต (บิลค้าง + ผ่อนคงเหลือ)', v: sum((d.cashman || {}).cards, x => Math.abs(x.bal)), go: 'cash' },
      { ic: '🏦', n: 'สินเชื่อ (จาก CashMan)', v: sum((d.cashman || {}).acc, x => x.debt ? Math.abs(x.thb) : 0), go: 'cash' },
      { ic: '💳', n: 'หนี้อื่น (กรอกเอง)', v: sum(D.items.debt, x => num(x.amount)), go: 'debt' },
      { ic: '🏠', n: 'ยอดผ่อนบ้าน / รถคงเหลือ', v: sum(D.items.property, x => num(x.loan)), go: 'property' } ].filter(x => x.v > 0.005);
    return { IN, OUT }; }
  function vPayout() { const { IN, OUT } = payout(), s = l => l.reduce((t, x) => t + x.v, 0), sure = IN.filter(x => x.sure), tin = s(IN), tout = s(OUT);
    const rows = (l, neg) => l.map(x => `<tr data-go="${x.go}" style="cursor:pointer"><td>${x.ic} ${x.n}${x.sure === 0 ? ' <span class="tag" style="background:#fef3c7;color:#92400e">ไม่แน่นอน</span>' : ''}</td><td class="sub" style="margin:0">${x.when || ''}</td><td class="r" style="color:${neg ? 'var(--error)' : 'inherit'}"><b>${fmt(x.v)}</b></td></tr>`).join('');
    return `<div class="hd"><div><h1>💐 ถ้าเสียชีวิตวันนี้ ครอบครัวจะได้รับ</h1><p class="sub">สรุปยอด ณ ${dmy(today())} จากข้อมูลทุกแอป · คลิกรายการเพื่อดูรายละเอียด</p></div></div>
    <div class="kpis"><div class="kpi pos"><div class="l">ได้รับแน่นอน (เงินสด/เคลม)</div><div class="v">฿${fmt(s(sure))}</div></div>
      <div class="kpi"><div class="l">รวมทั้งหมด (รวมที่ไม่แน่นอน)</div><div class="v">฿${fmt(tin)}</div></div>
      <div class="kpi neg"><div class="l">หนี้ที่ต้องชำระ</div><div class="v">฿${fmt(tout)}</div></div>
      <div class="kpi"><div class="l">คงเหลือสุทธิ</div><div class="v" style="color:${tin - tout >= 0 ? 'var(--success)' : 'var(--error)'}">฿${fmt(tin - tout)}</div></div></div>
    <div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin-bottom:16px;background:var(--surface-hover)">
      <i style="width:${tin + tout ? s(sure) / (tin + tout) * 100 : 0}%;background:var(--success)"></i><i style="width:${tin + tout ? (tin - s(sure)) / (tin + tout) * 100 : 0}%;background:#f59e0b"></i><i style="width:${tin + tout ? tout / (tin + tout) * 100 : 0}%;background:var(--error)"></i></div>
    <div class="card"><h3>✅ เงินที่ครอบครัวจะได้รับ</h3><table><thead><tr><th>รายการ</th><th>หมายเหตุ</th><th class="r">บาท</th></tr></thead><tbody>${rows(IN) || '<tr><td colspan="3" class="empty">ยังไม่มีข้อมูล</td></tr>'}
      <tr><td colspan="2" style="text-align:right"><b>รวม</b></td><td class="r"><b>${fmt(tin)}</b></td></tr></tbody></table></div>
    <div class="card"><h3>❌ หนี้ที่ต้องชำระก่อนแบ่งมรดก</h3><table><thead><tr><th>รายการ</th><th></th><th class="r">บาท</th></tr></thead><tbody>${rows(OUT, 1) || '<tr><td colspan="3" class="empty">ไม่มีหนี้</td></tr>'}
      <tr><td colspan="2" style="text-align:right"><b>รวม</b></td><td class="r" style="color:var(--error)"><b>${fmt(tout)}</b></td></tr></tbody></table></div>
    <div class="card" style="border-color:var(--warning);line-height:1.8">⚠️ <b>หมายเหตุ</b><ul style="margin:4px 0 0;padding-left:20px">
      <li>ไม่รวมสัญญาเพิ่มเติม (สุขภาพ / โรคร้ายแรง) — จ่ายเฉพาะเมื่อเข้าเงื่อนไข</li>
      <li>เงินประกันชีวิตจ่ายตรงให้ผู้รับผลประโยชน์ <b>ไม่ใช่มรดก</b> เจ้าหนี้เรียกเอาไม่ได้ · ส่วนเงินฝาก / การลงทุน / ทรัพย์สิน เป็นมรดก ต้องชำระหนี้ก่อนแบ่ง</li>
      <li>"ไม่แน่นอน" = ยอดอาจเปลี่ยน (ราคาตลาด, ลูกหนี้จ่ายหรือไม่, ตัวเลขประมาณของ สปส.)</li></ul></div>`; }

  // Dec 3 2026: CashMan blocks on manual pages — vehicles on property page, cards/loans on debt page
  function vCmVeh() { const l = (((((window.LMSRC && LMSRC.data) || {}).cashman) || {}).veh) || [];
    if (!l.length) return '';
    return `<h3>🚗 รถจาก CashMan <span class="tag">อ่านอย่างเดียว</span></h3><div class="card" style="padding:0;overflow-x:auto"><table><thead><tr><th>รถ</th><th>ทะเบียน</th><th>ปี</th><th>ผู้ถือกรรมสิทธิ์</th><th class="r">เลขไมล์</th><th>เอกสาร</th></tr></thead><tbody>${l.map(x =>
      `<tr><td>${esc(x.name)}</td><td>${esc(x.plate)}</td><td>${esc(x.year)}</td><td>${esc(x.owner)}</td><td class="r">${x.odo ? fmt(x.odo) : ''}</td><td>${esc(x.docs)}</td></tr>`).join('')}</tbody></table></div>
      <p class="sub">CashMan ไม่มีมูลค่ารถ — ถ้าจะนับเป็นทรัพย์สิน ให้เพิ่มรายการกรอกเองด้านล่าง (มูลค่าประเมิน / ยอดผ่อนคงเหลือ)</p><h3>กรอกเอง</h3>`; }
  function vCmDebt() { const c = ((((window.LMSRC && LMSRC.data) || {}).cashman) || {}), cd = (c.cards || []).filter(x => Math.abs(x.bal) > 0.005), ln = (c.acc || []).filter(x => x.debt && Math.abs(x.thb) > 0.005);
    const tot = cd.reduce((s, x) => s + Math.abs(x.bal), 0) + ln.reduce((s, x) => s + Math.abs(x.thb), 0);
    return `<h3>💳 จาก CashMan <span class="tag">อ่านอย่างเดียว</span> · รวม ฿${fmt(tot)}</h3><div class="card" style="padding:0;overflow-x:auto"><table><thead><tr><th>รายการ</th><th>สถาบัน</th><th class="r">บิลค้าง</th><th class="r">ผ่อนคงเหลือ</th><th class="r">รวม (บาท)</th></tr></thead><tbody>${
      cd.map((x, i) => `<tr data-cmcard="${i}" style="cursor:pointer" title="คลิกดูรายการ"><td>💳 ${esc(x.name)} ›</td><td>${esc(x.inst)}</td><td class="r">${fmt(x.stmt)}</td><td class="r">${x.instLeft ? fmt(x.instLeft) : ''}</td><td class="r"><b>${fmt(Math.abs(x.bal))}</b></td></tr>`).join('') +
      ln.map(x => `<tr><td>🏦 ${esc(x.name)}</td><td>${esc(x.inst)}</td><td></td><td></td><td class="r"><b>${fmt(Math.abs(x.thb))}</b></td></tr>`).join('') || '<tr><td colspan="5" class="empty">ไม่มีหนี้ค้างใน CashMan</td></tr>'}</tbody></table></div><h3>กรอกเอง (หนี้นอก CashMan)</h3>`; }

  // Dec 3 2026: provident fund from CashMan Retirement (epf_balance / vesting %)
  function cmExtra(id) { const c = (((window.LMSRC && LMSRC.data) || {}).cashman) || {};
    if (id === 'property') return (c.veh || []).length;
    if (id === 'debt') return (c.cards || []).filter(x => Math.abs(x.bal) > 0.005).length + (c.acc || []).filter(x => x.debt).length;
    return 0; }
  document.addEventListener('click', e => { const r = e.target.closest('[data-cmcard]'); if (!r) return;
    const c = ((((window.LMSRC && LMSRC.data) || {}).cashman) || {}).cards || [], x = c.filter(y => Math.abs(y.bal) > 0.005)[+r.dataset.cmcard]; if (!x) return;
    const L = x.items || [], tot = L.reduce((s, y) => s + y.v, 0), g = {}; L.forEach(y => (g[y.k || 'อื่น ๆ'] = g[y.k || 'อื่น ๆ'] || []).push(y));
    const body = L.length ? Object.keys(g).map(k => `<h3 style="margin:10px 0 4px">${esc(k)} <span class="sub" style="margin:0">฿${fmt(g[k].reduce((s, y) => s + y.v, 0))}</span></h3><table>${g[k].sort((a, b) => b.v - a.v).map(y => `<tr><td>${esc(y.n)}${y.note ? `<div class="sub" style="margin:0">${esc(y.note)}</div>` : ''}</td><td class="r">${fmt(y.v)}</td></tr>`).join('')}</table>`).join('')
      : '<div class="empty">ยังไม่มีรายละเอียด — เปิด CashMan › Card Bills เดือนนี้ 1 ครั้งเพื่ออัปเดต</div>';
    const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = `<div class="box" style="width:min(560px,96vw)"><h3>💳 ${esc(x.name)} — รวม ฿${fmt(Math.abs(x.bal))}</h3><p class="sub" style="margin:0">บิลค้าง ฿${fmt(x.stmt)} · ผ่อนคงเหลือ ฿${fmt(x.instLeft)}</p>${body}
      ${L.length && Math.abs(tot - Math.abs(x.bal)) > 1 ? `<p class="sub">ยอดรายการรวม ฿${fmt(tot)} อาจไม่เท่ายอดรวม เพราะบิลค้างรวมค่าใช้จ่ายเพิ่ม (extra) / ยอดที่จ่ายไปแล้ว</p>` : ''}<div class="foot"><span></span><button class="btn" data-x="ok">ปิด</button></div></div>`;
    document.body.appendChild(ov); const close = () => { ov.remove(); document.removeEventListener('keydown', k, true); }, k = ev => { if (ev.key === 'Escape' || ev.key === 'Enter') { ev.preventDefault(); close(); } };
    document.addEventListener('keydown', k, true); ov.onclick = ev => { if (ev.target === ov || ev.target.dataset.x) close(); }; });
  function cmStamp(k) { const c = (((window.LMSRC && LMSRC.data) || {}).cashman) || {}, t = x => { if (!x) return ''; const d = new Date(x); return isNaN(d) ? '' : d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); };
    const at = t(((c[k] || {}).at)); return `<p class="sub">🕒 คีย์ข้อมูลล่าสุดใน CashMan <b>${at || 'ยังไม่มีบันทึก (แก้ค่าใน CashMan › Retirement 1 ครั้ง)'}</b></p>`; }
  function cmPvd() { return (((((window.LMSRC && LMSRC.data) || {}).cashman) || {}).pvd) || {}; }
  function vCmPvd() { const x = cmPvd(); if (!x.bal) return '<div class="card empty">ยังไม่มียอดกองทุนสำรองเลี้ยงชีพใน CashMan (ตั้งค่าที่ CashMan › Retirement)</div><h3>กรอกเอง</h3>';
    return `<h3>💼 จาก CashMan <span class="tag">อ่านอย่างเดียว</span></h3>${cmStamp('pvd')}<div class="kpis"><div class="kpi pos"><div class="l">ยอดกองทุน (ล่าสุดใน CashMan)</div><div class="v">฿${fmt(x.bal)}</div></div>
      ${x.vest != null ? `<div class="kpi"><div class="l">สิทธิ์ส่วนนายจ้าง (vesting)</div><div class="v">${fmt(x.vest)}%</div></div>` : ''}</div>
      <div class="card" style="border-color:var(--info,#3b82f6)">ℹ️ กรณีเสียชีวิต ทายาท / ผู้รับประโยชน์ที่ระบุไว้กับกองทุน ยื่นขอรับเงินผ่าน <b>HR บริษัท</b> หรือ บลจ. ที่ดูแลกองทุน · สัดส่วนส่วนนายจ้างที่ได้รับ ขึ้นกับข้อบังคับกองทุน — เช็กกับ HR</div><h3>กรอกเอง</h3>`; }

  // Dec 3 2026: "for me (still alive)" — what I own today + what my life policies pay back and when
  const LIVING = [   // from IPF policy docs (policies/wr_allianz.html, wr_aia.html) — owner DOB year 1981
    { name: 'Allianz มาย ดับเบิล พลัส 25/20', no: '3088463667', prem: 20652, payYears: 20, start: 2020, end: '2045-11-29', age: 64, amt: 420000, note: '140% ของทุน 300,000 · ไม่รวมเงินปันผลสะสม (ตัวอย่างใบเสนอ ~58,000–148,000 ไม่รับประกัน)' },
    { name: 'AIA ตลอดชีพ พลัส 20Pay', no: 'T242653943', prem: 20502, payYears: 20, start: 2024, end: '2080-12-25', age: 99, amt: 600000, note: 'ไม่มีเงินคืนระหว่างทาง · ครบสัญญาอายุ 99 · ถ้าเวนคืนปีที่ 20 (อายุ 63) ได้ ~246,000' } ];
  function vMine() { const d = (window.LMSRC && LMSRC.data) || {}, sum = (l, f) => (l || []).reduce((s, x) => s + f(x), 0), c = d.cashman || {};
    const A = [
      { ic: '🏦', n: 'เงินฝาก / e-Wallet', v: sum(c.acc, x => x.debt ? 0 : x.thb), go: 'cash', liq: 'ใช้ได้ทันที' },
      { ic: '📈', n: 'การลงทุน (มูลค่าตลาด)', v: sum((d.wealthman || {}).list, x => x.thb), go: 'invest', liq: 'ขายได้ 1–7 วัน · ราคาขึ้นลง' },
      { ic: '🤝', n: 'เงินที่คนอื่นยืม', v: sum((d.loanman || {}).list, x => Math.max(x.bal, 0)), go: 'lent', liq: 'ขึ้นกับลูกหนี้' },
      { ic: '💼', n: 'กองทุนสำรองเลี้ยงชีพ', v: (cmPvd().bal || 0) + sum(D.items.pvd, x => num(x.amount)), go: 'pvd', liq: 'ถอนได้เมื่อออกจากงาน / เกษียณ' },
      { ic: '🏥', n: 'ประกันสังคม — เงินสะสมชราภาพ', v: (c.sso || {}).acc || 0, go: 'sso', liq: 'รับเมื่ออายุ 55 ปี' },
      { ic: '🏠', n: 'บ้าน / ที่ดิน / รถ', v: sum(D.items.property, x => num(x.value)), go: 'property', liq: 'ไม่ใช่เงินสด' } ].filter(x => x.v > 0.005);
    const B = sum(c.cards, x => Math.abs(x.bal)) + sum(c.acc, x => x.debt ? Math.abs(x.thb) : 0) + sum(D.items.debt, x => num(x.amount)) + sum(D.items.property, x => num(x.loan));
    const NW = (d.wealthman || {}).nw; let B0 = B; if (NW && NW.assets) { B0 = NW.debts || 0; }
    const ta0 = A.reduce((s, x) => s + x.v, 0), _nwMan = NW && (NW.items || []).some(x => x.src === 'กรอกเอง'), ta = (NW && NW.assets) ? NW.assets + (_nwMan ? 0 : sum(D.items.property, x => num(x.value))) : ta0;
    const B1 = (NW && NW.assets) ? B0 + sum(D.items.debt, x => num(x.amount)) + (_nwMan ? 0 : sum(D.items.property, x => num(x.loan))) : B; const _nwNote = NW && NW.assets ? `ยอดรวมจาก WealthMan Net Worth (${dmy(NW.at)}) + บ้าน/รถ/หนี้ที่จดใน LegacyMan` : 'คำนวณเองใน LegacyMan (ยังไม่มี wm_networth)';
    const _ta_unused = 0, liq = A.filter(x => x.go === 'cash' || x.go === 'invest').reduce((s, x) => s + x.v, 0), y = new Date().getFullYear(), age = y - 1981;
    const IP = ((d.ipf || {}).list || []).filter(x => x.main && x.payouts && x.payouts.length).map(x => { const po = x.payouts.slice().sort((a, b) => a.d < b.d ? -1 : 1), last = po[po.length - 1], st = new Date(x.date || last.d), t0 = new Date(), ann = k => new Date(st.getFullYear() + k, st.getMonth(), st.getDate());
      let yr = 0; for (let k = 0; k < 120; k++) { if (ann(k) <= t0) yr = k + 1; else break; } const PY = x.py || 20, paid = x.pay.length || Math.min(yr, PY), svNow = Array.isArray(x.sv) ? (+x.sv[yr - 1] || 0) : 0;
      const dA = Object.values(x.div || {}).filter(v => v[1] === 'a').reduce((s, v) => s + v[0], 0);
      return { name: x.name, no: x.no, prem: x.prem, payYears: PY, paid, left: Math.max(PY - paid, 0), end: last.d, yr: +last.d.slice(0, 4), age: +last.d.slice(0, 4) - 1981, amt: po.reduce((s, p) => s + (+p.amt || 0), 0),
        note: [po.map(p => p.note).filter(Boolean).join(' · '), svNow ? 'เวนคืนตอนนี้ ~' + fmt(svNow) : '', (x.div_acc || dA) ? 'ปันผลสะสม ' + fmt(x.div_acc || dA) + ' (ไม่รับประกัน)' : '', x.pay.length ? 'จ่ายตามบันทึก IPF' : ''].filter(Boolean).join(' · ') }; }).sort((a, b) => a.yr - b.yr);
    const L = IP.length ? IP : LIVING.map(p => { const md = p.end.slice(4, 10), t0 = today(); let paid = 0; for (let k = 0; k < p.payYears; k++) if (((p.start + k) + md) <= t0) paid++; return Object.assign({ paid, left: p.payYears - paid, yr: +p.end.slice(0, 4) }, p); }).sort((a, b) => a.yr - b.yr);
    return `<div class="hd"><div><h1>🙋 ของผมเอง (ยังมีชีวิตอยู่)</h1><p class="sub">ทรัพย์สินที่มี ณ ${dmy(today())} · อายุตอนนี้ ~${age} ปี · คลิกรายการเพื่อดูรายละเอียด</p></div><button class="btn" data-go="minetl">🕰️ Timeline ตามอายุ ›</button></div>
    <div class="kpis"><div class="kpi pos"><div class="l">ทรัพย์สินรวม</div><div class="v">฿${fmt(ta)}</div></div>
      <div class="kpi"><div class="l">สภาพคล่อง (เงินฝาก + ลงทุน)</div><div class="v">฿${fmt(liq)}</div></div>
      <div class="kpi neg"><div class="l">หนี้</div><div class="v">฿${fmt(B1)}</div></div>
      <div class="kpi"><div class="l">สุทธิ</div><div class="v">฿${fmt(ta - B1)}</div></div></div><div class="sub" style="margin:4px 0 8px">${_nwNote}</div>
    <div class="card"><h3>💰 ทรัพย์สินที่มีตอนนี้</h3><table><thead><tr><th>รายการ</th><th>ใช้ได้เมื่อไหร่</th><th class="r">บาท</th><th class="r">สัดส่วน</th></tr></thead><tbody>${A.map(x =>
      `<tr data-go="${x.go}" style="cursor:pointer"><td>${x.ic} ${x.n}</td><td class="sub" style="margin:0">${x.liq}</td><td class="r"><b>${fmt(x.v)}</b></td><td class="r">${ta ? (x.v / ta * 100).toFixed(1) : 0}%</td></tr>`).join('')}
      <tr><td colspan="2" style="text-align:right"><b>รวม</b></td><td class="r"><b>${fmt(ta)}</b></td><td></td></tr></tbody></table></div>
    <div class="card"><h3>🛡️ ประกันชีวิต — เงินที่ผมจะได้คืน (ถ้ายังมีชีวิตอยู่)</h3><table><thead><tr><th>กรมธรรม์</th><th class="r">เบี้ย/ปี</th><th>จ่ายเบี้ยแล้ว</th><th>ได้คืนเมื่อ</th><th class="r">อายุ</th><th class="r">ได้คืน (บาท)</th></tr></thead><tbody>${L.map(p =>
      `<tr data-go="insurance" style="cursor:pointer"><td><b>${esc(p.name)}</b><div class="sub" style="margin:0">${esc(p.no)} · ${esc(p.note)}</div></td><td class="r">${fmt(p.prem)}</td><td>${p.paid}/${p.payYears} ปี${p.left ? ` · เหลือ ${p.left} ปี (฿${fmt(p.left * p.prem)})` : ' ✅ ครบ'}</td><td>${dmy(p.end)}</td><td class="r"><b>${p.age}</b></td><td class="r"><b>${fmt(p.amt)}</b></td></tr>`).join('')}
      <tr><td colspan="5" style="text-align:right"><b>รวมที่ได้คืน (รับประกัน)</b></td><td class="r"><b>${fmt(L.reduce((s, p) => s + p.amt, 0))}</b></td></tr></tbody></table>
      <p class="sub" style="margin:6px 0 0">${IP.length ? 'ดึงจาก IPF (เงินคืน · บันทึกการจ่าย · ปันผล · เวนคืน)' : 'ตัวเลขสำรองในโค้ด (IPF ยังไม่มีเงินคืน)'} · สัญญาเพิ่มเติม (สุขภาพ / มะเร็ง / CI) ไม่มีเงินคืน</p></div>`; }

  // Dec 3 2026: age timeline — when each pot of money becomes available (birth year 1981)
  function vMineTL() { const d = (window.LMSRC && LMSRC.data) || {}, BY = 1981, ageOf = iso => +String(iso).slice(0, 4) - BY, now = new Date().getFullYear() - BY, E = [];
    ((d.wealthman || {}).lots || []).forEach(l => { if (l.v > 0.005) E.push({ age: Math.max(ageOf(l.date), now), date: l.date, ic: /SSF/i.test(l.ft) ? '🟦' : /RMF/i.test(l.ft) ? '🟪' : '🟩', g: (l.ft || 'กองทุน') + ' ขายได้', n: l.sec + (l.est ? ' (ประมาณ)' : ''), v: l.v, sure: 0 }); });
    const _ip = []; ((d.ipf || {}).list || []).filter(x => x.main && (x.payouts || []).length).forEach(x => { (x.payouts || []).forEach(p => _ip.push({ age: ageOf(p.d), date: p.d, ic: '🛡️', g: 'ประกันชีวิต เงินคืน/ครบสัญญา', n: x.name + (p.note ? ' · ' + p.note : ''), v: +p.amt || 0, sure: 1 }));
      const last = x.payouts.map(p => p.d).sort().pop(), dv = (x.div_acc || 0) + Object.values(x.div || {}).filter(v => v[1] !== 'a').reduce((s, v) => s + v[0], 0); if (dv) _ip.push({ age: ageOf(last), date: last, ic: '🎁', g: 'ปันผลประกัน (ไม่รับประกัน)', n: x.name, v: dv, sure: 0 }); });
    (_ip.length ? _ip : LIVING.map(p => ({ age: p.age, date: p.end, ic: '🛡️', g: 'ประกันชีวิตครบสัญญา', n: p.name, v: p.amt, sure: 1 }))).forEach(e => E.push(e));
    // SSO old-age: >=180 months -> monthly pension 20% of avg wage (cap 17,500) + 1.5% per extra 12 months; <180 -> lump sum
    const S = (d.cashman || {}).sso || {}; let ssoTxt = '';
    if (S.months || S.acc) { const m55 = (S.months || 0) + Math.max(55 - now, 0) * 12, w = Math.min(S.avg || 17500, 17500);
      if (m55 >= 180) { const pct = 20 + 1.5 * Math.floor((m55 - 180) / 12), pm = w * pct / 100;
        E.push({ age: 55, date: (BY + 55) + '-01-01', ic: '🏥', g: 'ประกันสังคม บำนาญชราภาพ (รายเดือน ตลอดชีวิต)', n: `฿${fmt(pm)}/เดือน (${pct}% × ค่าจ้างเฉลี่ย ${fmt(w)} · ส่งครบ ~${fmt(m55)} เดือน) · นับเฉพาะปีแรก`, v: pm * 12, sure: 0 });
        ssoTxt = `บำนาญ ~฿${fmt(pm)}/เดือน`; }
      else E.push({ age: 55, date: (BY + 55) + '-01-01', ic: '🏥', g: 'ประกันสังคม บำเหน็จชราภาพ (ก้อนเดียว)', n: 'ส่งไม่ถึง 180 เดือน', v: S.acc || 0, sure: 0 }); }
    const pv = cmPvd().bal; if (pv) E.push({ age: 60, date: (BY + 60) + '-01-01', ic: '💼', g: 'กองทุนสำรองเลี้ยงชีพ', n: 'ถอนได้เมื่อเกษียณ / ออกจากงาน (ยอดตอนนี้)', v: pv, sure: 0 });
    const G = {}; E.forEach(e => { const k = e.age; (G[k] = G[k] || []).push(e); });
    const ages = Object.keys(G).map(Number).sort((a, b) => a - b); let cum = 0;
    const rows = ages.map(a => { const l = G[a], t = l.reduce((s, e) => s + e.v, 0); cum += t;
      const sub = {}; l.forEach(e => { const k = e.g; (sub[k] = sub[k] || { ic: e.ic, v: 0, n: [] }); sub[k].v += e.v; if (!sub[k].n.includes(e.n)) sub[k].n.push(e.n); });
      return `<div style="display:flex;gap:14px;margin-bottom:4px"><div style="width:64px;text-align:right;flex:none"><div style="font-size:20px;font-weight:700;color:var(--primary)">${a}</div><div class="sub" style="margin:0">ปี ${BY + a}</div></div>
        <div style="width:14px;flex:none;display:flex;flex-direction:column;align-items:center"><span style="width:12px;height:12px;border-radius:50%;background:var(--primary);margin-top:8px"></span><span style="flex:1;width:2px;background:var(--border-light)"></span></div>
        <div class="card" style="flex:1;margin-bottom:10px"><div class="hd"><b>${a === now ? 'ตอนนี้ · ' : ''}ได้ใช้ ฿${fmt(t)}</b><span class="sub" style="margin:0">สะสมถึงอายุนี้ ฿${fmt(cum)}</span></div>${Object.keys(sub).map(k =>
          `<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-top:1px solid var(--border-light)"><span>${sub[k].ic} <b>${esc(k)}</b> <span class="sub" style="margin:0">${esc(sub[k].n.join(', '))}</span></span><span>${fmt(sub[k].v)}</span></div>`).join('')}</div></div>`; }).join('');
    return `<div class="hd"><div><h1>🕰️ Timeline ตามอายุ</h1><p class="sub">เงินแต่ละก้อนจะใช้ได้เมื่ออายุเท่าไหร่ · อายุตอนนี้ ~${now}</p></div><button class="btn secondary" data-go="mine">← ของผมเอง</button></div>
      ${rows || '<div class="card empty">ยังไม่มีข้อมูล</div>'}
      <div class="card" style="border-color:var(--warning);line-height:1.8">⚠️ <ul style="margin:0;padding-left:20px"><li>กองทุนใช้<b>มูลค่าวันนี้</b> (ราคาตอนนั้นอาจต่างไป) · วันขายได้มาจากช่อง "ขายได้" ใน WealthMan</li>
        <li>ประกันชีวิต = เงินครบสัญญาที่รับประกัน ไม่รวมเงินปันผล</li><li>ประกันสังคม: ส่งครบ 180 เดือน = <b>บำนาญรายเดือนตลอดชีวิต</b> 20% ของค่าจ้างเฉลี่ย 60 เดือนสุดท้าย (+1.5% ต่อทุก 12 เดือนที่เกิน) · คิดว่าส่งต่อเนื่องถึงอายุ 55 · ในตารางนับเฉพาะ 12 เดือนแรก</li><li>กองทุนสำรองฯ (60 ปี) ใช้ยอดสะสม<b>ตอนนี้</b></li><li>RMF / SSF ที่ขึ้น <b>(ประมาณ)</b> = คำนวณวันขายได้จากชื่อกองทุน (SSF ถือ 10 ปี · RMF ถือ 5 ปี + อายุ 55)</li></ul></div>`; }

  function vCat(c) {
    const list = D.items[c.id], cols = c.f.filter(k => !['note', 'doc', 'where', 'text', 'docs'].includes(k)).slice(0, 6);
    const extra = c.f.filter(k => ['doc', 'where', 'note', 'text', 'docs'].includes(k));
    const tot = c.kind ? `<p class="sub">รวม ${list.length} รายการ · ยอด ฿${fmt(catTotal(c))}</p>` : `<p class="sub">${list.length} รายการ</p>`;
    return `<div class="hd"><div><h1>${c.ic} ${c.n}</h1>${tot}</div><button class="btn" id="itAdd">+ เพิ่มรายการ</button></div>${c.id === 'insurance' ? vIpf() : ''}${c.id === 'sso' ? vSso() : ''}${c.id === 'property' ? vCmVeh() : ''}${c.id === 'pvd' ? vCmPvd() : ''}${c.id === 'debt' ? vCmDebt() : ''}
    ${c.id === 'insurance' ? '<h3>กรอกเอง</h3>' : ''}<div class="card" style="padding:0;overflow-x:auto">${list.length ? `<table><thead><tr>${cols.map(k => `<th${F[k].t === 'number' ? ' class="r"' : ''}>${F[k].l}</th>`).join('')}${extra.length ? '<th>รายละเอียด</th>' : ''}<th></th></tr></thead><tbody>` +
      list.map(x => `<tr>${cols.map(k => `<td${F[k].t === 'number' ? ' class="r"' : ''}>${cell(c, x, k)}</td>`).join('')}` +
        (extra.length ? `<td>${extra.map(k => { const v = cell(c, x, k); return v ? `<div><span style="color:var(--muted)">${F[k].l}:</span> ${v}</div>` : ''; }).join('')}</td>` : '') +
        `<td style="white-space:nowrap"><button class="btn secondary sm" data-ie="${x.id}">✏️</button> <button class="btn secondary sm" data-id="${x.id}">🗑️</button></td></tr>`).join('') +
      '</tbody></table>' : '<div class="empty">ยังไม่มีรายการ — กด + เพิ่มรายการ</div>'}</div>`;
  }

  function vBackup() {
    return `<h1>💾 สำรอง / นำเข้า</h1><p class="sub">ตอนนี้ข้อมูลเก็บในเบราว์เซอร์เครื่องนี้เท่านั้น (เฟส 3 จะเข้ารหัสแล้วเก็บใน Sheet) — สำรองไฟล์ไว้เป็นระยะ</p>
    <div class="card"><button class="btn" id="bkExp">⬇️ ดาวน์โหลดไฟล์สำรอง (.json)</button> <button class="btn secondary" id="bkImp">⬆️ นำเข้าไฟล์สำรอง</button>
      <input type="file" id="bkFile" accept=".json" style="display:none"></div>`;
  }

  // ---------- popup form (same card format as ui-confirm) ----------
  function form(title, fields, val, onSave) {
    const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = `<div class="box"><h3>${esc(title)}</h3><div class="fg">${fields.map(k => { const f = F[k] || { l: k }, v = val[k] == null ? '' : val[k];
      const inp = f.t === 'area' ? `<textarea data-k="${k}">${esc(v)}</textarea>` :
        f.t === 'yn' ? `<select data-k="${k}"><option value=""></option><option value="Y" ${v === 'Y' ? 'selected' : ''}>ต้องยกเลิก</option><option value="N" ${v === 'N' ? 'selected' : ''}>ไม่ต้อง</option></select>` :
        `<input data-k="${k}" type="${f.t === 'number' ? 'text' : f.t === 'date' ? 'date' : f.t === 'url' ? 'url' : 'text'}" ${f.t === 'number' ? 'inputmode="decimal"' : ''} value="${esc(v)}">`;
      return `<div class="${f.full || f.t === 'area' ? 'full' : ''}"><label>${f.l}</label>${inp}</div>`; }).join('')}</div>
      <div class="foot"><button class="btn secondary" data-x="no">Cancel</button><button class="btn" data-x="ok">✓ Save</button></div></div>`;
    document.body.appendChild(ov);
    let down = null; ov.onmousedown = e => { down = e.target; }; ov.onmouseup = e => { if (down === ov && e.target === ov) close(); down = null; };
    function close() { ov.remove(); document.removeEventListener('keydown', key, true); }
    function ok() { const o = {}; ov.querySelectorAll('[data-k]').forEach(i => { o[i.dataset.k] = i.value.trim(); });
      if (fields.includes('name') && !o.name) { toast('ใส่ชื่อรายการก่อน'); return; } close(); onSave(o); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); ok(); } }
    document.addEventListener('keydown', key, true);
    ov.querySelector('[data-x=no]').onclick = close; ov.querySelector('[data-x=ok]').onclick = ok;
    setTimeout(() => { const f = ov.querySelector('[data-k]'); f && f.focus(); }, 20);
  }

  // ---------- events ----------
  function bind() {
    const v = $('view');
    if ($('srcReload')) $('srcReload').onclick = async () => { const b = $('srcReload'); b.disabled = true; b.textContent = '⏳ กำลังดึง…';
      await LMSRC.load(true); render(); toast(Object.keys(LMSRC.err).length ? 'ดึงได้บางส่วน' : 'ดึงข้อมูลแล้ว'); };
    v.querySelectorAll('[data-go]').forEach(e => e.onclick = () => go(e.dataset.go));
    const c = CAT[cur];
    if (c) {
      $('itAdd').onclick = () => form('เพิ่ม — ' + c.n, c.f, { as_of: today() }, o => { o.id = uid(); D.items[c.id].push(o); save(); render(); toast('เพิ่มแล้ว'); });
      v.querySelectorAll('[data-ie]').forEach(b => b.onclick = () => { const x = D.items[c.id].find(i => i.id === b.dataset.ie);
        form('แก้ไข — ' + c.n, c.f, x, o => { Object.assign(x, o); save(); render(); toast('บันทึกแล้ว'); }); });
      v.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => { const x = D.items[c.id].find(i => i.id === b.dataset.id);
        if (!(await wmConfirm('ลบ "' + (x.name || '') + '" ?'))) return; D.items[c.id] = D.items[c.id].filter(i => i !== x); save(); render(); toast('ลบแล้ว'); });
    }
    if (cur === 'steps') {
      v.querySelectorAll('[data-st]').forEach(cb => cb.onchange = () => { const s = D.steps.find(i => i.id === cb.dataset.st); s.done = cb.checked ? today() : ''; save(); render(); });
      v.querySelectorAll('[data-ste]').forEach(b => b.onclick = e => { e.preventDefault(); const s = D.steps.find(i => i.id === b.dataset.ste);
        form('แก้ไขขั้นตอน', ['text'], s, o => { s.text = o.text || s.text; save(); render(); }); });
      v.querySelectorAll('[data-std]').forEach(b => b.onclick = async e => { e.preventDefault();
        if (!(await wmConfirm('ลบขั้นตอนนี้?'))) return; D.steps = D.steps.filter(i => i.id !== b.dataset.std); save(); render(); });
      $('stAdd').onclick = () => form('เพิ่มขั้นตอน', ['text'], {}, o => { if (o.text) { D.steps.push({ id: uid(), text: o.text, done: '' }); save(); render(); } });
      $('stReset').onclick = async () => { if (!(await wmConfirm('คืนค่าเริ่มต้น (ขั้นตอนที่แก้เองจะหายหมด)?'))) return;
        D.steps = DEFAULT_STEPS.map(t => ({ id: uid(), text: t, done: '' })); save(); render(); };
    }
    if (cur === 'backup') {
      $('bkExp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' }));
        a.download = 'LegacyMan_backup_' + today() + '.json'; a.click(); };
      $('bkImp').onclick = () => $('bkFile').click();
      $('bkFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch (x) { alert('ไฟล์ไม่ถูกต้อง'); return; }
        if (!j || !j.items) { alert('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ LegacyMan'); return; }
        if (!(await wmConfirm('นำเข้าแล้วข้อมูลในเครื่องนี้จะถูกแทนที่ทั้งหมด ดำเนินต่อ?', { danger: true, ok: '⬆️ นำเข้า' }))) return;
        localStorage.setItem(KEY, JSON.stringify(j)); D = load(); render(); toast('นำเข้าแล้ว'); };
    }
  }

  render();
  // Nov 23 2026: always pull fresh on open/refresh + status chip (bottom-right, same as WealthMan)
  function chip(t, bad) { let c = $('lm-chip'); if (!c) { c = document.createElement('div'); c.id = 'lm-chip';
      c.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:9999;font-size:11px;padding:3px 10px;border-radius:999px;background:var(--surface);border:1px solid #ccc;box-shadow:0 1px 4px rgba(0,0,0,.15);cursor:pointer';
      c.title = 'คลิก = ดึงข้อมูลใหม่'; c.onclick = pull; document.body.appendChild(c); }
    c.textContent = t; c.style.color = bad ? '#dc2626' : (t.indexOf('⏳') === 0 ? '#92400e' : '#16a34a'); }
  function pull() { if (!window.LMSRC || !window.LM_SOURCES) { chip('⚠ ไม่พบ config-sources.js', 1); return; }
    chip('⏳ กำลังดึงข้อมูล…');
    LMSRC.load(true).then(() => { render(); const e = Object.keys(LMSRC.err); const t = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      chip(e.length ? '⚠ ดึงไม่ได้: ' + e.join(', ') : '✓ อัปเดตแล้ว ' + t, e.length); }).catch(x => chip('⚠ ' + x.message, 1)); }
  pull();
})();
