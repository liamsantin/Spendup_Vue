import type { Asset, RealEstateSummary } from '@/features/assets/types';
import { createPublicId, demoDb } from '@/features/demo/db';
import { todayYmd } from '@/features/demo/recurring';
import { mortgageOf } from '@/features/demo/wealth';
import type { RealEstateCharge, RealEstateRental, RentalStatus } from '@/features/real-estate/types';
import { AppError } from '@/utils/errors/app-error';

/** Sous-ressources d'un bien du mode démo : lots, charges, travaux, documents, baux. Champs dérivés comme l'API. */

type Row = Record<string, unknown> & { publicId: string };

const COLLECTIONS = {
    units: 'realEstateUnits',
    charges: 'realEstateCharges',
    maintenance: 'realEstateMaintenance',
    documents: 'realEstateDocuments',
    rentals: 'realEstateRentals'
} as const;
type Resource = keyof typeof COLLECTIONS;

const MONTHS: Record<string, number> = { mensuel: 1, trimestriel: 3, semestriel: 6, annuel: 12 };
const RENTAL_RANK: RentalStatus[] = ['active', 'aVenir', 'suspendue', 'terminee'];

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

function rowsOf(assetId: string, resource: Resource): Row[] {
    const all = demoDb()[COLLECTIONS[resource]] as unknown as Record<string, Row[]>;
    return (all[assetId] ??= []);
}

/** Statut effectif d'un bail : terminé à sa date de fin, à venir avant son début. */
function rentalStatus(row: RealEstateRental, today: string): RentalStatus {
    if (row.storedStatus === 'terminee' || (row.endDate && row.endDate < today)) return 'terminee';
    if (row.storedStatus === 'suspendue') return 'suspendue';
    return row.startDate > today ? 'aVenir' : 'active';
}

function rentalsOf(assetId: string): RealEstateRental[] {
    return rowsOf(assetId, 'rentals') as unknown as RealEstateRental[];
}

function monthlyEquivalent(charge: RealEstateCharge): number {
    const months = MONTHS[charge.periodicity];
    return months ? charge.amount / months : 0;
}

function isCurrent(charge: RealEstateCharge, today: string): boolean {
    return (!charge.startDate || charge.startDate <= today) && (!charge.endDate || charge.endDate >= today);
}

/** Ligne renvoyée : ce qui est saisi, et ce que l'API calcule à la lecture. */
function toResponse(asset: Asset, resource: Resource, row: Row): Row {
    const today = todayYmd();
    const tierName = (id: unknown) => demoDb().tiers.find((item) => item.publicId === id)?.name ?? null;
    switch (resource) {
        case 'units':
            return {
                ...row,
                isOccupied: rentalsOf(asset.publicId).some(
                    (rental) => rental.unitPublicId === row.publicId && rentalStatus(rental, today) === 'active'
                )
            };
        case 'charges': {
            const charge = row as unknown as RealEstateCharge;
            return {
                ...row,
                currency: asset.currency,
                tierName: tierName(row.tierPublicId),
                monthlyEquivalent: round(monthlyEquivalent(charge)),
                isCurrent: isCurrent(charge, today)
            };
        }
        case 'maintenance':
            return { ...row, currency: asset.currency, providerTierName: tierName(row.providerTierPublicId) };
        case 'rentals':
            return {
                ...row,
                currency: asset.currency,
                tenantName: tierName(row.tenantTierPublicId),
                status: rentalStatus(row as unknown as RealEstateRental, today)
            };
        default:
            return { ...row };
    }
}

function list(asset: Asset, resource: Resource, status: string | null) {
    let items = rowsOf(asset.publicId, resource).map((row) => toResponse(asset, resource, row));
    if (resource === 'rentals') {
        const rank = (row: Row) => RENTAL_RANK.indexOf(row.status as RentalStatus);
        items = items
            .filter((row) => !status || row.status === status)
            .sort((a, b) => rank(a) - rank(b) || String(b.startDate).localeCompare(String(a.startDate)));
    }
    return { items, totalCount: items.length };
}

function find(assetId: string, resource: Resource, id: string): Row {
    const row = rowsOf(assetId, resource).find((item) => item.publicId === id);
    if (!row) throw new AppError('Élément introuvable.', 404);
    return row;
}

