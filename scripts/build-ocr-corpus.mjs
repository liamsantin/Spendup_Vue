/**
 * Fabrique le corpus de test du lot 4 (lecture des documents) : tickets, QR-factures, certificats de salaire,
 * polices, certificats LPP et décisions « scannées ». Chaque document est une image SVG accompagnée de ses valeurs
 * attendues dans `manifest.json`. Tout est fictif : noms, adresses, IBAN (sommes de contrôle justes, comptes
 * inventés) et montants. Le tirage est déterministe : relancer le script redonne les mêmes fichiers.
 *
 * Les documents réels anonymisés (mesures, décision D5) restent hors Git, sur kDrive.
 * Le code-barres Swissdec n'est pas fabriqué : sa spécification n'est pas encore obtenue (D9).
 *
 * Usage : node scripts/build-ocr-corpus.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(here, '../src/features/ocr/__tests__/corpus');

// ---------------------------------------------------------------------------------------------------------------
// Tirage déterministe

let seed = 20261207;
function random() {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
}
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (min, max) => min + Math.floor(random() * (max - min + 1));
const digits = (count) => Array.from({ length: count }, () => between(0, 9)).join('');
const cents = (min, max) => Math.round((min + random() * (max - min)) * 100) / 100;

// ---------------------------------------------------------------------------------------------------------------
// Sommes de contrôle suisses

/** Reste modulo 97 d'un grand nombre écrit en chiffres. */
function mod97(numeric) {
    let rest = 0;
    for (const c of numeric) rest = (rest * 10 + Number(c)) % 97;
    return rest;
}

/** Lettres → nombres (A = 10 … Z = 35), comme pour l'IBAN et la référence ISO 11649. */
const lettersToDigits = (text) => text.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));

/** IBAN suisse à partir de l'identifiant d'institution (5 chiffres) et du compte (12 caractères). */
export function swissIban(iid, account) {
    const bban = iid + account;
    const check = 98 - mod97(lettersToDigits(bban + 'CH00'));
    return 'CH' + String(check).padStart(2, '0') + bban;
}

/** Chiffre de contrôle modulo 10 récursif (référence QRR). */
export function mod10Recursive(number) {
    const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
    let carry = 0;
    for (const c of number) carry = table[(carry + Number(c)) % 10];
    return String((10 - carry) % 10);
}

/** Référence créancier ISO 11649 (`RF…`). */
export function scorReference(base) {
    const check = 98 - mod97(lettersToDigits(base + 'RF00'));
    return 'RF' + String(check).padStart(2, '0') + base;
}

// ---------------------------------------------------------------------------------------------------------------
// Rendu SVG

const escapeXml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Page blanche avec des lignes de texte ; `scanned` ajoute un léger tour et un grain de numérisation. */
function page({ width, height, lines, extra = '', scanned = false, font = 'Helvetica, Arial, sans-serif' }) {
    const text = lines
        .map(
            (l) =>
                `<text x="${l.x}" y="${l.y}" font-size="${l.size ?? 14}"${l.bold ? ' font-weight="bold"' : ''}${
                    l.anchor ? ` text-anchor="${l.anchor}"` : ''
                }>${escapeXml(l.text)}</text>`
        )
        .join('\n    ');
    const filter = scanned
        ? `<filter id="scan"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="3"/><feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.55  0 0 0 0 0.52  0 0 0 0.18 0"/><feBlend in="SourceGraphic" mode="multiply"/></filter>`
        : '';
    const transform = scanned ? ` transform="rotate(${(random() * 2.4 - 1.2).toFixed(2)} ${width / 2} ${height / 2})"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>${filter}</defs>
  <rect width="100%" height="100%" fill="${scanned ? '#f4f2ec' : '#ffffff'}"/>
  <g font-family="${font}" fill="#111"${transform}${scanned ? ' filter="url(#scan)"' : ''}>
    ${text}
    ${extra}
  </g>
</svg>
`;
}

