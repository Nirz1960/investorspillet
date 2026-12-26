// Spilmotoren. Ingen skærm her. Hele spillet er et almindeligt objekt, så det kan gemmes og hentes igen.
(function (g) {
'use strict';
var R = typeof module !== 'undefined' ? require('./regler.js') : g.REGLER;
var N = typeof module !== 'undefined' ? require('./nyheder.js') : g.NYHEDER;
var B = {};
B.rng = Math.random;   // kan udskiftes i test

function tal(a, b) { return a + B.rng() * (b - a); }
function heltal(a, b) { return a + Math.floor(B.rng() * (b - a + 1)); }
function vaelg(l) { return l[Math.floor(B.rng() * l.length)]; }
function bland(l) { var a = l.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(B.rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function gauss(m, sd) { var u1 = tal(1e-9, 1), u2 = B.rng(); return m + Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * sd; }
B.heltal = function (v) { return Math.trunc(v).toLocaleString('da-DK'); };

B.lavAktiver = function () {
  var K = R.kurs;
  return R.aktiver.map(function (a) {
    var hist = [a[2]], p = a[2];
    for (var i = 0; i < K.baghistorik; i++) {
      p = Math.max(K.minimum, p / (1 + gauss(0, a[3] * K.baghistorikDaempning) / 100));
      hist.unshift(p);
    }
    return { navn: a[0], kategori: a[1], kurs: a[2], udsving: a[3], tekst: a[4], historik: hist, aendring: 0 };
  });
};

B.lavSpiller = function (navn, ai) {
  return { navn: navn, ai: ai || null, kontant: R.startKontant, beholdning: {}, gaeld: 0, koebskurs: {}, handler: [],
    kriseAfkast: 0, harLaant: false, diamant: false, udbytter: 0 };
};

B.lavSpil = function (spillere, runder) {
  return { spillere: spillere, aktiver: B.lavAktiver(), makro: { fase: 'opsving', runderIFase: 0, rente: 2.5, inflation: 2.0, bnp: 1.5 },
    runde: 0, runderIalt: runder, nyheder: [], varsel: null, kaedeEffekter: {}, kaedeOverskrift: null,
    vaerdier: spillere.map(function () { return [R.startKontant]; }), rapporter: spillere.map(function () { return []; }),
    rygte: null, rygteSandt: false, skaerm: 'avis', nuSpiller: 0, haendelse: null, kommentarer: [] };
};

B.aktiv = function (s, navn) { return s.aktiver.find(function (a) { return a.navn === navn; }); };
B.bruttoformue = function (s, p) { return Object.keys(p.beholdning).reduce(function (sum, n) { return sum + B.aktiv(s, n).kurs * p.beholdning[n]; }, p.kontant); };
B.formue = function (s, p) { return B.bruttoformue(s, p) - p.gaeld; };

// ---------- handel og lån ----------
B.koeb = function (s, p, navn, antal) {
  var a = B.aktiv(s, navn), pris = a.kurs * antal;
  if (!Number.isInteger(antal) || antal <= 0 || pris > p.kontant + 0.01) return false;
  p.kontant = Math.max(0, p.kontant - pris);
  var foer = p.beholdning[navn] || 0, snit = navn in p.koebskurs ? p.koebskurs[navn] : a.kurs;
  p.beholdning[navn] = foer + antal;
  p.koebskurs[navn] = (snit * foer + a.kurs * antal) / (foer + antal);
  p.handler.push({ runde: s.runde, type: 'køb', navn: navn, antal: antal, kurs: a.kurs });
  return true;
};
B.saelg = function (s, p, navn, antal, tvungen) {
  var a = B.aktiv(s, navn), har = p.beholdning[navn] || 0;
  if (!Number.isInteger(antal) || antal <= 0 || antal > har) return false;
  p.kontant += a.kurs * antal;
  if (har === antal) delete p.beholdning[navn]; else p.beholdning[navn] = har - antal;
  p.handler.push({ runde: s.runde, type: 'salg', navn: navn, antal: antal, kurs: a.kurs, tvungen: !!tvungen });
  return true;
};
B.maxAntal = function (s, p, navn) { return Math.max(0, Math.floor(p.kontant / B.aktiv(s, navn).kurs)); };
B.laan = function (s, p, beloeb) {
  if (!(beloeb > 0) || p.gaeld + beloeb > R.laan.maxAndel * B.formue(s, p) + 0.01) return false;
  p.gaeld += beloeb; p.kontant += beloeb; p.harLaant = true;
  return true;
};
B.afdrag = function (p, beloeb) {
  var b = Math.min(beloeb, p.gaeld, p.kontant);
  if (!(b > 0)) return false;
  p.gaeld -= b; p.kontant -= b;
  return true;
};

// Betal en regning eller rente. Det, kontanterne ikke rækker til, lægges på lånet. Returnerer det lånte.
B.betal = function (p, beloeb) {
  var mangler = Math.max(0, beloeb - p.kontant);
  p.kontant = Math.max(0, p.kontant - beloeb);
  p.gaeld += mangler;
  return mangler;
};
function manglerTekst(mangler) { return 'Ikke kontanter nok: ' + B.heltal(mangler) + ' kr er lagt på dit lån'; }

// ---------- runden ----------
B.fremrykMakro = function (m) {
  m.runderIFase++;
  if (B.rng() < Math.min(0.65, 0.10 + 0.11 * m.runderIFase)) {
    if (m.fase === 'overophedning' && B.rng() < 0.5) m.fase = 'krise';
    else m.fase = R.faseraekke[(R.faseraekke.indexOf(m.fase) + 1) % R.faseraekke.length];
    m.runderIFase = 0;
  }
  var t = R.faser[m.fase].maal;
  m.rente += (t[0] - m.rente) * 0.4 + tal(-0.15, 0.15);
  m.inflation += (t[1] - m.inflation) * 0.4 + tal(-0.2, 0.2);
  m.bnp += (t[2] - m.bnp) * 0.5 + tal(-0.3, 0.3);
  m.rente = Math.max(0, m.rente);
};

B.kursRunde = function (a, fase, nyhedseffekt) {
  var pct = R.faser[fase].drift[R.kategorier.indexOf(a.kategori)] + gauss(0, a.udsving) + nyhedseffekt;
  pct = Math.max(R.kurs.maxFald, Math.min(R.kurs.maxStigning, pct));
  a.aendring = pct;
  a.kurs = Math.max(R.kurs.minimum, a.kurs * (1 + pct / 100));
  a.historik.push(a.kurs);
};

B.samletEffekt = function (s, nyheder) {
  var e = {};
  nyheder.map(function (n) { return n.e; }).concat([s.kaedeEffekter]).forEach(function (eff) {
    Object.keys(eff).forEach(function (k) { e[k] = (e[k] || 0) + eff[k]; });
  });
  var smitte = {};
  var egen = {};                                   // det, aktivet selv har sendt videre til gruppen
  Object.keys(e).forEach(function (k) {
    var a = B.aktiv(s, k);
    if (a && Math.abs(e[k]) >= R.smitte.graense) {
      egen[k] = e[k] * R.smitte.andel;
      smitte[a.kategori] = (smitte[a.kategori] || 0) + egen[k];
    }
  });
  var ud = {};
  s.aktiver.forEach(function (a) { ud[a.navn] = (e[a.navn] || 0) + (e[a.kategori] || 0) + (smitte[a.kategori] || 0) - (egen[a.navn] || 0); });
  return ud;
};

B.tvangssalg = function (s, p) {
  var solgt = [];
  var navne = Object.keys(p.beholdning).sort(function (x, y) { return B.aktiv(s, x).aendring - B.aktiv(s, y).aendring; });
  for (var i = 0; i < navne.length; i++) {
    if (p.gaeld <= R.laan.tvangMaal * B.bruttoformue(s, p)) break;
    var antal = p.beholdning[navne[i]];
    B.saelg(s, p, navne[i], antal, true);
    B.afdrag(p, Math.min(p.kontant, p.gaeld));
    solgt.push(antal + ' stk ' + navne[i]);
  }
  return solgt;
};

// Alt der sker efter kurserne har flyttet sig: udbytte, rente, tvangssalg og krisestatistik.
B.afregn = function (s, foer) {
  s.spillere.forEach(function (p, i) {
    var udbytte = 0;
    Object.keys(p.beholdning).forEach(function (n) {
      var a = B.aktiv(s, n);
      if (a.aendring <= R.diamantFald) p.diamant = true;
      udbytte += a.kurs * p.beholdning[n] * (R.udbytte[a.kategori] || 0) / 100;
    });
    if (udbytte > 0) {
      p.kontant += udbytte; p.udbytter += udbytte;
      s.rapporter[i].push({ type: 'plus', tekst: 'Udbytte og renter: +' + B.heltal(udbytte) + ' kr' });
    }
    if (p.gaeld > 0) {
      var rente = p.gaeld * s.makro.rente / 100 * R.laan.renteDel;
      var mangler = B.betal(p, rente);
      s.rapporter[i].push({ type: 'minus', tekst: 'Renteudgift på lån: -' + B.heltal(rente) + ' kr' });
      if (mangler >= 1) s.rapporter[i].push({ type: 'minus', tekst: manglerTekst(mangler) });
      if (p.gaeld > R.laan.tvangGraense * B.bruttoformue(s, p)) {
        var solgt = B.tvangssalg(s, p);
        if (solgt.length) s.rapporter[i].push({ type: 'margin', tekst: 'MARGIN CALL! Banken tvangssolgte: ' + solgt.join(', ') });
      }
    }
    if (s.makro.fase === 'krise' && foer[i] > 0) p.kriseAfkast += (B.formue(s, p) - foer[i]) / foer[i] * 100;
  });
};

B.naesteRunde = function (s, nyheder, sidste) {
  if (!sidste) s.runde++;
  B.fremrykMakro(s.makro);
  s.nyheder = nyheder;
  s.varsel = null;
  s.rapporter = s.spillere.map(function () { return []; });
  var foer = s.spillere.map(function (p) { return B.formue(s, p); });
  var effekt = B.samletEffekt(s, nyheder);
  s.kaedeEffekter = {};
  s.aktiver.forEach(function (a) { B.kursRunde(a, s.makro.fase, effekt[a.navn]); });
  if (!sidste && B.rng() < R.kaedeChance) {
    var k = vaelg(R.kaeder);
    s.varsel = k[0]; s.kaedeOverskrift = k[1]; s.kaedeEffekter = k[2];
  }
  B.afregn(s, foer);
};

B.samlNyheder = function (s, storNyhed) {
  var ud = [];
  if (Object.keys(s.kaedeEffekter).length && s.kaedeOverskrift) {
    ud.push({ o: s.kaedeOverskrift, t: 'Det varslede er nu en realitet — markedet reagerer.', e: {} });
    s.kaedeOverskrift = null;
  }
  if (s.rygte && s.rygteSandt) {
    var e = {}; e[s.rygte.i] = s.rygte.e;
    ud.push({ o: 'RYGTET TALTE SANDT', t: s.rygte.t.replace('Rygte: ', '').replace('Insider-snak: ', ''), e: e });
  }
  if (storNyhed) ud.push(storNyhed);
  return ud.concat(bland(N.smaa).slice(0, heltal(R.smaaNyheder[0], R.smaaNyheder[1])));
};

// ---------- computerspilleren ----------
B.aiTur = function (s, p) {
  var stil = p.ai, A = R.ai[stil];
  var buffer = B.formue(s, p) * A.buffer;
  if (stil === 'pensionist' && s.makro.fase === 'krise') {
    Object.keys(p.beholdning).forEach(function (n) {
      if (R.pensionistUndgaar.indexOf(B.aktiv(s, n).kategori) >= 0) B.saelg(s, p, n, p.beholdning[n]);
    });
  }
  if (stil !== 'gambler') {
    Object.keys(p.beholdning).forEach(function (n) {
      if (B.aktiv(s, n).aendring < R.aiStopTab) B.saelg(s, p, n, Math.max(1, Math.floor(p.beholdning[n] / 2)));
    });
  }
  if (stil === 'gambler') {
    Object.keys(p.beholdning).forEach(function (n) {
      if (B.aktiv(s, n).aendring > R.aiGevinst.hop && B.rng() < R.aiGevinst.chance) B.saelg(s, p, n, p.beholdning[n]);
    });
  }
  var ledig = p.kontant - buffer;
  if (ledig > R.aiMinKoeb) {
    var v = A.vaegte || R.hedgefondVaegte[s.makro.fase];
    var undgaa = stil === 'pensionist' && s.makro.fase === 'krise' ? R.pensionistUndgaar : [];
    bland(Object.keys(v)).forEach(function (kat) {
      if (undgaa.indexOf(kat) >= 0) return;
      var budget = ledig * v[kat] * tal(0.6, 1.0);
      var a = vaelg(s.aktiver.filter(function (x) { return x.kategori === kat; }));
      var antal = Math.floor(budget / a.kurs);
      if (antal > 0) B.koeb(s, p, a.navn, antal);
    });
  }
};

B.kommentar = function (s, p) {
  var leder = B.stilling(s)[0].navn === p.navn;
  var noegle = s.makro.fase === 'krise' && B.rng() < 0.6 ? 'krise' : (leder ? 'leading' : 'trailing');
  return vaelg(N.kommentarer[p.ai][noegle]);
};

// ---------- spillets gang ----------
// Returnerer navnene, eller en fejltekst hvis to spillere hedder det samme.
B.tjekNavne = function (navne, aiStil) {
  var alle = navne.map(function (n, i) { return (n || '').trim() || 'Spiller ' + (i + 1); });
  var brugt = navne.length === 1 ? [R.ai[aiStil].navn.toLowerCase()] : [];
  for (var i = 0; i < alle.length; i++) {
    if (brugt.indexOf(alle[i].toLowerCase()) >= 0) return { fejl: 'To spillere må ikke hedde det samme: ' + alle[i] };
    brugt.push(alle[i].toLowerCase());
  }
  return { navne: alle };
};

B.startSpil = function (navne, runder, aiStil) {
  var spillere = navne.map(function (n) { return B.lavSpiller(n); });
  if (spillere.length === 1) spillere.push(B.lavSpiller(R.ai[aiStil].navn, aiStil));
  var s = B.lavSpil(spillere, runder);
  B.koerRunde(s);
  return s;
};

function storNyhed() { return B.rng() < R.storNyhedChance ? vaelg(N.store) : null; }

B.koerRunde = function (s) {
  var stor = storNyhed();
  B.naesteRunde(s, B.samlNyheder(s, stor));
  s.spillere.forEach(function (p) { if (p.ai) B.aiTur(s, p); });
  if (B.rng() < R.rygteChance) { s.rygte = vaelg(N.rygter); s.rygteSandt = B.rng() < s.rygte.p; }
  else s.rygte = null;
  s.nuSpiller = 0; s.haendelse = null; s.skaerm = 'avis';
};

B.mennesker = function (s) { return s.spillere.filter(function (p) { return !p.ai; }); };

B.brugHaendelse = function (s, p, kort) {
  // En andel (skat) regnes kun af en positiv formue, så den aldrig kan give penge.
  var beloeb = kort.andel ? kort.andel * Math.max(0, B.formue(s, p)) : kort.kr;
  var mangler = 0;
  if (beloeb >= 0) p.kontant += beloeb; else mangler = B.betal(p, -beloeb);
  var fortegn = kort.andel || beloeb < 0 ? (Math.trunc(beloeb) ? '-' : '') : '+';
  return fortegn + B.heltal(Math.abs(beloeb)) + ' kr' + (kort.andel ? '' : ' i kontanter') + (mangler >= 1 ? '. ' + manglerTekst(mangler) : '');
};

// Trækker (måske) et begivenhedskort til en spiller og bruger det.
B.traekHaendelse = function (s, p) {
  if (B.rng() >= R.haendelseChance) return null;
  var kort = vaelg(R.haendelser);
  return { titel: kort.titel, tekst: kort.tekst, virkning: B.brugHaendelse(s, p, kort) };
};

function naesteSpiller(s) {
  var folk = B.mennesker(s);
  if (s.nuSpiller >= folk.length) return B.slutRunde(s);
  s.haendelse = B.traekHaendelse(s, folk[s.nuSpiller]);
  s.skaerm = 'handel';
}
B.begyndHandel = function (s) { if (s.skaerm !== 'avis') return; s.nuSpiller = 0; naesteSpiller(s); };
B.faerdigSpiller = function (s) { if (s.skaerm !== 'handel') return; s.nuSpiller++; naesteSpiller(s); };

function noterVaerdier(s) { s.spillere.forEach(function (p, i) { s.vaerdier[i].push(B.formue(s, p)); }); }
function kommenter(s) {
  s.kommentarer = s.spillere.filter(function (p) { return p.ai; }).map(function (p) { return { navn: p.navn, tekst: B.kommentar(s, p) }; });
}
// Efter sidste rundes handel flytter kurserne sig en sidste gang, så handlerne, rygtet og varslet får virkning.
B.slutRunde = function (s) {
  s.haendelse = null;
  noterVaerdier(s);
  if (s.runde < s.runderIalt) { kommenter(s); s.skaerm = 'stilling'; return; }
  B.naesteRunde(s, B.samlNyheder(s, storNyhed()), true);
  s.rygte = null;
  s.skaerm = 'slutkurs';
};
B.seResultat = function (s) {
  if (s.skaerm !== 'slutkurs') return;
  noterVaerdier(s);
  s.skaerm = 'slut';
};

B.stilling = function (s) {
  return s.spillere.map(function (p) { return { navn: p.navn, formue: B.formue(s, p) }; }).sort(function (a, b) { return b.formue - a.formue; });
};

// ---------- udmærkelser ----------
// Flest salg i én runde af noget, der blev købt i samme runde. Tvangssalg tæller ikke.
B.dagshandler = function (p) {
  var koebt = {}, antal = {}, max = 0;
  p.handler.forEach(function (h) {
    var k = h.runde + '|' + h.navn;
    if (h.type === 'køb') koebt[k] = true;
    else if (!h.tvungen && koebt[k]) max = Math.max(max, antal[h.runde] = (antal[h.runde] || 0) + 1);
  });
  return max;
};
function stoerst(l, f) { return l.reduce(function (b, p) { return !b || f(p) > f(b) ? p : b; }, null); }
B.udmaerkelser = function (s) {
  var ud = s.spillere.map(function () { return []; });
  function giv(p, t) { ud[s.spillere.indexOf(p)].push(t); }
  var P = s.spillere, b;
  b = stoerst(P.filter(function (p) { return p.kriseAfkast !== 0; }), function (p) { return p.kriseAfkast; });
  if (b && b.kriseAfkast > 0) giv(b, '👑 Krisens Konge — tjente penge mens markedet brændte');
  P.forEach(function (p) { if (p.diamant) giv(p, '💎 Diamond Hands — holdt fast gennem et styrtdyk på 25%+'); });
  b = stoerst(P.filter(function (p) { return B.dagshandler(p) > 0; }), B.dagshandler);
  if (b) giv(b, '⚡ Døgnfluen — ' + B.dagshandler(b) + ' køb-og-salg i samme runde');
  P.forEach(function (p) { if (p.harLaant) giv(p, '🏦 Gearet til tænderne — turde låne af banken'); });
  b = stoerst(P.filter(function (p) { return p.udbytter > 0; }), function (p) { return p.udbytter; });
  if (b) giv(b, '✂️ Kuponklipperen — ' + B.heltal(b.udbytter) + ' kr i udbytter');
  b = stoerst(P, function (p) { return p.handler.length; });
  if (b && b.handler.length >= R.handelsmaskine) giv(b, '🔄 Handelsmaskinen — ' + b.handler.length + ' handler i alt');
  return ud;
};

B.bedsteVaerste = function (s, p) {
  var set = {}, res = [];
  p.handler.forEach(function (h) {
    if (h.type !== 'køb' || set[h.navn]) return;
    set[h.navn] = true;
    var slut = B.aktiv(s, h.navn).kurs;
    res.push({ navn: h.navn, fra: h.kurs, til: slut, pct: (slut - h.kurs) / h.kurs * 100 });
  });
  res.sort(function (a, b) { return b.pct - a.pct; });
  return res.length ? { bedste: res[0], vaerste: res[res.length - 1] } : null;
};

if (typeof module !== 'undefined') module.exports = B; else g.BEREGN = B;
})(this);
