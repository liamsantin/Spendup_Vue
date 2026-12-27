/** Comptes, tiers et moyens de paiement. */
import {
    accountBankChoice,
    accountTypeRequiresBank,
    bankPayloadFields,
    buildUpdateAccountPayload
} from '@/features/accounts/account-form-payload';
import { emptyToNull, isValidIbanFormat, normalizeAccountColor, normalizeIban, parseAccountAmount } from '@/features/accounts/format';
import type { Account, AccountType, CreateAccountPayload, Currency } from '@/features/accounts/types';
import { bankChoiceFromTier, bankChoiceRegistryId, iidOfIban, isResolvableIban, isValidIid } from '@/features/banks/format';
import type { BankChoice } from '@/features/banks/types';
import {
    ACCOUNT_TYPES,
    BOOLEANS,
    CURRENCIES,
    PAYMENT_METHOD_TYPES,
    TIER_NATURES,
    TIER_ROLES
} from '@/features/data-imports/definitions/choices';
import { access, type BuildResult, type TypeDefinition } from '@/features/data-imports/definitions/definition';
import { NOT_SAVED } from '@/features/data-imports/definitions/organisation';
import { matchKey, type World } from '@/features/data-imports/definitions/world';
import type { DataField } from '@/features/data-imports/types';
import {
    buildCreatePaymentMethodPayload,
    buildUpdatePaymentMethodPayload,
    type PaymentMethodFormFields
} from '@/features/payment-methods/payload';
import type { PaymentMethod } from '@/features/payment-methods/types';
import {
    buildCreateTierPayload,
    buildUpdateTierPayload,
    emptyTierFormFields,
    tierToFormFields,
    type TierFormFields,
    type TierVaultField
} from '@/features/tiers/payload';
import type { Tier, TierRole } from '@/features/tiers/types';
import { isCipher } from '@/features/vault/crypto';

// ---- Comptes --------------------------------------------------------------------------------

/** Le formulaire de compte de l'écran, avec la banque telle que le fichier l'écrit. */
export interface AccountImportForm {
    name: string;
    type: AccountType;
    currency: Currency;
    initialBalance: string;
    iban: string;
    accountNumber: string;
    color: string | null;
    bank: string;
}

const account = access<AccountImportForm>();

function knownBank(text: string, world: World): BankChoice | null {
    return text.trim() ? (world.data.banks.get(matchKey(text)) ?? null) : null;
}

/** Banque d'un compte : aussi un tiers du même fichier, s'il a un BIC ou un numéro de clearing. */
function accountBank(text: string, world: World): BankChoice | null {
    const key = matchKey(text);
    const tier = key ? world.data.tier.find((item) => item.bank && item.isFamily !== true && matchKey(item.name) === key) : undefined;
    return tier ? bankChoiceFromTier(tier) : knownBank(text, world);
}

