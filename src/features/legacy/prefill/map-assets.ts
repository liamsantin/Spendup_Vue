/**
 * Actifs (toute la hiérarchie) → épargne et crypto en « comptes » (3a / 3b en « prévoyance »), immobilier en
 * « immobilier », véhicules, objets de valeur et autres en « biens de valeur ». Fonction pure.
 */
import type { Asset } from '@/features/assets/types';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacySection } from '@/features/legacy/types';
import type { LegacySnapshotInput } from '@/features/legacy/snapshot';

const PILLARS: Readonly<Record<string, string>> = { pilier3a: '3a', pilier3b: '3b' };

function joined(parts: (string | null | undefined)[], separator: string): string | null {
    const kept = parts.map((part) => (part ?? '').trim()).filter(Boolean);
    return kept.length ? kept.join(separator) : null;
}

function sectionOf(asset: Asset): LegacySection {
    switch (asset.type) {
        case 'compteEpargne':
            return asset.savingsAccount && PILLARS[asset.savingsAccount.savingsType] ? 'pension' : 'accounts';
        case 'crypto':
            return 'accounts';
        case 'immobilier':
            return 'property';
        default:
            return 'valuables';
    }
}

function snapshotOf(asset: Asset): LegacySnapshotInput {
    const base: LegacySnapshotInput = { name: asset.name, amount: asset.estimatedValue, currency: asset.currency };
    if (asset.savingsAccount) {
        const pillar = PILLARS[asset.savingsAccount.savingsType];
        return { ...base, details: pillar ? { pillar } : {} };
    }
    if (asset.crypto) return { ...base, institution: asset.crypto.platform, details: { symbol: asset.crypto.symbol } };
    if (asset.realEstate) {
        const details = asset.realEstate.details;
        const locality = joined([details.postalCode, details.city], ' ');
        return { ...base, reference: joined([details.addressLine1, locality], ', ') };
    }
    if (asset.vehicle)
        return { ...base, reference: asset.vehicle.plate, details: { model: joined([asset.vehicle.brand, asset.vehicle.model], ' ') } };
    if (asset.valuableItem) {
        // Lieu de conservation comme référence (où trouver l'objet), jamais un numéro de série.
        return { ...base, reference: asset.valuableItem.storageLocation ?? null };
    }
    return base;
}

/** Actifs encore possédés (un actif vendu n'est plus proposé). */
export function mapAssets(assets: readonly Asset[]): LegacyProposal[] {
    return compact(
        assets
            .filter((asset) => asset.isActive !== false)
            .map((asset) => legacyProposal('asset', asset.publicId, sectionOf(asset), snapshotOf(asset)))
    );
}
