// Public file: no secrets. Identity, price, plan and payment result all come from the server. No card data here, ever.
(() => {
  // fixed here on purpose: nothing on the page or in the address can point this at another server or gateway
  const API = 'https://sithru-licence-sandbox.myytadz.workers.dev', GATE = 'https://sandbox.payhere.lk/pay/checkout';
  const OPEN = document.querySelector('meta[name=sr-checkout]')?.content === 'on';   // anything else keeps checkout closed
  const $ = id => document.getElementById(id);
  const box = s => ({ get: k => { try { return s().getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { s().setItem(k, v); } catch {} }, del: k => { try { s().removeItem(k); } catch {} } });
  const tab = box(() => sessionStorage), keep = box(() => localStorage);
  let lang = keep.get('sr-lang') === 'en' ? 'en' : 'si';
  const T = (si, en) => lang === 'si' ? si : en;
  const post = (path, data) => fetch(API + path, { method: 'POST', body: new URLSearchParams({ token: tab.get('t'), ...data }) });
  const b64u = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
  const day = s => new Date(s * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
  const lkr = n => 'LKR ' + Number(n).toLocaleString('en-US');
  const STATUS = {
    created: ['PayHere තහවුරු කිරීම තවම ලැබී නැහැ. නැවත ගෙවන්න එපා; ටිකකින් බලන්න.', 'PayHere has not confirmed yet. Do not pay again; check shortly.'],
    pending: ['ගෙවීම pending. තහවුරු වනතුරු නැවත ගෙවන්න එපා.', 'Payment is pending. Do not pay again until it is confirmed.'],
    cancelled: ['ගෙවීම cancel වුණා.', 'Payment was cancelled.'], failed: ['ගෙවීම අසාර්ථකයි.', 'Payment failed.'],
    chargeback: ['ගෙවීම ආපසු හරවා ඇත (chargeback).', 'Payment was reversed (chargeback).'], expired: ['මේ order එක කල් ඉකුත් වුණා.', 'This order has expired.'],
    paid: ['ගෙවීම server එකෙන් තහවුරු වුණා (TEST).', 'Payment verified by the server (TEST).'],
    back: ['ඔයා checkout එකෙන් ආපසු ආවා. ගෙවීමක් තහවුරු වී නැහැ.', 'You left the checkout. No payment was confirmed.'],
    offline: ['Server එකට සම්බන්ධ විය නොහැකියි. Internet බලලා නැවත උත්සාහ කරන්න.', 'Cannot reach the server. Check your internet and try again.'],
    again: ['නැවත sign in වෙන්න.', 'Please sign in again.'], signin: ['තත්ත්වය බලන්න sign in වෙන්න.', 'Sign in to see the status.'],
    order: ['Order එක හදනවා…', 'Creating the order…'], nopay: ['Order එක හදන්න බැරි වුණා.', 'The order could not be created.'],
    nofile: ['මේ platform එකේ TEST package එක තවම server එකේ නැහැ.', 'The TEST package for this platform is not on the server yet.'],
    nodl: ['Download කළ නොහැකියි.', 'Download is not available.'], badin: ['Sign-in අසාර්ථකයි. නැවත උත්සාහ කරන්න.', 'Sign-in failed. Please try again.'],
    wrong: ['මේ ගිණුමට අයිති order එකක් හමු වුණේ නැහැ.', 'No order was found for this account.'],
  };
  const q = new URLSearchParams(location.search), order = q.get('o') || '';
  let said = '', me = null, plan = '', waiting = false, busy = false, tries = 0, timer = 0, receipts = [];
  const say = k => { said = k; $('msg').textContent = k ? T(...STATUS[k]) : ''; };

  const PLAN = c => ({ monthly: T('මාස 1', '1 month'), six_months: T('මාස 6', '6 months'), annual: T('අවුරුදු 1', '1 year') })[c] || c;
  function draw() {                                   // everything on screen comes from the last server answer
    $('closed').hidden = OPEN;
    if (!OPEN) { for (const i of ['in', 'out', 'plans', 'active', 'rc', 'again', 'retry', 'dl']) $(i).hidden = true; return; }
    const inn = !!me;
    $('in').hidden = inn; $('out').hidden = !inn; $('plans').hidden = !inn; $('who').textContent = inn ? me.email : '';
    const l = inn && me.licence; $('active').hidden = !l || !(l.active || l.revoked || l.trial_expires_at);
    if (l) $('active').textContent = l.revoked ? T('මේ ගිණුමේ licence එක අත්හිටුවා ඇත. WhatsApp එකෙන් කතා කරන්න.', 'This account is suspended. Please message us.')
      : l.active ? T(`Premium active: ${day(l.expires_at)} දක්වා · computer ${l.max_devices}. (අන්තිමට ගත්තේ: ${PLAN(l.plan)}) නැවත ගත්තොත් ඉතුරු දිනවලට එකතු වේ.`, `Premium active until ${day(l.expires_at)} · ${l.max_devices} computer. (Last purchase: ${PLAN(l.plan)}) Buying again adds to the remaining time.`)
      : l.trial_expires_at ? T(`Trial: ${day(l.trial_expires_at)} දක්වා. Active Premium plan එකක් නැහැ.`, `Trial until ${day(l.trial_expires_at)}. No active Premium plan.`) : '';
    $('plans').textContent = '';
    if (inn) for (const p of me.plans) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.plan = p.code; b.disabled = busy || waiting || !!(l && l.revoked);
      b.textContent = `${l && l.active ? T('දිගු කරන්න', 'Renew') : T('ගන්න', 'Buy')}: ${T(`මාස ${p.months}`, `${p.months} month${p.months > 1 ? 's' : ''}`)} — ${lkr(p.price)}`;
      b.addEventListener('click', () => pay(p.code)); $('plans').append(b);
    }
    $('rc').hidden = !inn || !receipts.length; $('rows').textContent = '';
    for (const r of inn ? receipts : []) {
      const tr = $('rows').insertRow();
      for (const v of [r.receipt, day(r.paid_at), lkr(r.amount), r.reversed ? T('ආපසු හැරවූ', 'reversed') : T(`${day(r.licence_until)} දක්වා`, `until ${day(r.licence_until)}`)]) tr.insertCell().textContent = v;
    }
  }
  function setLang(v) {
    lang = v; keep.set('sr-lang', v); document.documentElement.dataset.lang = v; document.documentElement.lang = v;
    for (const b of document.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', String(b.dataset.set === v));
    say(said); draw();
  }
  const signedOut = () => { tab.del('t'); me = null; waiting = false; receipts = []; for (const i of ['again', 'retry', 'dl']) $(i).hidden = true; draw(); };
  async function refresh() {
    const r = await post('/pay/me', {});
    if (r.status === 401) return signedOut();
    me = await r.json();
    receipts = (await (await post('/pay/receipts', {})).json().catch(() => ({}))).receipts || [];   // an older sandbox Worker has no receipts
    draw();
  }
  async function signIn() {
    const v = random(); tab.set('v', v); tab.set('o', order);
    location.assign(API + '/web/start?c=' + b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  }
  async function finishSignIn() {
    const code = new URLSearchParams(location.hash.slice(1)).get('code');
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.search);
    const d = await (await post('/web/session', { code, verifier: tab.get('v') })).json();
    tab.del('v');
    if (d.token) tab.set('t', d.token); else say('badin');
    const back = tab.get('o'); tab.del('o');
    if (d.token && back && !order) location.replace(location.pathname + '?o=' + encodeURIComponent(back));
  }
  // one key per purchase attempt: double clicks, reloads and second tabs reuse it, so the server returns the same order
  const keyName = code => `sr-key|${me.email}|${code}`;
  async function pay(code, fresh) {
    if (!OPEN || busy) return; busy = true; draw(); say('order');
    let leaving = false;
    try {
      if (fresh) keep.del(keyName(code));
      for (let i = 0; i < 2; i++) {
        let key = keep.get(keyName(code)); if (!key) { key = random(); keep.set(keyName(code), key); }
        const r = await post('/pay/checkout', { plan: code, key }), d = await r.json();
        if (r.status === 401) { signedOut(); return say('again'); }
        if (d.error === 'payment_pending') return say('pending');
        if (d.error === 'order_closed') { keep.del(keyName(code)); continue; }   // that attempt already finished: start a new one
        if (!d.fields || d.action !== GATE) return say('nopay');
        const form = document.createElement('form'); form.method = 'post'; form.action = d.action;
        for (const [k, v] of Object.entries(d.fields)) form.append(Object.assign(document.createElement('input'), { type: 'hidden', name: k, value: v }));
        document.body.append(form); leaving = true; form.submit(); return;
      }
      say('nopay');
    } catch { say('offline'); } finally { if (!leaving) { busy = false; draw(); } }
  }
  // back from PayHere: only the server's record counts, never the address bar
  async function check() {
    clearTimeout(timer);
    try {
      const r = await post('/pay/status', { order }), d = await r.json();
      if (r.status === 401) { signedOut(); return say('signin'); }
      if (!d.status) return say('wrong');
      plan = d.plan;
      waiting = ['created', 'pending'].includes(d.status) && !q.get('cancel');   // no second payment while one may still be confirming
      const left = q.get('cancel') && d.status === 'created';
      $('again').hidden = !['created', 'pending', 'failed', 'cancelled'].includes(d.status);
      $('retry').hidden = !(['failed', 'cancelled', 'expired'].includes(d.status) || left);
      $('dl').hidden = !(d.verified && d.licence.active);
      if (left || !['created', 'pending'].includes(d.status)) keep.del(keyName(d.plan));
      await refresh();   // buttons and message change together
      if (!me) return say('signin');
      say(left ? 'back' : STATUS[d.status] ? d.status : 'nopay');
      if (['created', 'pending'].includes(d.status) && !q.get('cancel') && ++tries < 10) timer = setTimeout(check, 3000);
    } catch { say('offline'); $('again').hidden = false; }
  }
  async function start() {
    await finishSignIn();
    if (!tab.get('t')) { signedOut(); if (order) say('signin'); return; }
    await refresh();
    if (me && order) await check();
  }
  for (const b of document.querySelectorAll('[data-set]')) b.addEventListener('click', () => setLang(b.dataset.set));
  $('in').addEventListener('click', signIn);
  $('out').addEventListener('click', () => { signedOut(); say(''); });
  $('again').addEventListener('click', () => { tries = 0; check(); });
  $('retry').addEventListener('click', () => pay(plan, true));
  addEventListener('pageshow', e => { if (e.persisted) { busy = false; draw(); } });   // Back button from the gateway
  for (const b of document.querySelectorAll('[data-os]')) b.addEventListener('click', async () => {
    const r = await post('/pay/download', { order, platform: b.dataset.os });
    if (!r.ok) return say(r.status === 503 ? 'nofile' : 'nodl');
    const name = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/);
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: name ? name[1] : 'SithRu-sandbox-file' });
    document.body.append(a); a.click(); a.remove();
  });
  setLang(lang);
  if (OPEN) start().catch(() => say('offline'));
})();