/** Colonnes de texte à la suite : `rows` = [[gauche, droite], …] à partir de `y`. */
function rows(entries, { y, left = 60, right, step = 22, size = 14 }) {
    return entries.flatMap(([label, value], i) => {
        const line = [{ x: left, y: y + i * step, text: label, size }];
        if (value !== undefined && value !== '') line.push({ x: right, y: y + i * step, text: value, size, anchor: 'end' });
        return line;
    });
}

const chf = (value) => {
    const [int, dec] = value.toFixed(2).split('.');
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, "'") + '.' + dec;
};

// ---------------------------------------------------------------------------------------------------------------
// Données fictives

const towns = [
    ['1200', 'Genève'],
    ['1003', 'Lausanne'],
    ['2000', 'Neuchâtel'],
    ['2800', 'Delémont'],
    ['1700', 'Fribourg'],
    ['1950', 'Sion'],
    ['3011', 'Bern'],
    ['8001', 'Zürich'],
    ['6900', 'Lugano']
];
const streets = ['Rue des Tilleuls', 'Chemin du Verger', 'Avenue des Alpes', 'Rue du Marché', 'Bahnhofstrasse', 'Via Cantonale'];
const shops = [
    'Épicerie du Coin',
    'Boulangerie Lune',
    'Marché Vert',
    'Café des Arcades',
    'Kiosque Central',
    'Pharmacie Exemple',
    'Bäckerei Muster',
    'Drogheria Esempio'
];
const creditors = [
    'Services Exemple SA',
    'Énergie Fictive SA',
    'Télécom Démo Sàrl',
    'Garage du Test',
    'Cabinet Modèle',
    'Régie Immobilière Fictive'
];
const insurers = ['Assurance Fictive SA', 'Caisse Maladie Exemple', 'Prévoyance Démo'];
const employers = ['Atelier Exemple Sàrl', 'Commune de Testville', 'Société Fictive SA', 'Imprimerie Modèle SA'];
const person = { name: 'Camille Exemple', street: 'Rue de la Démo', number: '12', postCode: '2800', town: 'Delémont' };
const address = () => {
    const [postCode, town] = pick(towns);
    return { street: pick(streets), number: String(between(1, 80)), postCode, town };
};

/** Date au hasard en 2026, `AAAA-MM-JJ`. */
const isoDate = () => `2026-${String(between(1, 11)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`;
const swissDate = (iso, style) => {
    const [y, m, d] = iso.split('-');
    if (style === 'short') return `${d}.${m}.${y.slice(2)}`;
    if (style === 'slash') return `${d}/${m}/${y}`;
    if (style === 'iso') return iso;
    return `${d}.${m}.${y}`;
};

const manifest = [];
function save(kind, id, svg, expected) {
    const file = `${kind}/${id}.svg`;
    fs.mkdirSync(path.join(output, kind), { recursive: true });
    fs.writeFileSync(path.join(output, file), svg);
    manifest.push({ id, kind, file, expected });
}

// ---------------------------------------------------------------------------------------------------------------
// Tickets (20) : total et date, avec pièges (sous-total, TVA, rendu, plusieurs langues)

