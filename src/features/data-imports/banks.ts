/** Banques citées par un fichier : par leur nom, une abréviation courante, un BIC ou un numéro de clearing. */
import { bankChoiceFromTier, isValidBic, isValidIid, normalizeBic, preferredBankChoice } from '@/features/banks/format';
import { listRegistryBanks } from '@/features/banks/registry-cache';
import { BANK_SEARCH_MAX, type Bank, type BankChoice } from '@/features/banks/types';
import { matchKey } from '@/features/data-imports/definitions/world';
import type { Tier } from '@/features/tiers/types';

/** Noms d'usage qui ne mènent pas à un seul nom officiel : début du BIC du siège. */
const COMMON_NAMES: Readonly<Record<string, string>> = {
    ubs: 'UBSWCHZH',
    raiffeisen: 'RAIFCH22',
    zkb: 'ZKBKCHZZ',
    bcv: 'BCVLCH2L',
    bcge: 'BCGECHGG',
    bcf: 'BEFRCH22',
    fkb: 'BEFRCH22',
    bcn: 'BCNNCH22',
    bcj: 'BCJUCH22',
    bcvs: 'BCVSCH2L',
    bcbe: 'KBBECH22',
    bekb: 'KBBECH22',
    akb: 'KBAGCH22',
    bkb: 'BKBBCHBB',
    blkb: 'BLKBCH22',
    gkb: 'GRKBCH22',
    lukb: 'LUKBCH22',
    sgkb: 'KBSGCH22',
    tkb: 'KBTGCH22',
    bancastato: 'BSCTCH22',
    'banque cler': 'BCLRCHBB',
    'banca cler': 'BCLRCHBB',
    zak: 'BCLRCHBB',
    'banque migros': 'MIGRCHZZ',
    'banca migros': 'MIGRCHZZ',
    yuh: 'SWQBCHZZ',
    neon: 'HYPLCH22',
    'banque wir': 'WIRBCHBB',
    'banca wir': 'WIRBCHBB',
    'banque alternative suisse': 'ABSOCH22',
    'banca alternativa svizzera': 'ABSOCH22'
};

const CANDIDATES = 100;

async function search(text: string): Promise<Bank | null> {
    const key = matchKey(text);
    const common = COMMON_NAMES[key];
    const bic = !common && isValidBic(text) ? normalizeBic(text).slice(0, 8) : null;
    const found = await listRegistryBanks({ q: common ?? bic ?? text.trim().slice(0, BANK_SEARCH_MAX), pageSize: CANDIDATES });
    const exact = found.find((bank) => matchKey(bank.name) === key);
    if (exact) return exact;
    if (common || isValidIid(text)) return found[0] ?? null;
    // « PostFinance » est « PostFinance AG » ; un nom qui en annonce plusieurs reste à préciser.
    const starting = found.filter((bank) => matchKey(bank.name).startsWith(`${key} `));
    if (starting.length === 1) return starting[0];
    return bic && found.length === 1 ? found[0] : null;
}

/** @returns La banque de l'utilisateur si elle est déjà parmi ses tiers, sinon celle du référentiel, sinon `null`. */
export async function resolveBank(text: string, tiers: readonly Tier[]): Promise<BankChoice | null> {
    const mine = tiers.filter((tier) => tier.bank && tier.isFamily !== true);
    const key = matchKey(text);
    const named = mine.find((tier) => [tier.name, tier.bank?.bankName, tier.bank?.bic].some((name) => !!name && matchKey(name) === key));
    if (named) return bankChoiceFromTier(named);
    const bank = await search(text);
    return bank ? preferredBankChoice(bank, mine) : null;
}