export const accountDefinition: TypeDefinition<Account, AccountImportForm> = {
    type: 'account',
    errors: 'comptesPage.form.errors',
    fields: [
        {
            key: 'name',
            labels: ['Nom', 'Name', 'Name', 'Nome'],
            also: ['compte', 'account', 'account name', 'nom du compte', 'konto', 'kontoname', 'conto', 'nome del conto', 'libellé'],
            kind: 'text',
            required: true,
            example: ['Compte privé', 'Private account', 'Privatkonto', 'Conto privato'],
            ...account.text('name')
        },
        {
            key: 'type',
            labels: ['Type', 'Type', 'Typ', 'Tipo'],
            also: ['type de compte', 'account type', 'kontotyp', 'kontoart', 'tipo di conto'],
            kind: 'choice',
            choices: ACCOUNT_TYPES,
            required: true,
            ...account.text('type')
        },
        {
            key: 'bank',
            labels: ['Banque', 'Bank', 'Bank', 'Banca'],
            also: ['établissement', 'institution', 'bic', 'institut', 'istituto'],
            kind: 'bank',
            example: 'PostFinance',
            ...account.text('bank')
        },
        { key: 'iban', labels: ['IBAN', 'IBAN', 'IBAN', 'IBAN'], kind: 'iban', ...account.text('iban') },
        {
            key: 'accountNumber',
            labels: ['Numéro de compte', 'Account number', 'Kontonummer', 'Numero di conto'],
            also: ['numéro', 'number', 'nummer', 'numero', 'n de compte'],
            kind: 'text',
            ...account.text('accountNumber')
        },
        {
            key: 'currency',
            labels: ['Devise', 'Currency', 'Währung', 'Valuta'],
            also: ['monnaie', 'moneta'],
            kind: 'choice',
            choices: CURRENCIES,
            fixed: true,
            ...account.text('currency')
        },
        {
            key: 'initialBalance',
            labels: ['Solde initial', 'Opening balance', 'Anfangssaldo', 'Saldo iniziale'],
            also: [
                'solde',
                'solde de départ',
                'balance',
                'initial balance',
                'starting balance',
                'saldo',
                'startsaldo',
                'saldo di apertura'
            ],
            kind: 'amount',
            example: '1250.40',
            ...account.text('initialBalance')
        },
        {
            key: 'color',
            labels: ['Couleur', 'Color', 'Farbe', 'Colore'],
            also: ['colour'],
            kind: 'color',
            ...account.text('color')
        }
    ],
    emptyForm: (world) => ({
        name: '',
        type: 'courant',
        currency: world.data.currency,
        initialBalance: '0',
        iban: '',
        accountNumber: '',
        color: null,
        bank: ''
    }),
    toForm: (item) => ({
        name: item.name,
        type: item.type,
        currency: item.currency,
        initialBalance: String(item.initialBalance ?? 0),
        iban: item.iban ?? '',
        accountNumber: item.accountNumber ?? '',
        color: item.color,
        bank: item.bank?.name ?? ''
    }),
    complete(form, _given, world) {
        const bank = accountBank(form.bank, world);
        if (bank) form.bank = bank.name;
    },
    find(form, _given, world) {
        const mine = world.data.account.filter((item) => item.isOwned && item.isActive && item.isFamily !== true);
        const iban = normalizeIban(form.iban);
        const byIban = iban ? mine.find((item) => normalizeIban(item.iban) === iban) : undefined;
        return byIban ?? mine.find((item) => matchKey(item.name) === matchKey(form.name)) ?? null;
    },
    build(form, item, world): BuildResult {
        const name = form.name.trim();
        if (!name) return { ok: false, code: 'nameRequired', field: 'name' };
        // Illisible sur cet appareil : l'API en demande l'empreinte, que seul l'IBAN en clair donne.
        if (isCipher(form.iban)) return { ok: false, code: 'ibanUnreadable', field: 'iban' };
        if (form.iban !== (item?.iban ?? '') && !isValidIbanFormat(form.iban)) return { ok: false, code: 'ibanInvalid', field: 'iban' };
        const initialBalance = parseAccountAmount(form.initialBalance || '0');
        if (initialBalance === null) return { ok: false, code: 'balanceInvalid', field: 'initialBalance' };

        const keepsBank = !!item && form.bank === (item.bank?.name ?? '');
        const written = keepsBank ? accountBankChoice(item) : accountBank(form.bank, world);
        if (form.bank && !written && !keepsBank) {
            return {
                ok: false,
                code: 'bankUnknown',
                field: 'bank',
                message: { key: 'dataImport.issues.bankUnknown', params: { name: form.bank } }
            };
        }
        // Avec le Coffre, l'API ne lit pas l'IBAN : la banque s'en déduit ici, comme dans le formulaire de compte.
        const ofIban = form.iban === (item?.iban ?? '') ? null : knownBank(iidOfIban(form.iban) ?? '', world);
        const [writtenId, ibanId] = [bankChoiceRegistryId(written), bankChoiceRegistryId(ofIban)];
        if (ofIban && writtenId && writtenId !== ibanId) {
            return {
                ok: false,
                code: 'bankIbanMismatch',
                field: 'bank',
                message: { key: 'comptesPage.form.bankIbanMismatch', params: { bank: ofIban.name } }
            };
        }
        const bank = written ?? ofIban;
        if (accountTypeRequiresBank(form.type) && !bank && !isResolvableIban(form.iban)) {
            return { ok: false, code: 'bankRequired', field: 'bank' };
        }
        const fields = {
            name,
            type: form.type,
            initialBalance,
            iban: form.iban,
            accountNumber: form.accountNumber,
            color: form.color,
            bank
        };
        if (item) return { ok: true, payload: buildUpdateAccountPayload(item, fields) };
        const payload: CreateAccountPayload = {
            name,
            type: form.type,
            currency: form.currency,
            initialBalance,
            iban: emptyToNull(form.iban),
            accountNumber: emptyToNull(form.accountNumber),
            color: normalizeAccountColor(form.color),
            isPrimary: !world.data.account.some((known) => known.isOwned),
            ...bankPayloadFields(bank)
        };
        return { ok: true, payload };
    },
    result: (form, publicId, item) => ({
        ...(item ?? {
            ...NOT_SAVED,
            institutionTierPublicId: null,
            institutionName: null,
            bank: null,
            isPrimary: false,
            isActive: true,
            isOwned: true,
            myRole: 'owner',
            hiddenFields: [],
            currentBalance: null
        }),
        publicId,
        name: form.name.trim(),
        type: form.type,
        currency: form.currency,
        initialBalance: Number(form.initialBalance) || 0,
        iban: form.iban || null,
        accountNumber: form.accountNumber || null,
        color: form.color
    }),
    title: (form) => form.name
};

