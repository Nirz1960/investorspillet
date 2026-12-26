// Skærmbilleder. Regler og udregning ligger i regler.js og beregn.js.
(function () {
'use strict';
var R = window.REGLER, B = window.BEREGN;
var VERSION = '0.4';
var NOEGLE = 'investor:spil';
var app = document.getElementById('app'), lag = document.getElementById('lag'), advarsel = document.getElementById('advarsel');
var FARVER = ['#9d91ff', '#4ade80', '#fbbf24', '#f87171', '#38bdf8', '#f472b6', '#e5e7eb'];

var s = null;                       // det igangværende spil
var opsaet = { antal: 1, runder: R.standardRunder, ai: R.standardAi, navne: ['', '', '', ''], fejl: '' };
var valgt = null, antal = '1', besked = null, lagType = null, sidsteSide = '';
var net = null;                     // flere telefoner (flere.js)
function paaNet() { return !!net && net.aktiv(); }

function gem() {
  if (paaNet()) return;
  try { if (s) localStorage.setItem(NOEGLE, JSON.stringify(s)); else localStorage.removeItem(NOEGLE); }
  catch (e) { vis('Spillet kan ikke gemmes på denne enhed (måske privat fane). Luk ikke siden, før I er færdige.'); }
}
function vis(t) { advarsel.textContent = t; advarsel.hidden = false; }
function hent() {
  try {
    var t = localStorage.getItem(NOEGLE);
    if (!t) return null;
    var x = JSON.parse(t);
    if (!x.spillere || !x.aktiver || x.aktiver.length !== R.aktiver.length || !x.skaerm) throw new Error('ukendt format');
    return x;
  } catch (e) { vis('Et gemt spil kunne ikke læses. Start et nyt spil.'); return null; }
}

function h(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function kr(v) { return Math.round(v).toLocaleString('da-DK') + ' kr'; }
function kurs(v) { return v.toLocaleString('da-DK', { maximumFractionDigits: 2 }); }
function pct(v, d) { return (v >= 0 ? '+' : '') + v.toLocaleString('da-DK', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%'; }
function tegn(v) { return (v >= 0 ? '+' : '') + kr(v); }
function farve(v) { return v >= 0 ? 'op' : 'ned'; }
function knap(handling, tekst, klasse, v, ekstra) {
  return '<button type="button" data-h="' + handling + '"' + (v !== undefined ? ' data-v="' + h(v) + '"' : '') + ' class="' + (klasse || '') + '" ' + (ekstra || '') + '>' + tekst + '</button>';
}

function graf(serier, hoejde) {
  var alle = [].concat.apply([], serier.map(function (x) { return x.v; }));
  var lo = Math.min.apply(null, alle), hi = Math.max.apply(null, alle), r = hi - lo || 1;
  return '<svg viewBox="0 0 100 ' + hoejde + '" preserveAspectRatio="none" role="img" aria-label="Kursgraf" style="height:' + hoejde + 'px">' + serier.map(function (x) {
    var p = x.v.map(function (v, i) { return (100 * i / Math.max(1, x.v.length - 1)).toFixed(2) + ',' + (2 + (hoejde - 4) * (1 - (v - lo) / r)).toFixed(2); }).join(' ');
    return '<polyline points="' + p + '" fill="none" stroke="' + x.f + '" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
  }).join('') + '</svg>';
}
function formuegraf() {
  return '<div class="panel">' + graf(s.vaerdier.map(function (v, i) { return { v: v, f: FARVER[i % FARVER.length] }; }), 180) +
    '<p class="forklaring">' + s.spillere.map(function (p, i) { return '<span style="color:' + FARVER[i % FARVER.length] + '">■ ' + h(p.navn) + '</span>'; }).join(' ') + '</p></div>';
}

function avis(slut) {
  var styrke = function (n) { return Math.max.apply(null, [0].concat(Object.values(n.e).map(Math.abs))); };
  var l = s.nyheder.slice().sort(function (a, b) { return styrke(b) - styrke(a); });
  var m = s.makro, t1 = function (v) { return v.toLocaleString('da-DK', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); };
  return '<article class="avis"><h1>BØRSTIDENDE</h1><p class="dato">' + (slut ? 'SLUTKURSER' : 'Runde ' + s.runde + '/' + s.runderIalt) + ' · ' + R.faser[m.fase].navn +
    ' · Rente ' + t1(m.rente) + '% · Inflation ' + t1(m.inflation) + '%</p>' +
    '<div class="breaking"><h2>⚡ ' + h(l[0].o) + '</h2><p>' + h(l[0].t) + '</p></div>' +
    l.slice(1).map(function (n) { return '<div class="nyhed"><h3>' + h(n.o) + '</h3><p>' + h(n.t) + '</p></div>'; }).join('') +
    (s.rygte ? '<div class="rygte"><b>🗞️ FRA RYGTEBØRSEN (måske sandt, måske ej...)</b><p>' + h(s.rygte.t) + '</p></div>' : '') +
    (s.varsel ? '<div class="varsel"><b>⏳ VARSEL — hold øje næste runde</b><p>' + h(s.varsel) + '</p></div>' : '') + '</article>';
}

var SIDER = {
  start: function () {
    var o = opsaet;
    var raekke = function (handling, liste, valg) { return '<div class="raekke">' + liste.map(function (v) { return knap(handling, v, v === valg ? 'valgt' : '', v, 'aria-pressed="' + (v === valg) + '"'); }).join('') + '</div>'; };
    var felter = '';
    for (var i = 0; i < o.antal; i++) felter += '<input data-navn="' + i + '" value="' + h(o.navne[i]) + '" placeholder="Spiller ' + (i + 1) + '" aria-label="Navn på spiller ' + (i + 1) + '" maxlength="20" autocomplete="off">';
    return '<h1 class="titel">INVESTORSPILLET</h1><p class="daempet midt">' + R.aktiver.length + ' investeringer · Cyklusser · Rygter · Margin calls</p>' +
      '<div class="panel"><h2>Antal spillere</h2>' + raekke('antalspillere', R.spillere, o.antal) +
      '<h2>Antal runder</h2>' + raekke('runder', R.runder, o.runder) +
      '<h2>' + (o.antal === 1 ? 'Dit navn' : 'Spillernavne') + '</h2>' + felter +
      (o.antal === 1 ? '<h2>AI-modstander</h2>' + Object.keys(R.ai).map(function (k) {
        return knap('ai', (o.ai === k ? '◉ ' : '○ ') + h(R.ai[k].navn) + '<small>' + h(R.ai[k].tekst) + '</small>', 'valgkort' + (o.ai === k ? ' valgt' : ''), k, 'aria-pressed="' + (o.ai === k) + '"');
      }).join('') : '<p class="daempet">I spiller på skift på den samme skærm.</p>') + '</div>' +
      (o.fejl ? '<p class="fejl" role="alert">' + h(o.fejl) + '</p>' : '') +
      knap('start', 'START SPILLET', 'stor') +
      (net ? knap('f_menu', 'Spil på hver sin telefon →', 'stor') : '') +
      '<p class="daempet midt">Version ' + VERSION + ' · Spillet gemmes kun på denne enhed.</p>';
  },
  avis: function () { return avis() + knap('tilhandel', 'VIDERE TIL HANDEL →', 'stor') + knap('nytspil', 'Afbryd og start forfra', 'stille'); },
  handel: function () {
    var p = B.mennesker(s)[s.nuSpiller], i = s.spillere.indexOf(p);
    var poster = Object.keys(p.beholdning).sort(function (a, b) { return a.localeCompare(b, 'da'); });
    var afkast = function (n) { return (B.aktiv(s, n).kurs - p.koebskurs[n]) / p.koebskurs[n] * 100; };
    var ud = '<header><div><b class="navn">' + h(p.navn) + '</b><span>Runde ' + s.runde + '/' + s.runderIalt + '</span></div>' +
      '<div><span>Kontant: <b id="kontant">' + kr(p.kontant) + '</b></span><span>Formue: <b id="formue">' + kr(B.formue(s, p)) + '</b></span></div>' +
      '<div><span class="daempet">' + R.faser[s.makro.fase].navn + '</span>' + knap('visavis', '📰 Vis nyheder', 'lille') + '</div></header>';
    if (s.rapporter[i].length) ud += '<div class="panel rapport">' + s.rapporter[i].map(function (l) { return '<p class="' + (l.type === 'plus' ? 'op' : 'ned') + '">· ' + h(l.tekst) + '</p>'; }).join('') + '</div>';
    ud += '<div class="panel"><h2>MIN PORTEFØLJE</h2>' + (poster.length ? poster.map(function (n) {
      return knap('vaelg', '<span>' + h(n) + '<small>' + p.beholdning[n] + ' stk</small></span><span class="hoejre">' + kr(B.aktiv(s, n).kurs * p.beholdning[n]) + '<small class="' + farve(afkast(n)) + '">' + pct(afkast(n), 0) + '</small></span>', 'post', n);
    }).join('') : '<p class="daempet">Du ejer endnu ingen aktiver — vælg et nedenfor og køb.</p>') +
      (p.gaeld > 0 ? '<p class="guld">Gæld: ' + kr(p.gaeld) + ' · rente ' + (s.makro.rente / 2).toLocaleString('da-DK', { maximumFractionDigits: 1 }) + '%/runde</p>' : '') +
      '<div class="raekke">' + knap('laan', '🏦 Lån 25k', 'guld') + knap('afdrag', 'Afdrag 25k') + '</div>' +
      (besked && !valgt ? '<p class="besked ' + besked.type + '" role="status">' + h(besked.tekst) + '</p>' : '') + '</div>';
    R.kategorier.forEach(function (kat) {
      ud += '<h2 class="kategori">' + kat + '</h2>' + s.aktiver.filter(function (a) { return a.kategori === kat; }).map(function (a) {
        var har = p.beholdning[a.navn] || 0;
        return knap('vaelg', '<span>' + h(a.navn) + (har ? '<small>' + har + ' stk ' + pct(afkast(a.navn), 0) + '</small>' : '') + '</span><span class="hoejre">' + kurs(a.kurs) + '<small class="' + farve(a.aendring) + '">' + pct(a.aendring, 1) + '</small></span>', 'post' + (valgt === a.navn ? ' markeret' : ''), a.navn);
      }).join('');
    });
    ud += knap('nytspil', 'Afbryd og start forfra', 'stille');
    ud += '<div class="bund"><div>';
    if (valgt) {
      var a = B.aktiv(s, valgt);
      ud += '<div class="bundhoved"><div><b>' + h(a.navn) + '</b> · ' + kurs(a.kurs) + ' kr<small>' + h(a.tekst) + ' · du har ' + (p.beholdning[a.navn] || 0) + ' stk</small></div>' + knap('luk', '✕', 'luk', undefined, 'aria-label="Luk"') + '</div>' +
        graf([{ v: a.historik.slice(-20), f: a.historik[a.historik.length - 1] >= a.historik.slice(-20)[0] ? '#4ade80' : '#f87171' }], 44) +
        '<div class="raekke antalraekke">' + knap('minus', '−', '', undefined, 'aria-label="En færre"') + '<input id="antal" inputmode="numeric" aria-label="Antal" value="' + h(antal) + '">' + knap('plus', '+', '', undefined, 'aria-label="En mere"') + '</div>' +
        '<div class="raekke">' + knap('koeb', 'KØB', 'koeb') + knap('saelg', 'SÆLG', 'saelg') + '</div>' +
        '<div class="raekke">' + knap('koebmax', 'Køb max') + knap('saelgalle', 'Sælg alle') + '</div>' +
        (besked ? '<p class="besked ' + besked.type + '" role="status">' + h(besked.tekst) + '</p>' : '');
    }
    return ud + knap('faerdig', 'FÆRDIG MED RUNDEN ✓', 'stor') + '</div></div>';
  },
  slutkurs: function () {
    return '<p class="midt"><b>Sidste handel er lukket. Kurserne har flyttet sig en sidste gang.</b></p>' + avis(true) + knap('resultat', 'SE SLUTRESULTATET →', 'stor') + knap('nytspil', 'Afbryd og start forfra', 'stille');
  },
  stilling: function () {
    return '<h1 class="midt">STILLING EFTER RUNDE ' + s.runde + '</h1><div class="panel">' + B.stilling(s).map(function (e, i) {
      return '<div class="linje"><b>' + (i + 1) + '. ' + h(e.navn) + '</b><span class="hoejre">' + kr(e.formue) + '<small class="' + farve(e.formue - R.startKontant) + '">' + tegn(e.formue - R.startKontant) + '</small></span></div>';
    }).join('') + '</div><h2>FORMUEUDVIKLING</h2>' + formuegraf() +
      s.kommentarer.map(function (k) { return '<div class="panel"><b class="guld">💬 ' + h(k.navn) + ':</b><p><i>”' + h(k.tekst) + '”</i></p></div>'; }).join('') +
      (paaNet() && !net.erVaert() ? '<p class="midt">Venter på, at værten starter næste runde.</p>' : knap('naeste', 'NÆSTE RUNDE (' + (s.runde + 1) + '/' + s.runderIalt + ') →', 'stor')) +
      knap('nytspil', paaNet() ? 'Forlad spillet' : 'Afbryd og start forfra', 'stille');
  },
  slut: function () {
    var l = B.stilling(s), u = B.udmaerkelser(s);
    var titler = '';
    s.spillere.forEach(function (p, i) { u[i].forEach(function (t) { titler += '<p>' + h(p.navn) + ': ' + h(t) + '</p>'; }); });
    var lup = s.spillere.filter(function (p) { return !p.ai && p.handler.length; }).map(function (p) {
      var bv = B.bedsteVaerste(s, p);
      if (!bv) return '';
      var linje = function (t, x, k) { return '<p class="' + k + '">' + t + ': ' + h(x.navn) + ' (' + kurs(x.fra) + ' → ' + kurs(x.til) + ' kr, ' + pct(x.pct, 0) + ')</p>'; };
      return '<b>' + h(p.navn) + '</b>' + linje('Bedste køb', bv.bedste, 'op') + (bv.vaerste.navn !== bv.bedste.navn ? linje('Værste køb', bv.vaerste, 'ned') : '');
    }).join('');
    return '<p class="pokal">🏆</p><h1 class="midt guld">' + h(l[0].navn) + ' VINDER!</h1><p class="midt">Slutformue: ' + kr(l[0].formue) + '</p><div class="panel">' +
      l.map(function (e, i) { return '<p class="' + farve(e.formue - R.startKontant) + '">' + (i + 1) + '. ' + h(e.navn) + ' — ' + kr(e.formue) + ' (' + tegn(e.formue - R.startKontant) + ')</p>'; }).join('') +
      '</div><h2>HELE SPILLETS FORMUEUDVIKLING</h2>' + formuegraf() +
      (titler ? '<h2 class="guld">UDMÆRKELSER</h2><div class="panel">' + titler + '</div>' : '') +
      (lup ? '<h2>DINE HANDLER UNDER LUP</h2><div class="panel">' + lup + '</div>' : '') +
      knap('spiligen', 'SPIL IGEN', 'stor');
  }
};

function tegnLag() {
  var ud = '';
  var netlag = paaNet() ? net.lag(lagType) : null;
  if (netlag) ud = netlag;
  else if (lagType === 'bekraeft') ud = '<div class="boks" role="dialog" aria-modal="true"><h2>Start forfra?</h2><p>Det igangværende spil slettes og kan ikke hentes igen.</p>' + knap('ja', 'Ja, slet spillet', 'stor fare') + knap('nej', 'Nej, spil videre', 'stor') + '</div>';
  else if (lagType === 'avis' && s) ud = '<div class="side">' + avis() + knap('lukavis', 'LUK AVISEN', 'stor') + '</div>';
  else if (s && s.skaerm === 'handel' && s.haendelse) ud = '<div class="boks" role="alertdialog" aria-modal="true"><p class="navn">' + h(B.mennesker(s)[s.nuSpiller].navn) + '</p><h2>' + h(s.haendelse.titel) + '</h2><p>' + h(s.haendelse.tekst) + '</p><p><b>' + h(s.haendelse.virkning) + '</b></p>' + knap('okhaendelse', 'OK', 'stor') + '</div>';
  lag.innerHTML = ud; lag.hidden = !ud;
  app.inert = !!ud;
}

function tegnSide() {
  var navn = paaNet() ? net.side(s) : (s ? s.skaerm : 'start');
  var noegle = s ? navn + s.runde + '-' + s.nuSpiller : navn;
  var y = window.scrollY;
  app.innerHTML = paaNet() ? net.pynt(navn, SIDER[navn]()) : SIDER[navn]();
  app.className = navn === 'handel' ? 'medbund' : '';
  tegnLag();
  var bund = app.querySelector('.bund');
  app.style.paddingBottom = bund ? bund.offsetHeight + 16 + 'px' : '';
  window.scrollTo(0, noegle === sidsteSide ? y : 0);
  sidsteSide = app.dataset.side = noegle;
}

function sig(ok, ja, nej) { besked = ok ? { type: 'op', tekst: ja } : { type: 'ned', tekst: nej }; }
function nulstilValg() { valgt = null; antal = '1'; besked = null; }

var HANDLINGER = {
  antalspillere: function (v) { opsaet.antal = +v; opsaet.fejl = ''; },
  runder: function (v) { opsaet.runder = +v; },
  ai: function (v) { opsaet.ai = v; },
  start: function () {
    var t = B.tjekNavne(opsaet.navne.slice(0, opsaet.antal), opsaet.ai);
    if (t.fejl) { opsaet.fejl = t.fejl; return; }
    opsaet.fejl = ''; nulstilValg();
    s = B.startSpil(t.navne, opsaet.runder, opsaet.ai);
  },
  tilhandel: function () { B.begyndHandel(s); nulstilValg(); },
  visavis: function () { lagType = 'avis'; },
  lukavis: function () { lagType = null; },
  okhaendelse: function () { s.haendelse = null; },
  vaelg: function (v) { valgt = v; antal = '1'; besked = null; },
  luk: nulstilValg,
  minus: function () { antal = String(Math.max(1, (parseInt(antal, 10) || 1) - 1)); },
  plus: function () { antal = String((parseInt(antal, 10) || 0) + 1); },
  koeb: function () { handel(true); },
  saelg: function () { handel(false); },
  koebmax: function () {
    var p = nu(), n = B.maxAntal(s, p, valgt);
    sig(n > 0 && B.koeb(s, p, valgt, n), 'Købte ' + n + ' stk ' + valgt, 'Ikke nok kontanter');
  },
  saelgalle: function () {
    var p = nu(), n = p.beholdning[valgt] || 0;
    sig(n > 0 && B.saelg(s, p, valgt, n), 'Solgte ' + n + ' stk ' + valgt, 'Du har ingen at sælge');
  },
  laan: function () { sig(B.laan(s, nu(), R.laan.beloeb), 'Lånte 25.000 kr', 'Lånegrænsen er nået (halvdelen af dine egne penge)'); },
  afdrag: function () {
    var p = nu(), foer = p.gaeld;
    var ok = B.afdrag(p, R.laan.beloeb);
    sig(ok, 'Afdrag betalt: ' + kr(foer - p.gaeld), foer > 0 ? 'Ingen kontanter at afdrage med. Sælg noget først.' : 'Intet at afdrage');
  },
  faerdig: function () { B.faerdigSpiller(s); nulstilValg(); },
  naeste: function () { if (s.skaerm === 'stilling') { B.koerRunde(s); nulstilValg(); } },
  resultat: function () { B.seResultat(s); },
  nytspil: function () { lagType = 'bekraeft'; },
  ja: function () { s = null; lagType = null; nulstilValg(); },
  nej: function () { lagType = null; },
  spiligen: function () { s = null; nulstilValg(); }
};
function nu() { return B.mennesker(s)[s.nuSpiller]; }
function handel(koeb) {
  if (!/^\s*\d+\s*$/.test(antal) || +antal < 1) { besked = { type: 'ned', tekst: 'Skriv et helt antal, mindst 1' }; return; }
  var n = +antal;
  sig(koeb ? B.koeb(s, nu(), valgt, n) : B.saelg(s, nu(), valgt, n), (koeb ? 'Købte ' : 'Solgte ') + n + ' stk ' + valgt, koeb ? 'Ikke nok kontanter' : 'Ikke nok i beholdning');
}

// Et dobbelttryk må ikke springe en spiller eller en runde over.
var SPRING = ['start', 'tilhandel', 'faerdig', 'naeste', 'okhaendelse', 'resultat'], sidsteSpring = 0;
document.addEventListener('click', function (e) {
  var b = e.target.closest('button[data-h]');
  if (!b) return;
  var navn = b.dataset.h;
  if (SPRING.indexOf(navn) >= 0) {
    if (Date.now() - sidsteSpring < 500) return;
    sidsteSpring = Date.now();
  }
  if (net && net.haandter(navn, b.dataset.v)) return;
  HANDLINGER[navn](b.dataset.v);
  if (navn !== 'antalspillere' && navn !== 'runder' && navn !== 'ai') gem();
  tegnSide();
});
document.addEventListener('input', function (e) {
  if (e.target.dataset.navn !== undefined) opsaet.navne[+e.target.dataset.navn] = e.target.value;
  if (e.target.id === 'antal') antal = e.target.value;
  if (net && e.target.dataset.f) net.skriv(e.target.dataset.f, e.target.value);
});
// Hvis spillet er åbent i to faner, følger denne fane den anden.
window.addEventListener('storage', function (e) { if (e.key === NOEGLE && !paaNet()) { s = hent(); lagType = null; nulstilValg(); tegnSide(); } });

net = window.FLERE ? window.FLERE({
  h: h, knap: knap, tegnSide: function () { tegnSide(); },
  spil: function () { return s; }, saetSpil: function (x) { s = x; },
  valgt: function () { return valgt; }, antal: function () { return antal; },
  nulstil: nulstilValg, saetBesked: function (b) { besked = b; },
  lukLag: function () { lagType = null; }, genskabLokalt: function () { s = hent(); }
}) : null;
if (net) { Object.assign(SIDER, net.SIDER); net.genoptag(); }
if (!paaNet()) s = hent();
tegnSide();
// Prøveudgaven på 127.0.0.1 må ikke lægge gamle filer i lager.
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && location.hostname !== '127.0.0.1') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
