// Den ENESTE fil på telefonen, der ved, hvordan man taler med serveren. Skiftes udbyder, skiftes denne.
(function () {
'use strict';
var SKY = 'https://investorspillet.nirz1960.workers.dev';   // spilserveren hos Cloudflare
var lokal = location.hostname === '127.0.0.1';
var BASIS = lokal ? (localStorage.getItem('investor:server') || 'http://127.0.0.1:8787') : SKY;

var f = null;   // den åbne forbindelse
var PAUSER = [1000, 2000, 5000, 10000, 30000], forsoeg = 0, naeste = 0;   // længere pauser, hvis serveren ikke svarer

function post(sti, krop) {
  var stop = new AbortController(), ur = setTimeout(function () { stop.abort(); }, 8000);
  return fetch(BASIS + sti, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(krop), signal: stop.signal, cache: 'no-store' })
    .then(function (r) { return r.json(); }).finally(function () { clearTimeout(ur); });
}

function luk() {
  if (!f) return;
  var g = f; f = null;
  clearInterval(g.puls);
  setTimeout(function () { try { g.ws.close(); } catch (e) { /* lukket */ } }, 300);   // lad en sidste besked komme afsted
}
function fejlet(g) {
  if (f !== g) return;
  naeste = Date.now() + PAUSER[Math.min(forsoeg++, PAUSER.length - 1)];
  g.venter.forEach(function (v) { v.nej(); });
  g.afbrudt();
  f = null; clearInterval(g.puls);
  try { g.ws.close(); } catch (e) { /* lukket */ }
}
function aabn(m) {
  var g = f = { id: m.kode + m.token, visning: null, fatal: null, sidst: Date.now(), venter: new Map(), forste: [] };
  g.afbrudt = function () { g.forste.splice(0).forEach(function (v) { v.nej(); }); };
  g.ws = new WebSocket(BASIS.replace(/^http/, 'ws') + '/rum/' + encodeURIComponent(m.kode));
  g.ws.onopen = function () { g.ws.send(JSON.stringify({ t: 'hej', token: m.token })); };
  g.ws.onmessage = function (e) {
    var x = JSON.parse(e.data);
    g.sidst = Date.now(); forsoeg = 0; naeste = 0;
    if (x.t === 'fejl') { g.fatal = { fejl: x.fejl, status: x.status }; g.forste.splice(0).forEach(function (v) { v.ja(g.fatal); }); return; }
    if (x.t === 'chat') { if (window.FORBINDELSE.paaChat) window.FORBINDELSE.paaChat(m.token, x); return; }
    if (x.t === 'chatsvar') { var c = g.venter.get('chat ' + x.cid); if (c) { g.venter.delete('chat ' + x.cid); c.ja(x); } return; }
    if (x.t === 'liv') { if (g.visning && g.visning.v === x.v) g.visning.deltagere = x.deltagere; return; }
    if (x.visning && (!g.visning || x.visning.v >= g.visning.v)) g.visning = x.visning;
    if (x.t === 'svar') { var v = g.venter.get(x.aid); if (v) { g.venter.delete(x.aid); v.ja({ besked: x.besked, visning: x.visning }); } }
    if (g.visning) g.forste.splice(0).forEach(function (w) { w.ja(g.visning); });
  };
  g.ws.onclose = function () { if (!g.fatal) fejlet(g); };
  g.puls = setInterval(function () {
    if (Date.now() - g.sidst > 12000) return fejlet(g);
    if (g.ws.readyState === 1 && g.visning) g.ws.send(JSON.stringify({ t: 'se', v: g.visning.v }));
  }, 5000);
  return g;
}
function sikre(m) {
  if (f && f.id !== m.kode + m.token) luk();
  if (!f && Date.now() >= naeste) aabn(m);
  return f;
}

window.FORBINDELSE = {
  klar: !!BASIS,   // uden serveradresse skjules knappen til flere telefoner
  opret: function (x) { return post('/api/opret', x); },
  deltag: function (kode, navn) { return post('/api/deltag', { kode: kode, navn: navn }); },
  // Det nyeste, serveren har sendt. Afvises, når der ikke er forbindelse.
  tilstand: function (m) {
    var g = sikre(m);
    if (!g) return Promise.reject(new Error('ingen forbindelse'));
    if (g.fatal) { var x = g.fatal; luk(); return Promise.resolve(x); }
    if (!navigator.onLine) { fejlet(g); return Promise.reject(new Error('intet net')); }
    if (g.visning) return Promise.resolve(JSON.parse(JSON.stringify(g.visning)));
    return new Promise(function (ja, nej) { g.forste.push({ ja: ja, nej: nej }); });
  },
  handling: function (m, h) {
    var g = sikre(m);
    if (!g || g.ws.readyState !== 1 || !g.visning || !navigator.onLine) return Promise.reject(new Error('ingen forbindelse'));
    return new Promise(function (ja, nej) {
      var ur = setTimeout(function () { g.venter.delete(h.aid); nej(new Error('intet svar')); }, 5000);
      g.venter.set(h.aid, { ja: function (x) { clearTimeout(ur); ja(x); }, nej: function () { clearTimeout(ur); nej(new Error('afbrudt')); } });
      g.ws.send(JSON.stringify({ t: 'h', h: h }));
    });
  },
  // Send en chatbesked. Svaret er {fejl: null} eller {fejl: 'tekst'}.
  chat: function (m, cid, tekst) {
    var g = sikre(m);
    if (!g || g.ws.readyState !== 1 || !g.visning || !navigator.onLine) return Promise.reject(new Error('ingen forbindelse'));
    return new Promise(function (ja, nej) {
      var noegle = 'chat ' + cid, ur = setTimeout(function () { g.venter.delete(noegle); nej(new Error('intet svar')); }, 5000);
      g.venter.set(noegle, { ja: function (x) { clearTimeout(ur); ja(x); }, nej: function () { clearTimeout(ur); nej(new Error('afbrudt')); } });
      g.ws.send(JSON.stringify({ t: 'chat', cid: cid, tekst: tekst }));
    });
  },
  vaagn: function () { forsoeg = 0; naeste = 0; if (f && f.ws.readyState === 1 && f.visning) f.ws.send(JSON.stringify({ t: 'se', v: f.visning.v })); },
  luk: luk
};
})();