// ---- Tiers ----------------------------------------------------------------------------------

const tier = access<TierFormFields>();

/** Champ que le Coffre peut chiffrer : un chiffré illisible sur cet appareil compte comme rempli, et repart tel quel. */
function vaultField(key: TierVaultField, read: (form: TierFormFields) => string, write: (form: TierFormFields, value: string) => void) {
    return {
        key,
        get: (form: TierFormFields) => read(form) || form.unreadable[key] || '',
        set: (form: TierFormFields, value: string | string[]) => write(form, value as string)
    };
}

const tierFields: readonly DataField<TierFormFields>[] = [
    {
        key: 'name',
        labels: ['Nom', 'Name', 'Name', 'Nome'],
        also: [
            'tiers',
            'tier',
            'bénéficiaire',
            'payee',
            'counterparty',
            'contact',
            'contrepartie',
            'commerçant',
            'merchant',
            'kontakt',
            'gegenpartei',
            'empfänger',
            'controparte',
            'beneficiario',
            'contatto'
        ],
        kind: 'text',
        required: true,
        example: 'Migros',
        ...tier.text('name')
    },
    {
        key: 'nature',
        labels: ['Nature', 'Nature', 'Kategorie', 'Natura'],
        also: ['type', 'volet', 'type de tiers', 'typ', 'art', 'tipo'],
        kind: 'choice',
        choices: TIER_NATURES,
        ...tier.text('nature')
    },
    {
        key: 'roles',
        labels: ['Rôles', 'Roles', 'Rollen', 'Ruoli'],
        also: ['rôle', 'role', 'rolle', 'ruolo'],
        kind: 'choices',
        choices: TIER_ROLES,
        get: (form) => form.roles,
        set: (form, value) => {
            form.roles = value as TierRole[];
        }
    },
    {
        labels: ['E-mail', 'E-mail', 'E-Mail', 'E-mail'],
        also: ['email', 'courriel', 'adresse e-mail', 'mail'],
        kind: 'text',
        ...vaultField(
            'email',
            (form) => form.email,
            (form, value) => (form.email = value)
        )
    },
    {
        labels: ['Téléphone', 'Phone', 'Telefon', 'Telefono'],
        also: ['tél', 'mobile', 'natel', 'phone number', 'cellulare'],
        kind: 'text',
        ...vaultField(
            'phone',
            (form) => form.phone,
            (form, value) => (form.phone = value)
        )
    },
    {
        labels: ['Site web', 'Website', 'Website', 'Sito web'],
        also: ['site', 'url', 'web', 'webseite', 'sito'],
        kind: 'text',
        ...vaultField(
            'website',
            (form) => form.website,
            (form, value) => (form.website = value)
        )
    },
    {
        labels: ['IBAN', 'IBAN', 'IBAN', 'IBAN'],
        kind: 'iban',
        ...vaultField(
            'iban',
            (form) => form.iban,
            (form, value) => (form.iban = value)
        )
    },
    {
        labels: ['Notes', 'Notes', 'Notizen', 'Note'],
        also: ['remarque', 'remarques', 'commentaire', 'comment', 'bemerkung', 'osservazioni'],
        kind: 'text',
        ...vaultField(
            'notes',
            (form) => form.notes,
            (form, value) => (form.notes = value)
        )
    },
    {
        labels: ['Prénom', 'First name', 'Vorname', 'Nome di battesimo'],
        kind: 'text',
        ...vaultField(
            'person.firstName',
            (form) => form.person.firstName,
            (form, value) => (form.person.firstName = value)
        )
    },
    {
        labels: ['Nom de famille', 'Last name', 'Nachname', 'Cognome'],
        also: ['surname', 'familienname'],
        kind: 'text',
        ...vaultField(
            'person.lastName',
            (form) => form.person.lastName,
            (form, value) => (form.person.lastName = value)
        )
    },
    {
        key: 'person.birthDate',
        labels: ['Date de naissance', 'Date of birth', 'Geburtsdatum', 'Data di nascita'],
        also: ['naissance', 'birthday', 'birth date', 'geburtstag'],
        kind: 'date',
        get: (form) => form.person.birthDate ?? '',
        set: (form, value) => {
            form.person.birthDate = value as string;
        }
    },
    {
        key: 'company.legalName',
        labels: ['Raison sociale', 'Legal name', 'Firmenname', 'Ragione sociale'],
        also: ['société', 'company name', 'firma'],
        kind: 'text',
        get: (form) => form.company.legalName,
        set: (form, value) => {
            form.company.legalName = value as string;
        }
    },
    {
        labels: ['Numéro de TVA', 'VAT number', 'MWST-Nummer', 'Numero IVA'],
        also: ['tva', 'vat', 'mwst', 'iva'],
        kind: 'text',
        ...vaultField(
            'company.vatNumber',
            (form) => form.company.vatNumber,
            (form, value) => (form.company.vatNumber = value)
        )
    },
    {
        labels: ['Numéro IDE', 'Company number', 'UID-Nummer', 'Numero IDI'],
        also: ['ide', 'uid', 'idi', 'registre du commerce', 'registration number'],
        kind: 'text',
        ...vaultField(
            'company.companyRegistrationNumber',
            (form) => form.company.companyRegistrationNumber,
            (form, value) => (form.company.companyRegistrationNumber = value)
        )
    },
    {
        key: 'organization.officialName',
        labels: ['Nom officiel', 'Official name', 'Offizieller Name', 'Nome ufficiale'],
        kind: 'text',
        get: (form) => form.organization.officialName,
        set: (form, value) => {
            form.organization.officialName = value as string;
        }
    },
    {
        key: 'organization.organizationType',
        labels: ['Type d’organisation', 'Organization type', 'Art der Organisation', 'Tipo di organizzazione'],
        kind: 'text',
        get: (form) => form.organization.organizationType,
        set: (form, value) => {
            form.organization.organizationType = value as string;
        }
    },
    {
        key: 'donationEligible',
        labels: ['Dons déductibles', 'Deductible donations', 'Abzugsfähige Spenden', 'Donazioni deducibili'],
        kind: 'boolean',
        choices: BOOLEANS,
        ...tier.flag('donationEligible')
    },
    {
        key: 'bank.bic',
        labels: ['BIC', 'BIC', 'BIC', 'BIC'],
        also: ['swift', 'bic swift'],
        kind: 'bank',
        get: (form) => form.bank.bic,
        set: (form, value) => {
            form.bank = { ...form.bank, enabled: true, mode: 'custom', bankPublicId: '', bic: value as string };
        }
    },
    {
        key: 'bank.iid',
        labels: ['IID / CB', 'IID / BC', 'IID / BC-Nummer', 'IID / CB'],
        also: ['iid', 'clearing', 'numéro de clearing', 'bc nummer', 'bankclearing'],
        kind: 'bank',
        get: (form) => form.bank.iid,
        set: (form, value) => {
            form.bank = { ...form.bank, enabled: true, mode: 'custom', bankPublicId: '', iid: value as string };
        }
    }
];

