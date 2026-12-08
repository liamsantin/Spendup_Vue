/**
 * Format commun de toutes les lectures : des pages de texte positionné. Une couche texte de PDF (pdf.js) et une page
 * lue par OCR (tesseract.js) donnent le même format ; les lecteurs (impôts, factures…) ne voient pas la différence.
 */

/** Morceau de texte positionné (coordonnées PDF : x vers la droite, y vers le haut, en points). */
export interface Token {
    text: string;
    x: number;
    w: number;
    y: number;
    /** Hauteur du texte (points), quand elle est connue. */
    h?: number;
    /** Confiance de l'OCR (0-100) ; absente pour une couche texte de PDF, qui est exacte. */
    confidence?: number;
}

export interface PageTokens {
    page: number;
    tokens: Token[];
}

/** Zone sur une page (mêmes coordonnées que `Token`), pour montrer d'où vient une valeur. */
export interface ReadBox {
    page: number;
    x: number;
    y: number;
    w: number;
    h: number;
}