const receiptWords = [
    { total: 'TOTAL CHF', sub: 'Sous-total', vat: 'TVA 8.1%', paid: 'Carte', change: 'Rendu', date: 'Date' },
    { total: 'Summe CHF', sub: 'Zwischensumme', vat: 'MWST 8.1%', paid: 'Karte', change: 'Rückgeld', date: 'Datum' },
    { total: 'Totale CHF', sub: 'Subtotale', vat: 'IVA 8.1%', paid: 'Contanti', change: 'Resto', date: 'Data' },
    { total: 'Montant à payer', sub: 'Sous total', vat: 'dont TVA 2.6%', paid: 'Espèces', change: 'Rendu', date: 'Le' }
];
for (let i = 1; i <= 20; i++) {
    const words = receiptWords[(i - 1) % receiptWords.length];
    const date = isoDate();
    const dateStyle = pick(['dot', 'short', 'slash', 'iso']);
    const items = Array.from({ length: between(2, 7) }, () => [
        pick(['Pain', 'Lait 1l', 'Café', 'Pommes', 'Fromage', 'Brot', 'Pasta', 'Journal', 'Savon']),
        cents(1, 25)
    ]);
    if (i % 7 === 0) items.push(['Écran exemple', cents(900, 1500)]);
    const total = Math.round(items.reduce((sum, [, v]) => sum + v, 0) * 100) / 100;
    const cash = i % 3 === 0 ? Math.ceil(total / 10) * 10 + 10 : null;
    const comma = i % 4 === 2;
    const fmt = (v) => (comma ? chf(v).replace('.', ',') : chf(v));
    const shop = pick(shops);
    const where = address();
    const lines = [
        { x: 200, y: 40, text: shop, size: 18, bold: true, anchor: 'middle' },
        { x: 200, y: 62, text: `${where.street} ${where.number}, ${where.postCode} ${where.town}`, size: 12, anchor: 'middle' },
        {
            x: 30,
            y: 95,
            text: `${words.date} ${swissDate(date, dateStyle)}  ${String(between(7, 20)).padStart(2, '0')}:${String(between(0, 59)).padStart(2, '0')}`,
            size: 13
        },
        ...rows(
            items.map(([label, v]) => [label, fmt(v)]),
            { y: 130, left: 30, right: 370, size: 13 }
        )
    ];
    let y = 130 + items.length * 22 + 15;
    lines.push({ x: 30, y: y - 12, text: '--------------------------------------------', size: 12 });
    lines.push(...rows([[words.sub, fmt(total)]], { y, left: 30, right: 370, size: 13 }));
    lines.push(...rows([[words.total, fmt(total)]], { y: y + 26, left: 30, right: 370, size: 17 }).map((l) => ({ ...l, bold: true })));
    lines.push(...rows([[words.vat, fmt(Math.round(total * 0.075 * 100) / 100)]], { y: y + 54, left: 30, right: 370, size: 12 }));
    if (cash)
        lines.push(
            ...rows(
                [
                    [words.paid, fmt(cash)],
                    [words.change, fmt(cash - total)]
                ],
                { y: y + 80, left: 30, right: 370, size: 13 }
            )
        );
    lines.push({ x: 200, y: y + 140, text: `N° ${digits(10)}  Caisse ${between(1, 9)}`, size: 11, anchor: 'middle' });
    lines.push({ x: 200, y: y + 160, text: 'Merci de votre visite', size: 12, anchor: 'middle' });
    save(
        'tickets',
        `ticket-${String(i).padStart(2, '0')}`,
        page({ width: 400, height: y + 190, lines, scanned: i % 5 === 0, font: i % 2 ? 'Courier New, monospace' : undefined }),
        {
            amount: total,
            date
        }
    );
}

// ---------------------------------------------------------------------------------------------------------------
// QR-factures (10) : la moitié avec QR-IBAN + QRR, l'autre avec IBAN + SCOR ; la moitié avec informations S1

/** Contenu du QR suisse (version 0200, adresses structurées). */
function swissQrPayload(bill) {
    const addressLines = (a) => ['S', a.name, a.street, a.number, a.postCode, a.town, 'CH'];
    return [
        'SPC',
        '0200',
        '1',
        bill.iban,
        ...addressLines(bill.creditor),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        bill.amount === null ? '' : bill.amount.toFixed(2),
        bill.currency,
        ...addressLines(person),
        bill.referenceType,
        bill.reference,
        bill.message,
        'EPD',
        bill.billInformation ?? ''
    ].join('\r\n');
}

