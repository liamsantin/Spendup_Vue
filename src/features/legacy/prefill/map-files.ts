/**
 * Fichiers de la bibliothèque → « documents originaux » quand leur type est reconnu (lot 4, index de contenu gardé sur
 * l'appareil) et fait partie des pièces de référence. Les autres restent connus (lien depuis l'éditeur, écarts) sans
 * être proposés. Fonction pure.
 */
import type { FileDto } from '@/features/files/types';
import type { DocumentKind } from '@/features/ocr/classify';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';

/** Types reconnus proposés d'office : pièces de référence (pas les factures, quittances ni relevés). */
export const LEGACY_ORIGINAL_DOCUMENT_KINDS: readonly DocumentKind[] = [
    'taxDecision',
    'lppCertificate',
    'pillar3a',
    'avsEstimate',
    'insurancePolicy',
    'loanContract',
    'lease'
];

/**
 * @param files Fichiers lus par le module des fichiers (noms déchiffrés).
 * @param kindOf Type reconnu d'un fichier sur cet appareil, ou `null`.
 */
export function mapFiles(files: readonly FileDto[], kindOf: (publicId: string) => DocumentKind | null): LegacyProposal[] {
    return compact(
        files.map((file) => {
            const kind = kindOf(file.publicId);
            return legacyProposal(
                'file',
                file.publicId,
                'originals',
                { name: file.nameOriginal, details: { documentDate: file.documentDate } },
                kind != null && LEGACY_ORIGINAL_DOCUMENT_KINDS.includes(kind)
            );
        })
    );
}
