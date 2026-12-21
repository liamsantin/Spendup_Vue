/**
 * Calculs de couleur du moteur de thèmes, repris à l'identique de Vuetify 3.12 (`vuetify/lib/util/colorUtils.js`,
 * `color/transformSRGB.js`, `color/APCA.js`) pour produire les mêmes variables (sortie de Vuetify, phase 1.2).
 * Seules les formes utilisées par nos thèmes sont prises en charge : `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` et entier.
 */

export interface RGB {
    r: number;
    g: number;
    b: number;
}

/** Couleur hexadécimale ou entière en composantes 0 à 255 (comme `parseColor` de Vuetify). */
export function parseColor(color: string | number): RGB {
    if (typeof color === 'number') {
        return { r: (color & 0xff0000) >> 16, g: (color & 0xff00) >> 8, b: color & 0xff };
    }
    let hex = color.startsWith('#') ? color.slice(1) : color;
    if (!/^[0-9a-f]+$/i.test(hex) || ![3, 4, 6, 8].includes(hex.length)) {
        throw new TypeError(`Couleur de thème non prise en charge : ${color} (attendu : #rgb, #rgba, #rrggbb ou #rrggbbaa)`);
    }
    if (hex.length <= 4) {
        hex = hex
            .split('')
            .map((char) => char + char)
            .join('');
    }
    return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
}

const SRGB_REVERSE_MATRIX = [
    [0.4124, 0.3576, 0.1805],
    [0.2126, 0.7152, 0.0722],
    [0.0193, 0.1192, 0.9505]
] as const;

function srgbReverseTransform(c: number): number {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminance relative (composante Y de XYZ), comme `getLuma` de Vuetify. */
export function getLuma(color: string | number): number {
    const { r, g, b } = parseColor(color);
    const lr = srgbReverseTransform(r / 255);
    const lg = srgbReverseTransform(g / 255);
    const lb = srgbReverseTransform(b / 255);
    const row = SRGB_REVERSE_MATRIX[1];
    return row[0] * lr + row[1] * lg + row[2] * lb;
}

/* APCA (WCAG 3), constantes et formule de Vuetify. */
const MAIN_TRC = 2.4;
const R_CO = 0.2126729;
const G_CO = 0.7151522;
const B_CO = 0.072175;
const NORM_BG = 0.55;
const NORM_TXT = 0.58;
const REV_TXT = 0.57;
const REV_BG = 0.62;
const BLK_THRS = 0.03;
const BLK_CLMP = 1.45;
const DELTA_Y_MIN = 0.0005;
const SCALE_BOW = 1.25;
const SCALE_WOB = 1.25;
const LO_CON_THRESH = 0.078;
const LO_CON_FACTOR = 12.82051282051282;
const LO_CON_OFFSET = 0.06;
const LO_CLIP = 0.001;

function apcaLuminance({ r, g, b }: RGB): number {
    return (r / 255) ** MAIN_TRC * R_CO + (g / 255) ** MAIN_TRC * G_CO + (b / 255) ** MAIN_TRC * B_CO;
}

/** Contraste APCA d'un texte sur un fond (−108 à 106), comme `APCAcontrast` de Vuetify. */
export function apcaContrast(text: RGB, background: RGB): number {
    let yTxt = apcaLuminance(text);
    let yBg = apcaLuminance(background);
    if (yTxt <= BLK_THRS) yTxt += (BLK_THRS - yTxt) ** BLK_CLMP;
    if (yBg <= BLK_THRS) yBg += (BLK_THRS - yBg) ** BLK_CLMP;
    if (Math.abs(yBg - yTxt) < DELTA_Y_MIN) return 0.0;
    let output: number;
    if (yBg > yTxt) {
        const sapc = (yBg ** NORM_BG - yTxt ** NORM_TXT) * SCALE_BOW;
        output = sapc < LO_CLIP ? 0.0 : sapc < LO_CON_THRESH ? sapc - sapc * LO_CON_FACTOR * LO_CON_OFFSET : sapc - LO_CON_OFFSET;
    } else {
        const sapc = (yBg ** REV_BG - yTxt ** REV_TXT) * SCALE_WOB;
        output = sapc > -LO_CLIP ? 0.0 : sapc > -LO_CON_THRESH ? sapc - sapc * LO_CON_FACTOR * LO_CON_OFFSET : sapc + LO_CON_OFFSET;
    }
    return output * 100;
}

/** Texte lisible sur une couleur : blanc s'il est assez contrasté, sinon noir (`getForeground` de Vuetify). */
export function getForeground(color: RGB): '#fff' | '#000' {
    const blackContrast = Math.abs(apcaContrast(parseColor(0), color));
    const whiteContrast = Math.abs(apcaContrast(parseColor(0xffffff), color));
    return whiteContrast > Math.min(blackContrast, 50) ? '#fff' : '#000';
}