/** Croix suisse au centre du QR (7 × 7 mm sur 46 × 46 mm). */
function swissCross(x, y, size) {
    const s = size * (7 / 46);
    const cx = x + size / 2 - s / 2;
    const cy = y + size / 2 - s / 2;
    const bar = s * 0.6;
    const thick = s * 0.19;
    return `<rect x="${cx}" y="${cy}" width="${s}" height="${s}" fill="#fff"/><rect x="${cx + s * 0.06}" y="${cy + s * 0.06}" width="${s * 0.88}" height="${s * 0.88}" fill="#000"/><rect x="${cx + (s - thick) / 2}" y="${cy + (s - bar) / 2}" width="${thick}" height="${bar}" fill="#fff"/><rect x="${cx + (s - bar) / 2}" y="${cy + (s - thick) / 2}" width="${bar}" height="${thick}" fill="#fff"/>`;
}

async function qrMatrix(text, x, y, size) {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cell = size / count;
    let rects = '';
    for (let r = 0; r < count; r++)
        for (let c = 0; c < count; c++)
            if (qr.modules.get(r, c))
                rects += `<rect x="${(x + c * cell).toFixed(2)}" y="${(y + r * cell).toFixed(2)}" width="${(cell + 0.02).toFixed(2)}" height="${(cell + 0.02).toFixed(2)}"/>`;
    return `<g fill="#000">${rects}</g>${swissCross(x, y, size)}`;
}

const formatIban = (iban) => iban.replace(/(.{4})/g, '$1 ').trim();
const formatQrr = (ref) =>
    ref.slice(0, 2) +
    ' ' +
    ref
        .slice(2)
        .replace(/(.{5})/g, '$1 ')
        .trim();

