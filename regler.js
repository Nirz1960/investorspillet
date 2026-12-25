// ALLE regler og tal. Tallene kommer fra iPhone-udgaven. Ret her, og kør "node --test".
// Nyhedstekster og deres kurseffekter ligger i nyheder.js.
(function (g) {
'use strict';
var R = {
  startKontant: 100000,
  spillere: [1, 2, 3, 4],
  runder: [8, 15, 25, 40],
  standardRunder: 15,
  kategorier: ['Aktier', 'Krypto', 'Råvarer', 'Obligationer', 'Ejendomme', 'Eksotisk', 'Startups'],
  udbytte: { 'Aktier': 0.8, 'Obligationer': 1.5, 'Ejendomme': 1.2 },   // % pr. runde
  // Grunddrift i % pr. runde. Rækkefølge som "kategorier" ovenfor.
  faser: {
    boom:          { navn: 'Højkonjunktur', drift: [2.5, 4.0, 1.5, -0.3, 2.0, 2.5, 5.0],      maal: [3.5, 2.5, 3.0] },
    overophedning: { navn: 'Overophedning', drift: [1.0, 6.0, 3.0, -1.0, 1.0, 3.5, 3.0],      maal: [5.0, 5.5, 2.0] },
    krise:         { navn: 'Krise',         drift: [-6.0, -12.0, -2.0, 1.5, -4.0, -5.0, -15.0], maal: [5.5, 6.0, -2.5] },
    recession:     { navn: 'Recession',     drift: [-2.0, -3.0, -1.0, 2.0, -2.0, -2.0, -5.0],  maal: [2.0, 1.5, -0.5] },
    opsving:       { navn: 'Opsving',       drift: [3.0, 5.0, 2.0, 0.5, 2.5, 1.5, 6.0],       maal: [1.5, 1.8, 2.0] }
  },
  faseraekke: ['boom', 'overophedning', 'krise', 'recession', 'opsving'],
  // [navn, kategori, startkurs, udsving, beskrivelse]
  aktiver: [
    ['NordTech A/S', 'Aktier', 850, 4.5, 'Skandinavisk tech-gigant'],
    ['MediPharm', 'Aktier', 420, 5.0, 'Pharma med pipeline i fedmemedicin'],
    ['Københavns Bank', 'Aktier', 195, 4.0, 'Storbank, renteafhængig'],
    ['DefendCorp', 'Aktier', 540, 5.0, 'Forsvarsindustri'],
    ['LuxBrands', 'Aktier', 1250, 5.0, 'Luksusvarer, eksponeret mod Asien'],
    ['Bitcoin', 'Krypto', 65000, 9.0, 'Den største kryptovaluta'],
    ['Ethereum', 'Krypto', 3400, 10.0, 'Smart contracts-platform'],
    ['DogeMoon', 'Krypto', 0.12, 25.0, 'Meme-coin, ekstrem volatilitet'],
    ['Guld', 'Råvarer', 14500, 2.5, 'Sikker havn i krisetider'],
    ['Brent Olie', 'Råvarer', 580, 5.5, 'Nordsø-olie pr. tønde'],
    ['Naturgas', 'Råvarer', 24, 8.0, 'Europæisk gaspris'],
    ['Hvede', 'Råvarer', 1650, 6.0, 'Fødevareråvare'],
    ['Lithium', 'Råvarer', 105, 7.5, 'Batterimetal'],
    ['Danske Stat 10Y', 'Obligationer', 98.5, 1.0, 'Statsobligation, lav risiko'],
    ['Erhvervsobl. IG', 'Obligationer', 102, 1.5, 'Investment grade virksomheder'],
    ['BoligInvest Kbh', 'Ejendomme', 2400, 2.5, 'Boligejendomme i København'],
    ['KontorTårn A/S', 'Ejendomme', 1150, 3.5, 'Kontorejendomme'],
    ['FerieResort', 'Ejendomme', 450, 5.0, 'Ferieudlejning Sydeuropa'],
    ['Samtidskunst', 'Eksotisk', 50000, 8.0, 'Blue chip-kunstværker'],
    ['Bourgogne Vin', 'Eksotisk', 12000, 5.0, 'Grand Cru årgangsvin'],
    ['Single Malt', 'Eksotisk', 8500, 4.5, 'Sjælden whisky'],
    ['SportsRights', 'Eksotisk', 670, 9.0, 'TV-rettigheder til fodbold'],
    ['BioGen Seed', 'Startups', 10, 30.0, 'Tidlig fase biotech — alt eller intet'],
    ['FinApp Growth', 'Startups', 145, 12.0, 'Fintech i vækstfase'],
    ['RoboLogistics', 'Startups', 520, 8.0, 'Pre-IPO robotvirksomhed'],
    ['QuantumLeap', 'Startups', 35, 28.0, 'Kvantecomputer-startup — alt eller intet'],
    ['NeuroLink Labs', 'Startups', 78, 24.0, 'Hjerne-computer-interface, vild risiko']
  ],
  kurs: { minimum: 0.05, maxFald: -60, maxStigning: 120, baghistorik: 12, baghistorikDaempning: 0.6 },
  smitte: { graense: 8, andel: 0.25 },
  // Lån: højst maxAndel af egne penge (formuen uden det lånte). Rækker kontanterne ikke til en regning
  // eller rente, lægges resten på lånet.
  laan: { beloeb: 25000, maxAndel: 0.5, renteDel: 0.5, tvangGraense: 0.6, tvangMaal: 0.5 },
  diamantFald: -25,
  storNyhedChance: 7 / 24,        // pr. runde
  smaaNyheder: [2, 4],
  rygteChance: 0.55,
  kaedeChance: 0.30,
  haendelseChance: 0.30,
  // Nyhedskæder: varsel nu, virkning næste runde
  kaeder: [
    ['Centralbanken varsler mulig rentestigning til næste møde.', 'RENTESTIGNING BEKRÆFTET', { 'Obligationer': -4, 'Ejendomme': -5, 'Københavns Bank': 4 }],
    ['Rygter om kommende regulering af kryptomarkedet vokser.', 'KRYPTOREGULERING VEDTAGET', { 'Krypto': -14, 'Bitcoin': -8 }],
    ['Analytikere advarer om overophedet teknologisektor.', 'TECH-KORREKTION RAMMER', { 'NordTech A/S': -10, 'QuantumLeap': -15, 'Startups': -8 }],
    ['Spændinger optrapper mellem stormagter.', 'KONFLIKT BRYDER UD', { 'DefendCorp': 12, 'Brent Olie': 10, 'Guld': 6, 'Aktier': -5 }],
    ['OPEC signalerer mulig produktionsændring.', 'OPEC SKÆRER KRAFTIGT', { 'Brent Olie': 14, 'Naturgas': 8 }],
    ['Positive signaler om kommende medicinsk godkendelse.', 'MEDICIN GODKENDT', { 'MediPharm': 16, 'BioGen Seed': 20 }]
  ],
  // Personlige begivenhedskort. kr = fast beløb, andel = andel af nettoformuen.
  haendelser: [
    { titel: 'ARV FRA TANTE ODA', tekst: 'Din grandtante efterlod dig et pænt beløb. Ære være hendes minde.', kr: 25000 },
    { titel: 'SKATTESMÆK', tekst: 'SKAT har kigget dine fradrag efter i sømmene. Du betaler 10% af din formue.', andel: -0.10 },
    { titel: 'LOTTOGEVINST', tekst: 'Fem rigtige! Ikke nok til at stoppe med at arbejde, men alligevel.', kr: 10000 },
    { titel: 'BILEN BRØD SAMMEN', tekst: 'Gearkassen står ikke til at redde. Værkstedet sender en klækkelig regning.', kr: -8000 },
    { titel: 'UVENTET BONUS', tekst: 'Din gamle arbejdsgiver udbetaler en overset feriepenge-bonus.', kr: 15000 },
    { titel: 'TANDLÆGEREGNING', tekst: 'En rodbehandling kom på tværs af budgettet.', kr: -5000 }
  ],
  ai: {
    pensionist: { navn: 'Den forsigtige pensionist', tekst: 'Obligationer, guld og solide aktier. Sælger ved uro.', buffer: 0.15,
      vaegte: { 'Obligationer': 0.40, 'Råvarer': 0.20, 'Aktier': 0.25, 'Ejendomme': 0.15 } },
    gambler: { navn: 'Krypto-gambleren', tekst: 'Højrisiko hele vejen. Krypto, startups og eksotiske aktiver.', buffer: 0.02,
      vaegte: { 'Krypto': 0.45, 'Startups': 0.25, 'Eksotisk': 0.20, 'Aktier': 0.10 } },
    hedgefond: { navn: 'Den analytiske hedgefond', tekst: 'Diversificeret og reagerer rationelt på makro og nyheder.', buffer: 0.08,
      vaegte: null }
  },
  standardAi: 'hedgefond',
  hedgefondVaegte: {
    boom: { 'Aktier': 0.35, 'Startups': 0.15, 'Ejendomme': 0.15, 'Krypto': 0.15, 'Eksotisk': 0.10, 'Råvarer': 0.10 },
    overophedning: { 'Råvarer': 0.30, 'Eksotisk': 0.20, 'Aktier': 0.15, 'Obligationer': 0.35 },
    krise: { 'Obligationer': 0.55, 'Råvarer': 0.35, 'Aktier': 0.10 },
    recession: { 'Obligationer': 0.55, 'Råvarer': 0.20, 'Aktier': 0.25 },
    opsving: { 'Aktier': 0.40, 'Startups': 0.15, 'Krypto': 0.15, 'Ejendomme': 0.20, 'Råvarer': 0.10 }
  },
  pensionistUndgaar: ['Aktier', 'Krypto', 'Startups', 'Eksotisk'],   // sælges og købes ikke i krise
  aiStopTab: -12,
  aiGevinst: { hop: 20, chance: 0.6 },
  aiMinKoeb: 500,
  handelsmaskine: 10
};
if (typeof module !== 'undefined') module.exports = R; else g.REGLER = R;
})(this);
