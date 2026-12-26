// Chatten. Sit eget lag uden for spillets skærm: nye beskeder ændrer kun chatten og tallet på knappen.
// Al tekst sættes med textContent, så intet bliver til kode eller klikbare links.
window.CHAT = function (send) {
'use strict';
var HURTIGE = ['Skynd dig! ⏰', 'Køb! Køb! 📈', 'Sælg! Sælg! 📉', 'Av, den gjorde ondt 😬', 'Godt spillet! 👏', 'Jeg er klar 👍'];
var NOEGLE = 'investor:chat';
var token = null, liste = [], laest = 0, aaben = false, venter = false, sidsteCid = null, sidstePlads = null;

function lav(tag, klasse, tekst) { var e = document.createElement(tag); if (klasse) e.className = klasse; if (tekst !== undefined) e.textContent = tekst; return e; }
function knap(tekst, klasse, goer) { var b = lav('button', klasse, tekst); b.type = 'button'; b.addEventListener('click', goer); return b; }

var linje = lav('div'); linje.id = 'chatlinje'; linje.hidden = true;
var aabnKnap = knap('💬 Chat', '', aabn), tal = lav('span', 'ulaest'); aabnKnap.appendChild(tal); linje.appendChild(aabnKnap);

var boks = lav('div'); boks.id = 'chat'; boks.hidden = true; boks.setAttribute('role', 'dialog'); boks.setAttribute('aria-label', 'Chat');
var hoved = lav('div', 'chathoved'); hoved.appendChild(lav('h2', '', 'Chat')); hoved.appendChild(knap('Luk ✕', 'lukchat', luk));
var note = lav('p', 'daempet chatnote', 'Kun jer i dette spil. Beskederne ligger på spilserveren, til spillet slettes.');
var rulle = lav('div', 'chatliste'); rulle.setAttribute('role', 'log');
var status = lav('p', 'fejl'); status.hidden = true; status.setAttribute('role', 'alert');
var hurtige = lav('div', 'hurtige');
HURTIGE.forEach(function (t) { hurtige.appendChild(knap(t, '', function () { afsend(t, false); })); });
var form = lav('form', 'skriv'), felt = lav('input'), sendKnap = lav('button', '', 'Send');
felt.maxLength = 200; felt.placeholder = 'Skriv en besked'; felt.autocomplete = 'off'; felt.setAttribute('aria-label', 'Besked'); felt.setAttribute('enterkeyhint', 'send');
sendKnap.type = 'submit';
form.appendChild(felt); form.appendChild(sendKnap);
[hoved, note, rulle, status, hurtige, form].forEach(function (e) { boks.appendChild(e); });
document.body.appendChild(linje); document.body.appendChild(boks);

form.addEventListener('submit', function (e) { e.preventDefault(); afsend(felt.value, true); });
// Et tryk på Send må ikke lukke tastaturet og dermed flytte knappen væk under fingeren.
sendKnap.addEventListener('pointerdown', function (e) { e.preventDefault(); });
felt.addEventListener('focus', function () { boks.classList.add('skriver'); nederst(); });
felt.addEventListener('blur', function () { boks.classList.remove('skriver'); });

// iPhone: tastaturet lægger sig oven på siden. Chatten følger det synlige udsnit.
function tilpas() {
  var v = window.visualViewport;
  if (!v || !aaben) return;
  boks.style.top = v.offsetTop + 'px'; boks.style.height = v.height + 'px';
}
if (window.visualViewport) { window.visualViewport.addEventListener('resize', function () { tilpas(); nederst(); }); window.visualViewport.addEventListener('scroll', tilpas); }

function husk() { try { localStorage.setItem(NOEGLE, JSON.stringify({ t: token, laest: laest })); } catch (e) { /* privat fane */ } }
function nederst() { rulle.scrollTop = rulle.scrollHeight; }
function sidsteNr() { return liste.length ? liste[liste.length - 1].nr : 0; }
function maerke() {
  var n = aaben ? 0 : liste.filter(function (b) { return !b.mig && b.nr > laest; }).length;
  tal.textContent = n > 9 ? '9+' : String(n); tal.hidden = !n;
  aabnKnap.setAttribute('aria-label', n ? 'Chat, ' + n + ' ulæste' : 'Chat');
}
function set() { laest = sidsteNr(); husk(); }
function tegnListe(tving) {
  var varNede = rulle.scrollHeight - rulle.scrollTop - rulle.clientHeight < 40;
  rulle.textContent = '';
  if (!liste.length) rulle.appendChild(lav('p', 'daempet', 'Ingen beskeder endnu.'));
  liste.forEach(function (b) {
    var e = lav('div', 'boble' + (b.mig ? ' min' : ''));
    e.appendChild(lav('b', '', b.mig ? 'Dig' : b.navn)); e.appendChild(lav('span', '', b.tekst));
    rulle.appendChild(e);
  });
  if (tving || varNede) nederst();
}
function aabn() {
  sidstePlads = { side: document.getElementById('app').dataset.side, y: window.scrollY };
  aaben = true; boks.hidden = false; status.hidden = true; tilpas(); tegnListe(true); set(); maerke();
}
function luk() {
  felt.blur(); aaben = false; boks.hidden = true; maerke();
  // Står spillet på samme side som før, skal skærmen stå, hvor den stod.
  if (sidstePlads && document.getElementById('app').dataset.side === sidstePlads.side) window.scrollTo(0, sidstePlads.y);
}
function afsend(tekst, fraFelt) {
  if (venter || !tekst.trim()) return;
  // Samme tekst sendt igen efter en fejl beholder sit nummer, så den ikke kommer to gange.
  var cid = sidsteCid && sidsteCid.tekst === tekst ? sidsteCid.cid : String(Math.random()).slice(2) + Date.now();
  sidsteCid = { tekst: tekst, cid: cid };
  venter = true; status.hidden = true; sendKnap.disabled = true;
  var mit = token;
  var fejl = function (t) { status.textContent = t; status.hidden = false; };
  send(cid, tekst).then(function (svar) {
    if (mit !== token) return;
    if (svar.fejl) return fejl(svar.fejl);
    sidsteCid = null;
    if (fraFelt && felt.value === tekst) felt.value = '';
  }).catch(function () { if (mit === token) fejl('Ikke sendt: ingen forbindelse. Prøv igen om lidt.'); })
    .finally(function () { venter = false; sendKnap.disabled = false; });
}

return {
  // x.alle: hele listen (ved hver ny forbindelse). Ellers nye beskeder.
  modtag: function (t, x) {
    if (t !== token) {
      token = t; liste = []; laest = 0; felt.value = ''; sidsteCid = null;
      try { var g = JSON.parse(localStorage.getItem(NOEGLE)); if (g && g.t === t) laest = g.laest; } catch (e) { /* intet */ }
    }
    if (x.alle) liste = x.liste.slice();
    else x.liste.forEach(function (b) { if (b.nr > sidsteNr()) liste.push(b); });
    if (liste.length > 50) liste = liste.slice(-50);
    linje.hidden = false; document.body.classList.add('medchat');
    if (aaben) { tegnListe(x.liste.some(function (b) { return b.mig; }) && !x.alle); set(); }
    maerke();
  },
  skjul: function () {
    token = null; liste = []; felt.value = ''; sidsteCid = null;
    if (aaben) luk();
    linje.hidden = true; document.body.classList.remove('medchat');
  }
};
};
