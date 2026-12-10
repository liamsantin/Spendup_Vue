import { defineComponent } from 'vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountExport } from '@/features/auth/types';

const mocks = vi.hoisted(() => ({
    exportAccount: vi.fn(),
    ensureStatus: vi.fn(),
    ensureReady: vi.fn(),
    requestPhraseUnlock: vi.fn(),
    decrypt: vi.fn(),
    downloadZip: vi.fn(),
    loadPdf: vi.fn(),
    demo: { active: false },
    stepUp: vi.fn(),
    legacyKey: vi.fn()
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => ({ exportAccount: mocks.exportAccount }) }));
vi.mock('@/features/auth/step-up', () => ({ withStepUpRetry: mocks.stepUp }));
vi.mock('@/features/demo/session', () => ({ isDemoSession: () => mocks.demo.active }));
vi.mock('@/features/vault/stores/vault-store', () => ({
    useVaultStore: () => ({
        ensureStatus: mocks.ensureStatus,
        ensureReady: mocks.ensureReady,
        requestPhraseUnlock: mocks.requestPhraseUnlock,
        status: null,
        openPrivateKey: vi.fn(async () => null),
        decrypt: mocks.decrypt
    })
}));
vi.mock('@/features/legacy/stores/legacy-store', () => ({ useLegacyStore: () => ({ exportKey: mocks.legacyKey }) }));
// Mock complet : le vrai module tire la synchro de l'app de bureau, et avec elle l'i18n.
vi.mock('@/features/files/content', () => ({
    FileContentElsewhereError: class extends Error {
        constructor(readonly deviceName: string) {
            super(deviceName);
        }
    },
    FileContentLockedError: class extends Error {},
    loadReadableFile: mocks.loadPdf,
    readableKind: () => 'pdf'
}));
vi.mock('@/features/user-settings/account-export/bundle', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/account-export/bundle')>()),
    downloadZip: mocks.downloadZip
}));

import { useAccountExport } from '@/features/user-settings/composables/useAccountExport';
import { generateDossierKeyBytes, importDossierKey, sealField } from '@/features/legacy/crypto';

type State = ReturnType<typeof useAccountExport>;

/** Noms des fichiers d'une archive, lus dans le répertoire central. */
function readZipNames(bytes: Uint8Array): string[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = bytes.length - 22;
    let central = view.getUint32(end + 16, true);
    const names: string[] = [];
    for (let i = 0; i < view.getUint16(end + 10, true); i += 1) {
        const length = view.getUint16(central + 28, true);
        names.push(new TextDecoder().decode(bytes.subarray(central + 46, central + 46 + length)));
        central += 46 + length;
    }
    return names;
}

function mountComposable(): State {
    let state!: State;
    mount(
        defineComponent({
            setup() {
                state = useAccountExport();
                return {};
            },
            template: '<div />'
        })
    );
    return state;
}

const sample: AccountExport = {
    format: 'account-export',
    version: 1,
    generatedAt: '2026-12-03T10:00:00Z',
    user: { id: 1 },
    tables: { account: [{ id: 1, public_id: 'ACC1', iban: 'enc:v1:AAAA' }], financial_transaction: [{ id: 5 }] }
};