for (let i = 1; i <= 10; i++) {
    const qrIban = i % 2 === 1;
    const creditor = { name: pick(creditors), ...address() };
    const iban = qrIban
        ? swissIban(String(between(30000, 31999)), digits(12))
        : swissIban(String(between(1000, 9999)).padStart(5, '0'), digits(12));
    const reference = qrIban
        ? (() => {
              const base = digits(26);
              return base + mod10Recursive(base);
          })()
        : scorReference('FACT' + digits(8));
    const amount = i === 6 ? null : cents(20, 2400);
    const currency = i === 8 ? 'EUR' : 'CHF';
    const invoiceDate = isoDate();
    const invoiceNumber = `F-${digits(6)}`;
    const days = pick([10, 20, 30]);
    const withS1 = i <= 5;
    const [y, m, d] = invoiceDate.split('-');
    const billInformation = withS1 ? `//S1/10/${invoiceNumber}/11/${y.slice(2)}${m}${d}/40/0:${days}` : null;
    const due = new Date(Date.UTC(+y, +m - 1, +d + days)).toISOString().slice(0, 10);
    const message = `Facture ${invoiceNumber}`;
    const bill = { iban, creditor, amount, currency, referenceType: qrIban ? 'QRR' : 'SCOR', reference, message, billInformation };
    const payload = swissQrPayload(bill);
    const top = 560;
    const lines = [
        { x: 60, y: 70, text: creditor.name, size: 20, bold: true },
        { x: 60, y: 94, text: `${creditor.street} ${creditor.number}, ${creditor.postCode} ${creditor.town}`, size: 13 },
        { x: 480, y: 150, text: person.name, size: 14 },
        { x: 480, y: 170, text: `${person.street} ${person.number}`, size: 14 },
        { x: 480, y: 190, text: `${person.postCode} ${person.town}`, size: 14 },
        { x: 60, y: 250, text: `Facture ${invoiceNumber}`, size: 20, bold: true },
        { x: 60, y: 280, text: `Date : ${swissDate(invoiceDate)}`, size: 14 },
        { x: 60, y: 302, text: `Payable jusqu'au ${swissDate(due)} (${days} jours net)`, size: 14 },
        ...rows(
            [
                ['Prestations', amount === null ? '' : chf(amount)],
                ['Total ' + currency, amount === null ? 'selon décompte' : chf(amount)]
            ],
            { y: 350, right: 734, size: 15 }
        ),
        // Section paiement (récépissé + partie paiement)
        { x: 20, y: top + 30, text: 'Récépissé', size: 16, bold: true },
        { x: 20, y: top + 55, text: 'Compte / Payable à', size: 9, bold: true },
        { x: 20, y: top + 70, text: formatIban(iban), size: 10 },
        { x: 20, y: top + 84, text: creditor.name, size: 10 },
        { x: 20, y: top + 112, text: 'Référence', size: 9, bold: true },
        { x: 20, y: top + 126, text: qrIban ? formatQrr(reference) : reference.replace(/(.{4})/g, '$1 ').trim(), size: 10 },
        { x: 20, y: top + 230, text: 'Monnaie   Montant', size: 9, bold: true },
        { x: 20, y: top + 246, text: `${currency}       ${amount === null ? '' : chf(amount)}`, size: 11 },
        { x: 236, y: top + 30, text: 'Section paiement', size: 16, bold: true },
        { x: 236, y: top + 310, text: 'Monnaie   Montant', size: 9, bold: true },
        { x: 236, y: top + 326, text: `${currency}       ${amount === null ? '' : chf(amount)}`, size: 11 },
        { x: 500, y: top + 30, text: 'Compte / Payable à', size: 9, bold: true },
        { x: 500, y: top + 45, text: formatIban(iban), size: 10 },
        { x: 500, y: top + 59, text: creditor.name, size: 10 },
        { x: 500, y: top + 73, text: `${creditor.street} ${creditor.number}`, size: 10 },
        { x: 500, y: top + 87, text: `${creditor.postCode} ${creditor.town}`, size: 10 },
        { x: 500, y: top + 115, text: 'Référence', size: 9, bold: true },
        { x: 500, y: top + 130, text: qrIban ? formatQrr(reference) : reference.replace(/(.{4})/g, '$1 ').trim(), size: 10 },
        { x: 500, y: top + 158, text: 'Informations supplémentaires', size: 9, bold: true },
        { x: 500, y: top + 173, text: message, size: 10 },
        ...(billInformation ? [{ x: 500, y: top + 187, text: billInformation, size: 10 }] : [])
    ];
    const extra = `<line x1="0" y1="${top}" x2="794" y2="${top}" stroke="#000" stroke-dasharray="4 3"/><line x1="220" y1="${top}" x2="220" y2="1123" stroke="#000" stroke-dasharray="4 3"/>${await qrMatrix(payload, 236, top + 50, 174)}`;
    save(
        'qr-factures',
        `qr-facture-${String(i).padStart(2, '0')}`,
        page({ width: 794, height: 1123, lines, extra, scanned: i === 9 || i === 10 }),
        {
            payload,
            iban,
            creditorName: creditor.name,
            amount,
            currency,
            referenceType: bill.referenceType,
            reference,
            message,
            billInformation,
            invoiceNumber: withS1 ? invoiceNumber : null,
            invoiceDate: withS1 ? invoiceDate : null,
            paymentDays: withS1 ? days : null,
            dueDate: due,
            dueDateSource: withS1 ? 'S1' : 'texte'
        }
    );
}

// ---------------------------------------------------------------------------------------------------------------
// Certificats de salaire (5) : formulaire 11 lu par numéro de case ; aucun code Swissdec (D9)

