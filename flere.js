// Flere telefoner: venteværelse, synkronisering og knapper. Tegningen genbruges fra app.js.
window.FLERE = function (app) {
'use strict';
if (!/^https?:$/.test(location.protocol) || !window.FORBINDELSE.klar) return null;    // kræver en server
var R = window.REGLER, F = window.FORBINDELSE, h = app.h, knap = app.knap;
var NOEGLE = 'investor:flere';
var tilstand = null;   // null = slukket, 'menu', eller 'spil'
var mig = null;        // {kode, token, navn, setAvis, setKort, setSlut}
var v = null;          // seneste svar fra serveren
var form = { navn: '', kode: (new URLSearchParams(location.search).get('kode') || '').toUpperCase().slice(0, 6), runder: R.standardRunder, ai: '', fejl: '' };
var optaget = false, offline = false, ur = null, sidsteAftryk = '', slutBesked = '';

var chat = window.CHAT(function (cid, tekst) { return mig ? F.chat(mig, cid, tekst) : Promise.reject(new Error('intet spil')); });
F.paaChat = function (token, x) { if (mig && mig.token === token && tilstand === 'spil') chat.modtag(token, x); };

function laes(lager) { try { return JSON.parse(lager.getItem(NOEGLE)); } catch (e) { return null; } }
function husk() {
  try { if (mig) { sessionStorage.setItem(NOEGLE, JSON.stringify(mig)); localStorage.setItem(NOEGLE, JSON.stringify(mig)); } else { sessionStorage.removeItem(NOEGLE); } } catch (e) { /* privat fane: virker, til fanen lukkes */ }
}
function glem() { var m = mig; mig = v = null; husk(); try { var l = laes(localStorage); if (l && m && l.token === m.token) localStorage.removeItem(NOEGLE); } catch (e) { /* intet */ } clearTimeout(ur); F.luk(); chat.skjul(); }
function ingenForbindelse() {
  return !navigator.onLine ? 'Ingen forbindelse til nettet.' : 'Serveren svarer ikke. Det kan være, at dagens gratisgrænse er nået (den nulstilles kl. 01, om sommeren kl. 02). Spil på én skærm virker stadig.';
}

function jeg() { return v.deltagere[v.mig]; }
// Byg det "spil", app.js tegner, ud fra serverens svar.
function opdater() {
  var s = null;
  if (v && v.spil) {
    s = JSON.parse(JSON.stringify(v.spil));
    s.nuSpiller = v.mig;
    if (s.skaerm === 'avis' && mig.setAvis === s.runde) s.skaerm = 'handel';
    if (s.skaerm === 'slut' && !mig.setSlut) s.skaerm = 'slutkurs';
    s.haendelse = s.skaerm === 'handel' && mig.setKort !== s.runde ? v.kort : null;
  }
  app.saetSpil(s);
}

function modtag(svar) {
  offline = false;
  if (svar.fejl) { slutBesked = svar.fejl; glem(); tilstand = 'menu'; app.saetSpil(null); app.nulstil(); return; }
  if (!v || svar.v >= v.v) v = svar;      // et sent svar må ikke skrue tiden tilbage
}
function hent(straks) {
  clearTimeout(ur);
  if (!mig) return;
  var m = mig;
  var koer = function () {
    F.tilstand(m).then(function (svar) { if (mig === m && !optaget) { modtag(svar); tegn(true); } })
      .catch(function () { if (mig === m) { offline = true; tegn(true); } })
      .finally(function () { if (mig === m) ur = setTimeout(koer, 1000); });
  };
  ur = setTimeout(koer, straks ? 0 : 1000);
}
// Ved automatisk opdatering tegnes kun, når noget faktisk er ændret, og aldrig mens man skriver.
function tegn(automatisk) {
  if (v) opdater();
  var aftryk = JSON.stringify([offline, optaget, v && v.spil, v && v.deltagere, v && v.kort, slutBesked]);
  if (automatisk && (aftryk === sidsteAftryk || (document.activeElement && document.activeElement.tagName === 'INPUT' && document.getElementById('app').contains(document.activeElement)))) return;   // skrivning i chatten stopper ikke spillet
  sidsteAftryk = aftryk;
  app.tegnSide();
}

// Send ét ønske. Ved netfejl prøves samme nummer igen, så intet udføres to gange.
function send(h_) {
  if (optaget || !mig) return;
  var m = mig, forsoeg = 0;
  h_.aid = String(Math.random()).slice(2) + Date.now();
  if (v && v.spil) h_.runde = v.spil.runde;
  optaget = true; app.saetBesked(null);
  (function proev() {
    F.handling(m, h_).then(function (svar) {
      optaget = false;
      if (mig !== m) return;
      if (svar.fejl) modtag(svar);
      else { offline = false; if (svar.visning) modtag(svar.visning); app.saetBesked(svar.besked); }
      tegn();
    }).catch(function () {
      if (mig !== m) { optaget = false; return; }
      offline = true;
      if (++forsoeg < 8) { tegn(); setTimeout(proev, 1000); return; }
      optaget = false; app.saetBesked({ type: 'ned', tekst: 'Ingen forbindelse. Tjek din beholdning, før du prøver igen.' }); tegn();
    });
  })();
}

function begynd(svar, navn) {
  optaget = false;
  if (svar.fejl) { form.fejl = svar.fejl; app.tegnSide(); return; }
  mig = { kode: svar.kode, token: svar.token, navn: navn }; husk();
  form.fejl = slutBesked = ''; tilstand = 'spil'; app.nulstil();
  history.replaceState(null, '', location.pathname);
  hent(true); app.tegnSide();
}
function tilMenu(p) {
  if (optaget) return;
  if (!form.navn.trim()) { form.fejl = 'Skriv dit fornavn eller kælenavn.'; return; }
  if (p === 'deltag' && form.kode.trim().length !== 6) { form.fejl = 'Skriv koden på 6 tegn.'; return; }
  optaget = true; form.fejl = '';
  var navn = form.navn.trim();
  (p === 'deltag' ? F.deltag(form.kode.trim(), navn) : F.opret({ navn: navn, runder: form.runder, ai: form.ai || null }))
    .then(function (svar) { begynd(svar, navn); })
    .catch(function () { optaget = false; form.fejl = ingenForbindelse(); app.tegnSide(); });
}

function liste(medStatus) {
  return v.deltagere.map(function (d, i) {
    var status = d.forladt ? 'har forladt spillet' : d.vaek ? 'ikke forbundet' : medStatus ? (d.faerdig ? 'færdig ✓' : 'handler …') : 'klar';
    return '<div class="linje"><b>' + h(d.navn) + (i === v.mig ? ' (dig)' : '') + (d.vaert ? ' · vært' : '') + '</b><span class="' + (d.vaek ? 'ned' : '') + '">' + status + '</span></div>';
  }).join('');
}

// QR-koden tegnes her på telefonen; linket sendes ingen steder hen.
function qrKode(tekst) {
  var q = window.qrcode(0, 'M'); q.addData(tekst); q.make();
  return '<div class="qr">' + q.createSvgTag({ scalable: true, margin: 4, alt: 'QR-kode til at gå med i spillet' }) + '</div>';
}

var SIDER = {
  flerestart: function () {
    var gammel = laes(localStorage);
    var valg = function (handling, liste_, valgt) { return '<div class="raekke">' + liste_.map(function (x) { return knap(handling, x, x === valgt ? 'valgt' : '', x, 'aria-pressed="' + (x === valgt) + '"'); }).join('') + '</div>'; };
    return '<h1 class="titel">Hver sin telefon</h1>' +
      (slutBesked ? '<p class="fejl" role="alert">' + h(slutBesked) + '</p>' : '') +
      (gammel && gammel.kode ? knap('f_tilbage', 'Vend tilbage til spil ' + h(gammel.kode) + ' som ' + h(gammel.navn), 'stor') : '') +
      '<div class="panel"><h2>Dit fornavn eller kælenavn</h2><input data-f="navn" value="' + h(form.navn) + '" maxlength="20" autocomplete="off" aria-label="Dit navn"></div>' +
      (form.fejl ? '<p class="fejl" role="alert">' + h(form.fejl) + '</p>' : '') +
      '<div class="panel"><h2>Gå med i et spil</h2><input data-f="kode" value="' + h(form.kode) + '" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Kode, 6 tegn" aria-label="Spilkode">' + knap('f_deltag', 'GÅ MED', 'stor') + '</div>' +
      '<div class="panel"><h2>Eller opret et nyt</h2><p class="daempet">Antal runder</p>' + valg('f_runder', R.runder, form.runder) +
      '<p class="daempet">Computermodstander</p>' + [''].concat(Object.keys(R.ai)).map(function (k) {
        return knap('f_ai', (form.ai === k ? '◉ ' : '○ ') + h(k ? R.ai[k].navn : 'Ingen'), 'valgkort' + (form.ai === k ? ' valgt' : ''), k, 'aria-pressed="' + (form.ai === k) + '"');
      }).join('') + knap('f_opret', 'OPRET SPIL', 'stor') + '</div>' + knap('f_luk', 'Tilbage til spil på én skærm', 'stille');
  },
  lobby: function () {
    if (!v) return '<p class="midt">Forbinder …</p>' + knap('nytspil', 'Forlad spillet', 'stille');
    var link = location.origin + location.pathname + '?kode=' + v.kode;
    return '<h1 class="midt">Venteværelse</h1><div class="panel midt"><p>Kode</p><p class="kode">' + v.kode + '</p>' + qrKode(link) + '<p class="daempet">Skan med telefonens kamera, eller send linket.</p><p class="daempet link">' + h(link) + '</p>' + knap('f_kopier', 'Kopiér link') + '</div>' +
      '<div class="panel">' + liste() + (v.ai ? '<div class="linje"><b>' + h(R.ai[v.ai].navn) + '</b><span>computer</span></div>' : '') + '</div>' +
      '<p class="midt">' + v.runder + ' runder. 2-6 spillere.</p>' +
      (jeg().vaert ? knap('f_start', 'START SPILLET', 'stor', undefined, v.deltagere.length + (v.ai ? 1 : 0) < 2 ? 'disabled' : '') : '<p class="midt">Venter på, at værten starter.</p>') +
      knap('nytspil', 'Forlad spillet', 'stille');
  },
  venter: function () {
    return '<h1 class="midt">Du er færdig</h1><p class="midt">Venter på de andre i runde ' + v.spil.runde + '.</p><div class="panel">' + liste(true) + '</div>' +
      knap('f_fortryd', 'Jeg vil handle mere', 'stor') + tvingKnap() + knap('nytspil', 'Forlad spillet', 'stille');
  }
};
function tvingKnap() { return jeg().vaert && v.deltagere.some(function (d) { return !d.faerdig; }) ? knap('f_tving', 'Afslut runden nu (vært)', 'stille') : ''; }

var vilTvinge = false, vilForlade = false;
var HANDLINGER = {
  f_menu: function () { tilstand = 'menu'; app.nulstil(); },
  f_luk: function () { tilstand = null; form.fejl = slutBesked = ''; app.genskabLokalt(); },
  f_runder: function (x) { form.runder = +x; },
  f_ai: function (x) { form.ai = x; },
  f_opret: function () { tilMenu('opret'); },
  f_deltag: function () { tilMenu('deltag'); },
  f_tilbage: function () { mig = laes(localStorage); husk(); tilstand = 'spil'; slutBesked = ''; app.nulstil(); hent(true); },
  f_kopier: function () { if (navigator.clipboard) navigator.clipboard.writeText(location.origin + location.pathname + '?kode=' + v.kode).catch(function () {}); },
  f_start: function () { send({ type: 'start' }); },
  f_fortryd: function () { send({ type: 'fortryd' }); },
  f_tving: function () { vilTvinge = true; }
};

var net = {
  aktiv: function () { return tilstand !== null; },
  erVaert: function () { return !!v && jeg().vaert; },
  SIDER: SIDER,
  side: function (s) {
    if (tilstand === 'menu') return 'flerestart';
    if (!s) return 'lobby';
    if (s.skaerm === 'handel' && jeg().faerdig) return 'venter';
    return s.skaerm;
  },
  // Lægges omkring hver side under et fælles spil.
  pynt: function (side, html) {
    if (tilstand !== 'spil' || !v) return html;
    var top = offline ? '<p class="fejl" role="status">' + ingenForbindelse() + ' Prøver igen …</p>' : '';
    if (side === 'avis' || side === 'handel') {
      var f = v.deltagere.filter(function (d) { return d.faerdig; }).length;
      top += '<p class="daempet midt">Spil ' + v.kode + ' · ' + f + ' af ' + v.deltagere.length + ' er færdige</p>';
    }
    return top + html + (side === 'handel' || side === 'avis' ? tvingKnap() : '');
  },
  lag: function (type) {
    if (vilTvinge) return '<div class="boks" role="dialog" aria-modal="true"><h2>Afslut runden nu?</h2><p>Disse er ikke færdige: ' + h(v.deltagere.filter(function (d) { return !d.faerdig; }).map(function (d) { return d.navn; }).join(', ')) + '</p>' + knap('f_tvingja', 'Ja, afslut runden', 'stor fare') + knap('f_nej', 'Nej, vent', 'stor') + '</div>';
    if (type === 'bekraeft') return '<div class="boks" role="dialog" aria-modal="true"><h2>Forlad spillet?</h2><p>Du kan ikke komme ind igen. De andre kan spille videre.</p>' + knap('ja', 'Ja, forlad', 'stor fare') + knap('nej', 'Nej, bliv', 'stor') + '</div>';
    return null;
  },
  // Returnerer true, når knappen er håndteret her i stedet for i app.js.
  haandter: function (navn, x) {
    if (HANDLINGER[navn]) { HANDLINGER[navn](x); app.tegnSide(); return true; }
    if (navn === 'f_tvingja') { vilTvinge = false; send({ type: 'tving' }); app.tegnSide(); return true; }
    if (navn === 'f_nej') { vilTvinge = false; app.tegnSide(); return true; }
    if (tilstand !== 'spil') return false;
    var s = app.spil();
    if (navn === 'tilhandel') { mig.setAvis = s.runde; husk(); app.nulstil(); tegn(); }
    else if (navn === 'okhaendelse') { mig.setKort = s.runde; husk(); tegn(); }
    else if (navn === 'resultat') { mig.setSlut = true; husk(); tegn(); }
    else if (navn === 'koeb' || navn === 'saelg') {
      var t = app.antal();
      if (!/^\s*\d+\s*$/.test(t) || +t < 1) { app.saetBesked({ type: 'ned', tekst: 'Skriv et helt antal, mindst 1' }); app.tegnSide(); }
      else send({ type: navn, navn: app.valgt(), antal: +t });
    }
    else if (navn === 'koebmax' || navn === 'saelgalle') send({ type: navn, navn: app.valgt() });
    else if (navn === 'laan' || navn === 'afdrag') send({ type: navn });
    else if (navn === 'faerdig') { app.nulstil(); send({ type: 'faerdig' }); }
    else if (navn === 'naeste') { app.nulstil(); send({ type: 'naeste' }); }
    else if (navn === 'ja' || navn === 'spiligen') {
      if (mig) F.handling(mig, { type: 'forlad', aid: 'forlad' + Date.now(), runde: s && s.runde }).catch(function () {});
      vilForlade = false; glem(); tilstand = 'menu'; app.lukLag(); app.saetSpil(null); app.nulstil(); app.tegnSide();
    }
    else return false;
    return true;
  },
  skriv: function (felt, vaerdi) { form[felt] = felt === 'kode' ? vaerdi.toUpperCase() : vaerdi; },
  genoptag: function () {
    var m = laes(sessionStorage);
    if (m && m.kode) { mig = m; tilstand = 'spil'; hent(true); }
    else if (form.kode) tilstand = 'menu';
  }
};
// Når skærmen låses op, eller nettet kommer igen, hentes straks.
document.addEventListener('visibilitychange', function () { if (!document.hidden && tilstand === 'spil') { F.vaagn(); hent(true); } });
window.addEventListener('online', function () { if (tilstand === 'spil') { F.vaagn(); hent(true); } });
return net;
};