/** Création, ou remplacement de l'état complet d'une ligne. */
function save(asset: Asset, resource: Resource, body: unknown, id?: string): Row {
    const current = id ? find(asset.publicId, resource, id) : null;
    const now = new Date().toISOString();
    const raw = (body ?? {}) as Record<string, unknown>;
    const next: Row = {
        ...raw,
        publicId: current?.publicId ?? createPublicId(),
        createdAt: current?.createdAt ?? now,
        updatedAt: current ? now : null
    };
    if (resource === 'rentals') {
        next.storedStatus = raw.status ?? current?.storedStatus ?? 'active';
        if (next.storedStatus === 'terminee') next.endDate ??= todayYmd();
    }
    if (resource === 'documents') {
        // le fichier d'un document ne change pas
        const file = current ? null : demoDb().files.find((item) => item.publicId === raw.filePublicId);
        if (!current && !file) throw new AppError('Fichier introuvable.', 404);
        next.file = current?.file ?? {
            publicId: file?.publicId,
            nameOriginal: file?.nameOriginal,
            sizeBytes: file?.sizeBytes,
            mimeType: file?.mimeType
        };
        next.name = raw.name || (current?.name ?? file?.nameOriginal);
        if (!current) next.documentDate = raw.documentDate ?? file?.documentDate ?? null;
    }
    const rows = rowsOf(asset.publicId, resource);
    if (current) rows[rows.indexOf(current)] = next;
    else rows.unshift(next);
    return toResponse(asset, resource, next);
}

/** Synthèse d'un bien, calculée depuis ses collections. */
export function realEstateSummary(asset: Asset): RealEstateSummary {
    const id = asset.publicId;
    const today = todayYmd();
    const mortgage = mortgageOf(asset);
    const charges = rowsOf(id, 'charges') as unknown as RealEstateCharge[];
    const works = rowsOf(id, 'maintenance');
    const rentals = rentalsOf(id);
    const active = rentals.filter((rental) => rentalStatus(rental, today) === 'active');
    const sum = <T>(rows: readonly T[], amount: (row: T) => number) => round(rows.reduce((total, row) => total + amount(row), 0));
    return {
        mortgageRemaining: mortgage.remaining,
        mortgageExcludedCount: 0,
        mortgageConverted: mortgage.converted,
        equity: round(asset.estimatedValue - mortgage.remaining),
        isRented: active.length > 0,
        monthlyRent: sum(active, (rental) => rental.monthlyRent),
        monthlyRentalCharges: sum(active, (rental) => rental.monthlyCharges ?? 0),
        monthlyCharges: sum(
            charges.filter((charge) => isCurrent(charge, today)),
            monthlyEquivalent
        ),
        maintenanceTotal: sum(works, (row) => Number(row.cost ?? 0)),
        unitsCount: rowsOf(id, 'units').length,
        chargesCount: charges.length,
        maintenanceCount: works.length,
        documentsCount: rowsOf(id, 'documents').length,
        rentalsCount: rentals.length,
        activeRentalsCount: active.length
    };
}

/** Le bien dont ce revenu récurrent est le loyer, s'il n'y en a qu'un. */
export function rentedAssetOf(recurringIncomePublicId: string): string | null {
    const ids = demoDb()
        .assets.map((asset) => asset.publicId)
        .filter((id) => rentalsOf(id).some((rental) => rental.recurringIncomePublicId === recurringIncomePublicId));
    return ids.length === 1 ? ids[0] : null;
}

/** Routes `/api/assets/:id/real-estate/…`. `null` si le chemin n'est pas concerné. */
export function routeRealEstate(
    method: string,
    path: string,
    query: URLSearchParams,
    body: unknown
): { status: number; body: unknown } | null {
    const [, , assets, assetId, section, name, id, extra] = path.split('/').map(decodeURIComponent);
    if (assets !== 'assets' || section !== 'real-estate' || !(name in COLLECTIONS) || extra) return null;
    const resource = name as Resource;
    const asset = demoDb().assets.find((item) => item.publicId === assetId);
    if (!asset) throw new AppError('Actif introuvable.', 404);
    if (!id) {
        if (method === 'GET') return { status: 200, body: list(asset, resource, query.get('status')) };
        if (method === 'POST') return { status: 200, body: save(asset, resource, body) };
        return null;
    }
    if (method === 'GET') return { status: 200, body: toResponse(asset, resource, find(assetId, resource, id)) };
    if (method === 'PUT') return { status: 200, body: save(asset, resource, body, id) };
    if (method !== 'DELETE') return null;
    const rows = rowsOf(assetId, resource);
    rows.splice(rows.indexOf(find(assetId, resource, id)), 1);
    return { status: 204, body: undefined };
}