for (let i = 1; i <= 5; i++) {
    const employer = { name: pick(employers), ...address() };
    const gross = cents(42000, 140000);
    const social = Math.round(gross * 0.064 * 100) / 100;
    const lpp = Math.round(gross * cents(0.04, 0.09) * 100) / 100;
    const buyIn = i === 3 ? cents(2000, 15000) : 0;
    const net = Math.round((gross - social - lpp - buyIn) * 100) / 100;
    const expenses = i % 2 === 0 ? cents(1200, 4800) : 0;
    const boxes = [
        ['1.', 'Salaire / Rente', gross],
        ['2.1', 'Prestations salariales accessoires : pension et logement', 0],
        ['3.', 'Prestations non périodiques', 0],
        ['7.', 'Autres prestations', 0],
        ['8.', 'Salaire brut total / Rente', gross],
        ['9.', 'Cotisations AVS/AI/APG/AC/AANP', social],
        ['10.1', 'Prévoyance professionnelle 2e pilier : cotisations ordinaires', lpp],
        ['10.2', 'Prévoyance professionnelle 2e pilier : rachats', buyIn],
        ['11.', 'Salaire net', net],
        ['13.1.1', 'Frais effectifs : voyage, repas, nuitées', expenses]
    ];
    const lines = [
        { x: 60, y: 60, text: 'Certificat de salaire', size: 20, bold: true },
        { x: 60, y: 84, text: 'Formulaire 11 — Année 2026', size: 13 },
        { x: 60, y: 120, text: `Période du 01.01.2026 au 31.12.2026`, size: 13 },
        { x: 480, y: 120, text: person.name, size: 13 },
        { x: 480, y: 138, text: `${person.street} ${person.number}`, size: 13 },
        { x: 480, y: 156, text: `${person.postCode} ${person.town}`, size: 13 },
        ...boxes.flatMap(([box, label, value], index) => [
            { x: 60, y: 210 + index * 30, text: box, size: 13, bold: true },
            { x: 120, y: 210 + index * 30, text: label, size: 13 },
            { x: 734, y: 210 + index * 30, text: value ? chf(value) : '', size: 13, anchor: 'end' }
        ]),
        { x: 60, y: 540, text: '15. Observations', size: 13, bold: true },
        { x: 120, y: 562, text: i === 4 ? 'Gratification incluse au chiffre 1.' : '', size: 12 },
        {
            x: 60,
            y: 640,
            text: `Employeur : ${employer.name}, ${employer.street} ${employer.number}, ${employer.postCode} ${employer.town}`,
            size: 12
        },
        { x: 60, y: 662, text: `Lieu et date : ${employer.town}, 15.01.2027`, size: 12 }
    ];
    save(
        'certificats-salaire',
        `certificat-salaire-${String(i).padStart(2, '0')}`,
        page({ width: 794, height: 760, lines, scanned: i >= 4 }),
        {
            employer: employer.name,
            swissdecCode: false,
            boxes: Object.fromEntries(boxes.map(([box, , value]) => [box.replace(/\.$/, ''), value]))
        }
    );
}

// ---------------------------------------------------------------------------------------------------------------
// Polices d'assurance (5) : assureur, numéro, prime annuelle, échéance, franchise

