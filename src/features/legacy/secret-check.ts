/**
 * Heuristique locale « ce texte ressemble à un secret » (principe 4 de la roadmap : aucun secret d'accès dans le
 * dossier). Fonction pure, sans réseau ; elle avertit, elle ne bloque jamais.
 */
import { isValidIban } from '@/features/ocr/parse/iban';

/** Nature du secret soupçonné, dans l'ordre d'affichage. */
export type SecretHint = 'password' | 'recoveryPhrase' | 'iban' | 'token';

const HINT_ORDER: readonly SecretHint[] = ['password', 'recoveryPhrase', 'iban', 'token'];

/** Mots-clés suivis d'une valeur (fr, de, it, en). L'apostrophe peut être droite ou typographique. */
const PASSWORD_KEYWORDS = [
    // fr
    'mot de passe',
    'mot-de-passe',
    'mdp',
    'code secret',
    "code d['’]acc[eè]s",
    // en
    'password',
    'passwd',
    'pwd',
    'passcode',
    'pass code',
    'secret code',
    'access code',
    // de
    'passwort',
    'kennwort',
    'zugangscode',
    'geheimcode',
    // it
    "parola d['’]ordine",
    'codice segreto',
    "codice d['’]accesso",
    'codice di accesso'
];

/** Codes numériques : une suite de 4 à 8 chiffres suffit. */
const PIN_KEYWORDS = ['code pin', 'pin code', 'pin-code', 'codice pin', 'geheimzahl', 'pin'];

const LETTER = /\p{L}/u;
const DIGIT = /\d/;
/** Symboles d'un mot de passe (l'apostrophe et le trait d'union font partie des mots ordinaires). */
const SYMBOL = /[^\p{L}\d'’-]/u;
/** Une valeur qui reprend le mot-clé (`1Password`, `Passwort-Manager`) désigne un outil, pas un secret. */
const KEYWORD_STEMS = /pass|pwd|kennw|parola|codice/i;
/** Ponctuation retirée aux bords d'un mot. */
const EDGE_PUNCTUATION = /^[«»"“”‘’'(\[{.,;:!?]+|[«»"“”‘’')\]}.,;:!?]+$/gu;
/** Mots regardés après un mot-clé (les petits mots de liaison comptent). */
const LOOKAHEAD_WORDS = 3;

function keywordPattern(keywords: readonly string[]): RegExp {
    return new RegExp(`(?<![\\p{L}\\d])(?:${keywords.join('|')})(?![\\p{L}\\d])`, 'giu');
}

const PASSWORD_RE = keywordPattern(PASSWORD_KEYWORDS);
const PIN_RE = keywordPattern(PIN_KEYWORDS);

function trimWord(word: string): string {
    return word.replace(EDGE_PUNCTUATION, '');
}

/** Valeur plausible d'un mot de passe : chiffres et lettres mêlés, symbole, majuscule au milieu, ou longue suite de chiffres. */
function looksLikePasswordValue(word: string): boolean {
    if (word.length < 4 || KEYWORD_STEMS.test(word)) return false;
    const hasLetter = LETTER.test(word);
    const hasDigit = DIGIT.test(word);
    if (hasLetter && hasDigit) return true;
    if (SYMBOL.test(word) && (hasLetter || hasDigit)) return true;
    if (/\p{Ll}\p{Lu}/u.test(word)) return true;
    return /^\d{6,}$/.test(word);
}

function looksLikePinValue(word: string): boolean {
    return /^\d{4,8}$/.test(word) || looksLikePasswordValue(word);
}

/** Distance (en caractères) où un `:` ou un `=` après le mot-clé annonce encore sa valeur. */
const SEPARATOR_WINDOW = 40;

/** Premiers mots porteurs (lettres ou chiffres) d'un texte, ponctuation de bord retirée. */
function wordsOf(text: string): string[] {
    return text
        .split(/\s+/)
        .map(trimWord)
        .filter((word) => /[\p{L}\d]/u.test(word))
        .slice(0, LOOKAHEAD_WORDS);
}

/** Vrai si l'un des quelques mots qui suivent un mot-clé (ou son séparateur) ressemble à une valeur. */
function keywordFollowedByValue(text: string, pattern: RegExp, isValue: (word: string) => boolean): boolean {
    pattern.lastIndex = 0;
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
        const after = text.slice(match.index + match[0].length);
        if (wordsOf(after).some(isValue)) return true;
        // « code PIN de la carte : 4821 » : la valeur suit un séparateur posé un peu plus loin, dans la même phrase
        const clause = after.slice(0, SEPARATOR_WINDOW).split(/[.\n]/)[0] ?? '';
        const separator = clause.search(/[:=]/);
        if (separator >= 0 && wordsOf(after.slice(separator + 1)).some(isValue)) return true;
    }
    return false;
}

/** Mots d'une phrase de récupération (BIP-39 : 3 à 8 lettres minuscules, sans accent). */
const SEED_WORD = /^[a-z]{3,8}$/;
/** Numérotation tolérée entre les mots (`1.`, `12)`). */
const SEED_NUMBER = /^\d{1,2}[.)]?$/;
const SEED_MIN_WORDS = 12;