function plannedBank({ bank }: TierFormFields): Tier['bank'] {
    if (!bank.enabled) return null;
    return {
        bankPublicId: bank.bankPublicId || null,
        bankName: bank.bankName || null,
        bic: bank.bic || null,
        iid: bank.iid || null,
        countryCode: null
    };
}

export const tierDefinition: TypeDefinition<Tier, TierFormFields> = {
    type: 'tier',
    errors: 'tiersPage.form.errors',
    fields: tierFields,
    instead: { name: ['person.lastName', 'company.legalName', 'organization.officialName'] },
    emptyForm: () => emptyTierFormFields('unknown'),
    toForm: tierToFormFields,
    complete(form, given, world) {
        if (!given.has('nature')) {
            if (given.has('person.firstName') || given.has('person.lastName') || given.has('person.birthDate')) form.nature = 'person';
            else if (['company.legalName', 'company.vatNumber', 'company.companyRegistrationNumber'].some((key) => given.has(key))) {
                form.nature = 'company';
            } else if (given.has('organization.officialName') || given.has('organization.organizationType')) form.nature = 'organization';
        }
        if (!form.name.trim()) {
            form.name =
                [form.person.firstName, form.person.lastName].filter(Boolean).join(' ') ||
                form.company.legalName ||
                form.organization.officialName;
        }
        if (form.bank.enabled && form.bank.mode === 'custom') {
            // Une banque suisse du référentiel est liée à lui ; les autres gardent le BIC et l'IID du fichier.
            const choice = knownBank(form.bank.bic, world) ?? knownBank(form.bank.iid, world);
            if (choice?.bankPublicId) {
                form.bank = { ...form.bank, mode: 'registry', bankPublicId: choice.bankPublicId, bankName: choice.name };
            } else if (form.bank.iid && !isValidIid(form.bank.iid)) {
                form.bank.iid = '';
            }
        }
    },
    find(form, _given, world) {
        const personal = world.data.tier.filter((item) => item.isFamily !== true);
        const key = matchKey(form.name);
        const iban = normalizeIban(form.iban);
        return (
            personal.find((item) => matchKey(item.name) === key) ??
            (iban ? personal.find((item) => normalizeIban(item.iban) === iban) : undefined) ??
            null
        );
    },
    build(form, item, world) {
        const context = { knownTiers: world.data.tier, excludePublicId: item?.publicId ?? null };
        return item ? buildUpdateTierPayload(form, context) : buildCreateTierPayload(form, context);
    },
    result: (form, publicId, item) => ({
        ...(item ?? {
            ...NOT_SAVED,
            email: null,
            phone: null,
            website: null,
            notes: null,
            person: null,
            company: null,
            organization: null
        }),
        publicId,
        name: form.name.trim(),
        nature: form.nature,
        iban: normalizeIban(form.iban) || form.unreadable.iban || null,
        roles: form.roles,
        bank: plannedBank(form)
    }),
    title: (form) => form.name
};

