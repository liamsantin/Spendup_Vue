/**
 * Application d'une lecture de document (QR-facture, facture, police d'assurance) au formulaire de charge.
 * Fonctions pures : le modal fait la lecture, la personne clique « Appliquer », ces fonctions remplissent le formulaire.
 */
import { normalizeIban } from '@/features/ocr/parse/iban';
import type { BillReading } from '@/features/ocr/readers/bill';
import type { PolicyReading } from '@/features/ocr/readers/insurance-policy';
import type { LeaseReading } from '@/features/ocr/readers/lease';
import type { RecurringTemplateFormFields } from '@/features/recurring-payments/payload';
import { RECURRING_PRICE_CHANGES_MAX } from '@/features/recurring-payments/types';
import type { Tier } from '@/features/tiers/types';

/** Tiers du créancier : d'abord par IBAN (exact), sinon par nom (casse et espaces ignorés). */
export function matchTier(tiers: readonly Tier[], name: string | null, iban: string | null): Tier | null {
    if (iban) {
        const byIban = tiers.find((tier) => tier.iban && normalizeIban(tier.iban) === normalizeIban(iban));
        if (byIban) return byIban;
    }
    const key = (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!key) return null;
    return tiers.find((tier) => tier.name.trim().replace(/\s+/g, ' ').toLowerCase() === key) ?? null;
}

const amountInput = (value: number) => value.toFixed(2);

/**
 * Facture lue → charge à une seule échéance (date de fin = échéance), montant, tiers, référence de paiement.
 * Sans échéance lue, la date reste celle du formulaire (à saisir).
 */
export function applyBillToForm(form: RecurringTemplateFormFields, bill: BillReading, tierPublicId: string | null): void {
    if (bill.creditorName) {
        form.name = bill.invoiceNumber ? `${bill.creditorName} – ${bill.invoiceNumber}` : bill.creditorName;
    }
    if (bill.amount !== null) form.plannedAmount = amountInput(bill.amount);
    if (bill.dueDate) form.startDate = bill.dueDate;
    if (form.startDate) form.endDate = form.startDate;
    if (tierPublicId) form.tierPublicId = tierPublicId;
    form.paymentReference = bill.reference ?? '';
    if (bill.message && !form.notes.trim()) form.notes = bill.message;
}

/** Police lue → fiche d'assurance de la charge : prime et périodicité, échéance, franchise, numéro, assureur. */
export function applyPolicyToForm(
    form: RecurringTemplateFormFields,
    policy: PolicyReading,
    tierPublicId: string | null,
    noticeNote: (months: number) => string,
    modelNote: (model: NonNullable<PolicyReading['lamalModel']>) => string = (model) => model
): void {
    // police LAMal : type « assurance de base » (comparateur de franchises et rappel du 30.11), modèle en note
    if (policy.lamal && !form.insuranceType) form.insuranceType = 'healthBasic';
    if (policy.lamalModel) {
        const note = modelNote(policy.lamalModel);
        if (!form.notes.includes(note))
            form.notes = form.notes.trim()
                ? `${form.notes.trim()}
${note}`
                : note;
    }
    if (policy.insurer && !form.name.trim()) form.name = policy.insurer;
    if (policy.premium !== null) form.plannedAmount = amountInput(policy.premium);
    if (policy.frequency) form.expenseFrequency = policy.frequency;
    if (policy.startDate) form.startDate = policy.startDate;
    if (policy.endDate) form.insuranceRenewalDate = policy.endDate;
    if (policy.deductible !== null) form.insuranceFranchise = amountInput(policy.deductible);
    if (policy.policyNumber) form.insurancePolicyNumber = policy.policyNumber;
    if (tierPublicId) form.tierPublicId = tierPublicId;
    if (policy.noticeMonths !== null) {
        const note = noticeNote(policy.noticeMonths);
        if (!form.notes.includes(note)) form.notes = form.notes.trim() ? `${form.notes.trim()}\n${note}` : note;
    }
}

function appendNote(form: RecurringTemplateFormFields, note: string): void {
    if (!form.notes.includes(note)) form.notes = form.notes.trim() ? `${form.notes.trim()}\n${note}` : note;
}

/**
 * Hausse lue → tarif daté « à partir du … » (lot 3c) : remplace celui de la même date, sinon s'ajoute. Rend `false` si la
 * liste est pleine.
 */
export function applyRentChangeToForm(form: RecurringTemplateFormFields, effectiveFrom: string, amount: number): boolean {
    const row = { effectiveFrom, amount: amountInput(amount) };
    const index = form.priceChanges.findIndex((change) => change.effectiveFrom === effectiveFrom);
    if (index >= 0) {
        form.priceChanges.splice(index, 1, row);
        return true;
    }
    if (form.priceChanges.length >= RECURRING_PRICE_CHANGES_MAX) return false;
    form.priceChanges.push(row);
    form.priceChanges.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    return true;
}

/**
 * Bail ou avis lu → charge de loyer mensuelle : montant total, début du bail, bailleur, détail net et charges et délai
 * de résiliation en note. Un avis sur une nouvelle charge : loyer actuel comme montant, nouveau loyer en tarif daté.
 */
export function applyLeaseToForm(
    form: RecurringTemplateFormFields,
    lease: LeaseReading,
    tierPublicId: string | null,
    notes: { split: (net: number, charges: number) => string; notice: (months: number) => string }
): void {
    form.expenseType = 'loyer';
    form.expenseFrequency = 'mensuel';
    if (lease.landlord && !form.name.trim()) form.name = lease.landlord;
    const base = lease.rent ?? lease.newRent;
    if (base !== null) form.plannedAmount = amountInput(base);
    if (lease.startDate) form.startDate = lease.startDate;
    if (tierPublicId) form.tierPublicId = tierPublicId;
    if (lease.kind === 'increase' && lease.newRent !== null && lease.effectiveFrom && lease.rent !== null) {
        applyRentChangeToForm(form, lease.effectiveFrom, lease.newRent);
    }
    if (lease.netRent !== null && lease.charges !== null) appendNote(form, notes.split(lease.netRent, lease.charges));
    if (lease.noticeMonths !== null) appendNote(form, notes.notice(lease.noticeMonths));
}
