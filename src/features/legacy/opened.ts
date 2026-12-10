/**
 * Lecture d'un dossier ouvert (phase 5), sur l'appareil du proche. L'enveloppe `dkWrappedContact` s'ouvre avec sa clé
 * privée, puis chaque champ `enc:d1:` avec la clé du dossier. En démo l'extrait est déjà en clair (`dkWrappedContact`
 * = `demo`). Un champ illisible reste `enc:d1:` pour que l'impression le marque comme tel.
 */
import { isDemoSession } from '@/features/demo/session';
import { contactEnvelopeAad, type LegacyOpenedContent } from '@/features/legacy/contacts';
import { importDossierKey, openField } from '@/features/legacy/crypto';
import type { LegacyDossier, LegacyItem } from '@/features/legacy/types';
import { openFromSender } from '@/features/vault/keypair';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { AppError } from '@/utils/errors/app-error';

export type OpenedDossier = {
    ownerName: string;
    reason: LegacyOpenedContent['reason'];
    dossier: LegacyDossier;
    /** Effacement prévu (phase 7), ou `null`. */
    erasesAt: string | null;
};

function asDossier(content: LegacyOpenedContent, items: LegacyItem[]): LegacyDossier {
    return {
        publicId: content.dossierPublicId,
        dkWrappedOwner: '',
        intro: content.intro,
        items,
        createdAt: content.openedAt,
        updatedAt: null,
        reviewedAt: null
    };
}

async function openText(dk: CryptoKey, table: string, column: string, publicId: string, value: string | null): Promise<string | null> {
    if (!value) return null;
    const opened = await openField(dk, table, column, publicId, value);
    return opened.ok ? opened.value : value;
}

/** Déchiffre le contenu ouvert. La clé du dossier est importée puis les octets d'enveloppe sont effacés par l'import. */
export async function decryptOpenedContent(content: LegacyOpenedContent): Promise<OpenedDossier> {
    if (isDemoSession() || content.dkWrappedContact === 'demo') {
        return {
            ownerName: content.ownerName,
            reason: content.reason,
            dossier: asDossier(content, content.items),
            erasesAt: content.erasesAt ?? null
        };
    }
    const vault = useVaultStore();
    const privateKey = await vault.openPrivateKey();
    const publicKey = vault.status?.publicKey ?? null;
    const bytes =
        privateKey && publicKey
            ? await openFromSender(content.dkWrappedContact, privateKey, publicKey, contactEnvelopeAad(content.contactPublicId))
            : null;
    if (!bytes) throw new AppError('Ouvrez votre Coffre sur cet appareil pour lire ce dossier.', 400);
    const dk = await importDossierKey(bytes);
    const intro = await openText(dk, 'legacy_dossier', 'intro', content.dossierPublicId, content.intro);
    const items: LegacyItem[] = [];
    for (const item of content.items) {
        items.push({
            ...item,
            title: (await openText(dk, 'legacy_item', 'title', item.publicId, item.title)) ?? item.title,
            body: await openText(dk, 'legacy_item', 'body', item.publicId, item.body),
            location: await openText(dk, 'legacy_item', 'location', item.publicId, item.location),
            snapshot: await openText(dk, 'legacy_item', 'snapshot', item.publicId, item.snapshot ?? null)
        });
    }
    return {
        ownerName: content.ownerName,
        reason: content.reason,
        dossier: asDossier({ ...content, intro }, items),
        erasesAt: content.erasesAt ?? null
    };
}