// ---- Moyens de paiement ---------------------------------------------------------------------

const method = access<PaymentMethodFormFields>();

export const paymentMethodDefinition: TypeDefinition<PaymentMethod, PaymentMethodFormFields> = {
    type: 'paymentMethod',
    errors: 'paymentMethodsPage.form.errors',
    fields: [
        {
            key: 'label',
            labels: ['Libellé', 'Label', 'Bezeichnung', 'Descrizione'],
            also: ['nom', 'name', 'nome', 'moyen de paiement', 'payment method', 'zahlungsmittel', 'mezzo di pagamento', 'carte', 'card'],
            kind: 'text',
            required: true,
            example: 'Visa',
            ...method.text('label')
        },
        {
            key: 'accountPublicId',
            labels: ['Compte', 'Account', 'Konto', 'Conto'],
            also: ['compte lié', 'linked account'],
            kind: 'link',
            link: 'account',
            required: true,
            fixed: true,
            example: ['Compte privé', 'Private account', 'Privatkonto', 'Conto privato'],
            ...method.text('accountPublicId')
        },
        {
            key: 'type',
            labels: ['Type', 'Type', 'Typ', 'Tipo'],
            kind: 'choice',
            choices: PAYMENT_METHOD_TYPES,
            ...method.text('type')
        },
        {
            key: 'lastFourDigits',
            labels: ['4 derniers chiffres', 'Last 4 digits', 'Letzte 4 Ziffern', 'Ultime 4 cifre'],
            also: ['derniers chiffres', 'last four', 'last4', 'numéro', 'card number', 'kartennummer'],
            kind: 'lastFour',
            example: '4242',
            ...method.text('lastFourDigits')
        },
        {
            key: 'expirationDate',
            labels: ['Expiration', 'Expiry', 'Ablaufdatum', 'Scadenza'],
            also: [
                'date d expiration',
                'fin de validité',
                'validité',
                'valable jusqu au',
                'expiration date',
                'expiry date',
                'valid until',
                'gültig bis',
                'gültigkeit',
                'data di scadenza',
                'validità'
            ],
            kind: 'expiry',
            example: '08/28',
            ...method.text('expirationDate')
        },
        {
            key: 'reference',
            labels: ['Référence', 'Reference', 'Referenz', 'Riferimento'],
            kind: 'text',
            ...method.text('reference')
        },
        {
            key: 'isActive',
            labels: ['Actif', 'Active', 'Aktiv', 'Attivo'],
            also: ['active', 'enabled'],
            kind: 'boolean',
            choices: BOOLEANS,
            ...method.flag('isActive')
        }
    ],
    emptyForm: () => ({
        accountPublicId: '',
        type: 'carte',
        label: '',
        reference: '',
        lastFourDigits: '',
        expirationDate: null,
        isActive: true
    }),
    toForm: (item) => ({
        accountPublicId: item.accountPublicId,
        type: item.type,
        label: item.label,
        reference: item.reference ?? '',
        lastFourDigits: item.lastFourDigits ?? '',
        expirationDate: item.expirationDate,
        isActive: item.isActive
    }),
    find(form, _given, world) {
        const mine = world.data.paymentMethod.filter((item) => item.accountPublicId === form.accountPublicId);
        return (
            mine.find((item) => matchKey(item.label) === matchKey(form.label)) ??
            (form.lastFourDigits
                ? mine.find((item) => item.lastFourDigits === form.lastFourDigits && item.type === form.type)
                : undefined) ??
            null
        );
    },
    build: (form, item, world) =>
        item
            ? buildUpdatePaymentMethodPayload(form, world.data.paymentMethod, item.publicId)
            : buildCreatePaymentMethodPayload(form, world.data.paymentMethod),
    result: (form, publicId, item) => ({
        ...(item ?? NOT_SAVED),
        publicId,
        accountPublicId: form.accountPublicId,
        type: form.type,
        label: form.label.trim(),
        reference: form.reference || null,
        lastFourDigits: form.lastFourDigits || null,
        expirationDate: form.expirationDate || null,
        isActive: form.isActive
    }),
    title: (form) => form.label
};