const policyKinds = [
    'Assurance ménage',
    'Responsabilité civile privée',
    'Assurance véhicule',
    'Assurance maladie complémentaire',
    'Assurance bâtiment'
];
for (let i = 1; i <= 5; i++) {
    const insurer = pick(insurers);
    const number = `${between(10, 99)}.${digits(6)}.${between(1, 9)}`;
    const premium = cents(90, 1800);
    const start = `2026-${String(between(1, 12)).padStart(2, '0')}-01`;
    const end = `${2026 + between(1, 4)}-${start.slice(5)}`;
    const deductible = pick([0, 200, 300, 500, 1000]);
    const lines = [
        { x: 60, y: 70, text: insurer, size: 20, bold: true },
        { x: 480, y: 150, text: person.name, size: 14 },
        { x: 480, y: 170, text: `${person.street} ${person.number}`, size: 14 },
        { x: 480, y: 190, text: `${person.postCode} ${person.town}`, size: 14 },
        { x: 60, y: 260, text: `Police ${policyKinds[i - 1]}`, size: 20, bold: true },
        ...rows(
            [
                ['Numéro de police', number],
                ['Début du contrat', swissDate(start)],
                ['Échéance du contrat', swissDate(end)],
                ['Franchise', deductible ? `CHF ${chf(deductible)}` : 'aucune'],
                ['Prime annuelle (timbre compris)', `CHF ${chf(premium)}`],
                ['Paiement', 'annuel']
            ],
            { y: 310, right: 734, step: 28, size: 14 }
        ),
        { x: 60, y: 520, text: 'Conditions générales, édition 2026. Ce document est fictif.', size: 11 }
    ];
    save('polices', `police-${String(i).padStart(2, '0')}`, page({ width: 794, height: 600, lines, scanned: i === 5 }), {
        insurer,
        policyNumber: number,
        annualPremium: premium,
        start,
        end,
        deductible
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Certificats LPP (5) : avoir de vieillesse, rachat possible, rente projetée

for (let i = 1; i <= 5; i++) {
    const fund = `Caisse de pension ${pick(['Exemple', 'Démo', 'Modèle', 'Fictive'])}`;
    const assets = cents(20000, 420000);
    const buyIn = cents(0, 180000);
    const pension = cents(8000, 42000);
    const capital = cents(150000, 800000);
    const insuredSalary = cents(30000, 110000);
    const lines = [
        { x: 60, y: 70, text: fund, size: 20, bold: true },
        { x: 60, y: 130, text: 'Certificat de prévoyance au 01.01.2027', size: 18, bold: true },
        { x: 480, y: 170, text: person.name, size: 14 },
        ...rows(
            [
                ['Salaire assuré', `CHF ${chf(insuredSalary)}`],
                ['Avoir de vieillesse au 31.12.2026', `CHF ${chf(assets)}`],
                ['Rachat maximal possible', `CHF ${chf(buyIn)}`],
                ['Rente de vieillesse projetée à 65 ans', `CHF ${chf(pension)}`],
                ['Capital de vieillesse projeté à 65 ans', `CHF ${chf(capital)}`]
            ],
            { y: 240, right: 734, step: 30, size: 14 }
        )
    ];
    save('certificats-lpp', `certificat-lpp-${String(i).padStart(2, '0')}`, page({ width: 794, height: 460, lines, scanned: i >= 4 }), {
        fund,
        insuredSalary,
        retirementAssets: assets,
        maxBuyIn: buyIn,
        projectedPension: pension,
        projectedCapital: capital
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Décisions de taxation scannées (3)

for (let i = 1; i <= 3; i++) {
    const income = cents(40000, 160000);
    const wealth = cents(0, 400000);
    const cantonal = cents(2000, 20000);
    const federal = cents(100, 6000);
    const lines = [
        { x: 60, y: 70, text: 'Service des contributions — Canton Exemple', size: 16, bold: true },
        { x: 60, y: 130, text: 'Décision de taxation 2025', size: 20, bold: true },
        { x: 480, y: 170, text: person.name, size: 14 },
        ...rows(
            [
                ['Revenu imposable', `${chf(income)}`],
                ['Fortune imposable', `${chf(wealth)}`],
                ['Impôt cantonal et communal', `${chf(cantonal)}`],
                ['Impôt fédéral direct', `${chf(federal)}`],
                ['Total', `${chf(Math.round((cantonal + federal) * 100) / 100)}`]
            ],
            { y: 240, right: 734, step: 30, size: 14 }
        ),
        { x: 60, y: 450, text: `Notifiée le ${swissDate(isoDate())}. Délai de réclamation : 30 jours.`, size: 12 }
    ];
    save('decisions', `decision-${String(i).padStart(2, '0')}`, page({ width: 794, height: 520, lines, scanned: true }), {
        taxableIncome: income,
        taxableWealth: wealth,
        cantonalTax: cantonal,
        federalTax: federal
    });
}

fs.writeFileSync(
    path.join(output, 'manifest.json'),
    JSON.stringify({ generatedBy: 'scripts/build-ocr-corpus.mjs', documents: manifest }, null, 4) + '\n'
);
console.log(`${manifest.length} documents écrits dans ${path.relative(process.cwd(), output)}`);
