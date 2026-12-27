/**
 * Ce que le serveur ne peut pas lire, cherché sur l'appareil : le texte des fichiers indexés ici et les champs que le
 * Coffre ouvert déchiffre (IBAN, coordonnées d'un tiers, nom d'un fichier). Rien n'est envoyé ni gardé.
 */
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { filesApi } from '@/features/files/api';
import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';
import { fileSearchHaystack } from '@/features/files/format';
import { FILE_PAGE_SIZE_MAX } from '@/features/files/types';
import { decryptFileFields } from '@/features/files/vault-fields';
import type { SearchItem, SearchType } from '@/features/search/types';
import { tiersApi } from '@/features/tiers/api';
import { tierSearchHaystack } from '@/features/tiers/format';
import { TIER_PAGE_SIZE_MAX } from '@/features/tiers/types';
import { decryptTierFields } from '@/features/tiers/vault-fields';
import { isCipher } from '@/features/vault/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { foldSearchText } from '@/utils/helpers/text-search';

export interface DeviceSearchEntry {
    type: SearchType;
    item: SearchItem;
    /** Texte déjà passé par `foldSearchText`. */
    folded: string;
    /** Texte du document, à part : dire que le mot y a été trouvé. */
    foldedContent?: string | null;
}

/** Pages lues au plus par liste (200 lignes chacune). */
const MAX_PAGES = 5;

async function readAll<T>(load: (page: number) => Promise<{ items: T[]; totalCount: number }>): Promise<T[]> {
    const all: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
        const { items, totalCount } = await load(page);
        all.push(...items);
        if (!items.length || all.length >= totalCount) break;
    }
    return all;
}

async function accountEntries(): Promise<DeviceSearchEntry[]> {
    const store = useAccountsStore();
    await store.loadAccounts();
    return store.accounts.map((account) => ({
        type: 'accounts',
        item: { publicId: account.publicId, title: account.name, currency: account.currency },
        folded: foldSearchText([account.name, account.iban, account.accountNumber].filter(Boolean).join(' '))
    }));
}

async function tierEntries(): Promise<DeviceSearchEntry[]> {
    const tiers = await readAll((page) => tiersApi.list({ page, pageSize: TIER_PAGE_SIZE_MAX }));
    return Promise.all(
        tiers.map(async (raw) => {
            const tier = await decryptTierFields(raw);
            return {
                type: 'tiers' as const,
                item: { publicId: tier.publicId, title: tier.name, kind: tier.nature },
                folded: foldSearchText(`${tierSearchHaystack(tier)} ${tier.iban ?? ''}`)
            };
        })
    );
}

async function fileEntries(): Promise<DeviceSearchEntry[]> {
    const index = useFileContentIndexStore();
    const files = await readAll((page) => filesApi.list({ page, pageSize: FILE_PAGE_SIZE_MAX }));
    const readable = await Promise.all(files.map(decryptFileFields));
    return readable
        .filter((file) => !isCipher(file.nameOriginal))
        .map((file) => ({
            type: 'files',
            item: { publicId: file.publicId, title: file.nameOriginal, date: file.documentDate },
            folded: foldSearchText(fileSearchHaystack(file)),
            foldedContent: index.foldedTextOf(file.publicId)
        }));
}

/** Lignes cherchables sur l'appareil ; une liste illisible (hors ligne) est passée. */
export async function loadDeviceEntries(): Promise<DeviceSearchEntry[]> {
    const index = useFileContentIndexStore();
    await index.load().catch(() => undefined);
    const vaultOpen = useVaultStore().active;
    const lists = await Promise.allSettled([
        accountEntries(),
        ...(vaultOpen ? [tierEntries()] : []),
        ...(vaultOpen || index.entries.size ? [fileEntries()] : [])
    ]);
    return lists.flatMap((list) => (list.status === 'fulfilled' ? list.value : []));
}

export interface DeviceSearchHit extends DeviceSearchEntry {
    /** Un des mots n'est que dans le texte du document. */
    inContent: boolean;
}

/** Lignes où chaque mot cherché apparaît. */
export function searchDeviceEntries(entries: readonly DeviceSearchEntry[], query: string): DeviceSearchHit[] {
    const words = foldSearchText(query.trim()).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return entries.flatMap((entry) => {
        const missing = words.filter((word) => !entry.folded.includes(word));
        if (!missing.every((word) => entry.foldedContent?.includes(word))) return [];
        return [{ ...entry, inContent: missing.length > 0 }];
    });
}
