// Public file: no secrets. Identity, price and payment result all come from the server.
(() => {
  const API = window.SR_TEST_API || 'https://sithru-licence-sandbox.myytadz.workers.dev';
  const $ = id => document.getElementById(id), say = s => { $('msg').textContent = s; };
  const store = { get: k => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} }, del: k => { try { sessionStorage.removeItem(k); } catch {} } };
  const post = (path, data) => fetch(API + path, { method: 'POST', body: new URLSearchParams({ token: store.get('t'), ...data }) });
  const b64u = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const day = s => new Date(s * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
  const TEXT = { created: 'PayHere තහවුරු කිරීම තවම ලැබී නැහැ. ටිකකින් නැවත බලන්න.', pending: 'ගෙවීම pending.', cancelled: 'ගෙවීම cancel වුණා.', failed: 'ගෙවීම අසාර්ථකයි.',
    chargeback: 'ගෙවීම ආපසු හරවා ඇත (chargeback).', expired: 'මේ order එක කල් ඉකුත් වුණා.', paid: 'Sandbox ගෙවීම server එකෙන් තහවුරු වුණා.' };
  const q = new URLSearchParams(location.search), order = q.get('o') || '';
  let plan = '', busy = false, tries = 0, timer = 0;

  const showLic = l => { $('lic').textContent = l && l.active ? `Test licence: ${day(l.expires_at)} දක්වා. TEST app එක වසා නැවත open කරන්න (licence එක එවිට update වේ).` : ''; };
  const signedOut = () => { store.del('t'); $('in').hidden = false; for (const i of ['plans', 'again', 'retry', 'dl', 'out']) $(i).hidden = true; $('who').textContent = ''; };

  async function signIn() {
    const v = b64u(crypto.getRandomValues(new Uint8Array(32)));
    store.set('v', v); store.set('o', order);
    location.assign(API + '/web/start?c=' + b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  }
  async function finishSignIn() {
    const code = new URLSearchParams(location.hash.slice(1)).get('code');
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.search);
    const d = await (await post('/web/session', { code, verifier: store.get('v') })).json();
    store.del('v');
    if (d.token) store.set('t', d.token); else say('Sign-in අසාර්ථකයි. නැවත උත්සාහ කරන්න.');
    const back = store.get('o'); store.del('o');
    if (d.token && back && !order) location.replace(location.pathname + '?o=' + encodeURIComponent(back));
  }
  async function pay(code) {
    if (busy) return; busy = true; say('Order එක හදනවා…');
    try {
      const r = await post('/pay/checkout', { plan: code }), d = await r.json();
      if (r.status === 401) { signedOut(); return say('නැවත sign in වෙන්න.'); }
      if (!d.fields || d.action !== 'https://sandbox.payhere.lk/pay/checkout') return say('Order එක හදන්න බැරි වුණා: ' + (d.error || 'error'));
      const form = document.createElement('form'); form.method = 'post'; form.action = d.action;
      for (const [k, v] of Object.entries(d.fields)) form.append(Object.assign(document.createElement('input'), { type: 'hidden', name: k, value: v }));
      document.body.append(form); form.submit();
    } catch { say('Test server එකට සම්බන්ධ විය නොහැකියි.'); } finally { busy = false; }
  }
  // back from PayHere: only the server's record counts, never the address bar
  async function check() {
    clearTimeout(timer);
    try {
      const r = await post('/pay/status', { order }), d = await r.json();
      if (r.status === 401) { signedOut(); return say('තත්ත්වය බලන්න sign in වෙන්න.'); }
      if (!d.status) return say('මේ ගිණුමට අයිති order එකක් හමු වුණේ නැහැ.');
      plan = d.plan;
      let t = TEXT[d.status] || d.status;
      if (q.get('cancel') && d.status === 'created') t = 'ඔයා checkout එකෙන් ආපසු ආවා. ගෙවීමක් තහවුරු වී නැහැ.';
      say(t); showLic(d.licence);
      $('again').hidden = !['created', 'pending', 'failed', 'cancelled'].includes(d.status);
      $('retry').hidden = !(['failed', 'cancelled', 'expired'].includes(d.status) || (q.get('cancel') && d.status === 'created'));
      $('dl').hidden = !(d.verified && d.licence.active);
      if (['created', 'pending'].includes(d.status) && !q.get('cancel') && ++tries < 10) timer = setTimeout(check, 3000);
    } catch { say('Test server එකට සම්බන්ධ විය නොහැකියි.'); $('again').hidden = false; }
  }
  async function start() {
    await finishSignIn();
    if (!store.get('t')) { signedOut(); if (order) say('තත්ත්වය බලන්න sign in වෙන්න.'); return; }
    const r = await post('/pay/me', {});
    if (r.status === 401) return signedOut();
    const d = await r.json();
    $('in').hidden = true; $('out').hidden = false; $('who').textContent = d.email; $('plans').hidden = false; $('plans').textContent = '';
    for (const p of d.plans) {
      const b = Object.assign(document.createElement('button'), { textContent: `${p.months} month — LKR ${Number(p.price).toLocaleString('en-US')}` });
      b.addEventListener('click', () => pay(p.code)); $('plans').append(b);
    }
    showLic(d.licence);
    if (order) await check();
  }
  $('in').addEventListener('click', signIn);
  $('out').addEventListener('click', () => { signedOut(); say(''); $('lic').textContent = ''; });
  $('again').addEventListener('click', () => { tries = 0; check(); });
  $('retry').addEventListener('click', () => pay(plan)); // always a fresh order; the old one can never be charged twice by this page
  for (const b of document.querySelectorAll('[data-os]')) b.addEventListener('click', async () => {
    const r = await post('/pay/download', { order, platform: b.dataset.os });
    if (!r.ok) return say(r.status === 503 ? 'මේ platform එකේ TEST package එක තවම server එකේ නැහැ.' : 'Download කළ නොහැකියි.');
    const name = (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/);
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: name ? name[1] : 'SithRu-sandbox-file' });
    document.body.append(a); a.click(); a.remove();
  });
  start().catch(() => say('Test server එකට සම්බන්ධ විය නොහැකියි.'));
})();