describe('useAccountExport', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.demo.active = false;
        mocks.stepUp.mockImplementation((execute: (proof?: unknown) => Promise<unknown>) => execute(undefined));
        mocks.exportAccount.mockResolvedValue(sample);
        mocks.ensureStatus.mockResolvedValue({ exists: true });
        mocks.ensureReady.mockResolvedValue({ dek: {} });
        mocks.decrypt.mockResolvedValue({ ok: true, value: 'CH93' });
        mocks.loadPdf.mockResolvedValue(new Blob(['%PDF-1.7']));
        mocks.legacyKey.mockResolvedValue(null);
    });

    it('demande l’export avec step-up, déchiffre et télécharge le ZIP', async () => {
        const state = mountComposable();
        await state.run();

        expect(mocks.stepUp).toHaveBeenCalledOnce();
        expect(mocks.decrypt).toHaveBeenCalledWith('account', 'iban', 'ACC1', 'enc:v1:AAAA');
        expect(mocks.downloadZip).toHaveBeenCalledOnce();
        expect(mocks.downloadZip.mock.calls[0][1]).toBe('donnees-2026-12-03.zip');
        expect(state.state.value).toBe('done');
        expect(state.stats.value).toEqual({ decrypted: 1, unreadable: 0 });
    });

    it('ajoute les PDF actifs et leur index, sans garder de copie locale', async () => {
        mocks.exportAccount.mockResolvedValue({
            ...sample,
            tables: {
                ...sample.tables,
                file: [
                    { public_id: 'F1', name_original: 'facture.pdf', status: 'Active', deleted_at: null },
                    { public_id: 'F2', name_original: 'ancien.pdf', status: 'Active', deleted_at: '2026-12-01T00:00:00Z' }
                ]
            }
        });
        const state = mountComposable();
        await state.run();

        expect(mocks.loadPdf).toHaveBeenCalledOnce();
        expect(mocks.loadPdf).toHaveBeenCalledWith('F1', { keep: false });
        const names = readZipNames(mocks.downloadZip.mock.calls[0][0]);
        expect(names).toContain('documents/facture.pdf');
        expect(names).toContain('documents/index.csv');
        expect(state.documents.value).toEqual({ included: 1, skipped: 1 });
        expect(state.progress.value).toBeNull();
    });

    it('sans fichier : ni dossier documents ni index', async () => {
        const state = mountComposable();
        await state.run();

        expect(mocks.loadPdf).not.toHaveBeenCalled();
        expect(readZipNames(mocks.downloadZip.mock.calls[0][0]).some((n) => n.startsWith('documents/'))).toBe(false);
        expect(state.documents.value).toEqual({ included: 0, skipped: 0 });
    });

    it('Coffre verrouillé : demande la phrase sans appeler l’API', async () => {
        mocks.ensureReady.mockResolvedValue(null);
        const state = mountComposable();
        await state.run();

        expect(mocks.requestPhraseUnlock).toHaveBeenCalledOnce();
        expect(mocks.exportAccount).not.toHaveBeenCalled();
        expect(state.state.value).toBe('vaultLocked');
    });

    it('erreur de l’API (limite horaire) : message affiché, rien n’est téléchargé', async () => {
        mocks.exportAccount.mockRejectedValue(new Error('Un export de vos données par heure au plus.'));
        const state = mountComposable();
        await state.run();

        expect(state.error.value).toContain('par heure');
        expect(mocks.downloadZip).not.toHaveBeenCalled();
    });

    it('step-up annulé : ni erreur ni téléchargement', async () => {
        mocks.stepUp.mockRejectedValue(Object.assign(new Error('Action annulée.'), { code: 'STEP_UP_CANCELLED' }));
        const state = mountComposable();
        await state.run();

        expect(state.error.value).toBeNull();
        expect(mocks.downloadZip).not.toHaveBeenCalled();
    });
    it('textes du dossier (enc:d1:) : déchiffrés avec la clé du dossier, comptés avec ceux du Coffre', async () => {
        const dk = await importDossierKey(generateDossierKeyBytes());
        const itemId = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f01';
        const title = await sealField(dk, 'legacy_item', 'title', itemId, 'Titre');
        const body = await sealField(dk, 'legacy_item', 'body', 'ffffffff-1c55-4f7e-8a51-3a2e9d6b1f01', 'Autre');
        mocks.exportAccount.mockResolvedValue({
            ...sample,
            tables: { ...sample.tables, legacy_item: [{ public_id: itemId, title, body }] }
        });
        mocks.legacyKey.mockResolvedValue(dk);
        const state = mountComposable();
        await state.run();

        expect(mocks.legacyKey).toHaveBeenCalledOnce();
        expect(state.stats.value).toEqual({ decrypted: 2, unreadable: 1 });
        expect(state.state.value).toBe('done');
    });

    it('sans texte du dossier : la clé du dossier n’est pas demandée', async () => {
        const state = mountComposable();
        await state.run();
        expect(mocks.legacyKey).not.toHaveBeenCalled();
    });

    it('mode démo : export local, sans API ni Coffre', async () => {
        mocks.demo.active = true;
        const state = mountComposable();
        await state.run();

        expect(mocks.exportAccount).not.toHaveBeenCalled();
        expect(mocks.ensureStatus).not.toHaveBeenCalled();
        expect(mocks.downloadZip).toHaveBeenCalledOnce();
        expect(state.state.value).toBe('done');
    });
});