/** Une suite d'au moins 12 mots minuscules (donc une phrase de 12 à 24 mots), numérotée ou non. */
function hasRecoveryPhrase(text: string): boolean {
    let run = 0;
    for (const word of text.split(/[\s,]+/)) {
        if (!word || SEED_NUMBER.test(word)) continue;
        if (SEED_WORD.test(word)) {
            run += 1;
            if (run >= SEED_MIN_WORDS) return true;
        } else {
            run = 0;
        }
    }
    return false;
}

/** IBAN (espaces tolérés) dont la clé modulo 97 est juste. */
function hasIban(text: string): boolean {
    const candidates = text.match(/(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:\s?[A-Za-z0-9]){11,32}/g) ?? [];
    for (const candidate of candidates) {
        const compact = candidate.replace(/\s+/g, '').toUpperCase();
        // la capture peut avaler le mot suivant : on essaie chaque longueur possible
        for (let length = Math.min(34, compact.length); length >= 15; length -= 1) {
            if (isValidIban(compact.slice(0, length))) return true;
        }
    }
    return false;
}

function entropyPerChar(value: string): number {
    const counts = new Map<string, number>();
    for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
    let entropy = 0;
    for (const count of counts.values()) {
        const p = count / value.length;
        entropy -= p * Math.log2(p);
    }
    return entropy;
}

const TOKEN_MIN_LENGTH = 20;
const HEX_TOKEN_MIN_LENGTH = 32;
const TOKEN_MIN_ENTROPY = 3.5;

/** Jeton long d'apparence aléatoire (clé d'API, jeton d'accès, clé privée en hexadécimal). */
function hasRandomToken(text: string): boolean {
    for (const raw of text.split(/\s+/)) {
        const word = trimWord(raw);
        if (word.length < TOKEN_MIN_LENGTH || word.includes('://') || /^www\./i.test(word) || word.includes('@')) continue;
        if (!/^[A-Za-z0-9+/=_-]+$/.test(word) || isValidIban(word)) continue;
        const hex = word.length >= HEX_TOKEN_MIN_LENGTH && /^[0-9a-f]+$/i.test(word) && /\d/.test(word) && /[a-f]/i.test(word);
        const mixed = /[a-z]/.test(word) && /[A-Z]/.test(word) && /\d/.test(word) && entropyPerChar(word) >= TOKEN_MIN_ENTROPY;
        if (hex || mixed) return true;
    }
    return false;
}

/**
 * Indices qu'un texte contient un secret d'accès : mot de passe ou code PIN suivi d'une valeur (fr, de, it, en),
 * phrase de récupération (12 à 24 mots minuscules), IBAN dans un texte libre, jeton long d'apparence aléatoire.
 * @param text Texte saisi.
 * @returns Les indices trouvés, sans doublon, dans un ordre stable (vide : rien de suspect).
 */
export function looksLikeSecret(text: string | null | undefined): SecretHint[] {
    const value = String(text ?? '');
    if (!value.trim()) return [];
    const found = new Set<SecretHint>();
    if (keywordFollowedByValue(value, PASSWORD_RE, looksLikePasswordValue) || keywordFollowedByValue(value, PIN_RE, looksLikePinValue)) {
        found.add('password');
    }
    if (hasRecoveryPhrase(value)) found.add('recoveryPhrase');
    if (hasIban(value)) found.add('iban');
    if (hasRandomToken(value)) found.add('token');
    return HINT_ORDER.filter((hint) => found.has(hint));
}

/** Indices réunis de plusieurs champs. */
export function secretHintsOf(values: readonly (string | null | undefined)[]): SecretHint[] {
    const found = new Set(values.flatMap((value) => looksLikeSecret(value)));
    return HINT_ORDER.filter((hint) => found.has(hint));
}
