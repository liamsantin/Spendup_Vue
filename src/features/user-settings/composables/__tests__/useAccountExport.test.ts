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
    demo: { active: false },
    stepUp: vi.fn()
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
        decrypt: mocks.decrypt
    })
}));
vi.mock('@/features/user-settings/account-export/bundle', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/account-export/bundle')>()),
    downloadZip: mocks.downloadZip
}));

import { useAccountExport } from '@/features/user-settings/composables/useAccountExport';

type State = ReturnType<typeof useAccountExport>;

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
