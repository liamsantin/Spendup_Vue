import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';
import type { AccountBalanceSnapshot } from '@/features/accounts/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));
vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

const { default: AccountSnapshotAddModal } = await import('@/features/accounts/components/modals/AccountSnapshotAddModal.vue');
const { useAccountsStore } = await import('@/features/accounts/stores/accounts-store');
const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');

const vuetify = createVuetify();

const FormStub = { name: 'AccountSnapshotForm', props: ['form', 'balanceError'], template: '<div />' };
const stubs = {
    AppModalBase: { template: '<div><slot /><slot name="footer" :close="() => {}" /></div>' },
    AppAlert: true,
    AccountSnapshotForm: FormStub
};

const NOW = '2026-03-31T16:00:00.000Z';

function snapshot(snapshotAt: string): AccountBalanceSnapshot {
    return {
        publicId: 'S1',
        accountPublicId: 'A1',
        balance: 100,
        snapshotAt,
        source: 'manual',
        note: null,
        createdAt: snapshotAt,
        updatedAt: null,
        createdByUserPublicId: null,
        createdByDisplayName: null,
        createdByPhotoUrl: null
    } as AccountBalanceSnapshot;
}

async function openModal(existing: AccountBalanceSnapshot | null = null) {
    const wrapper = mount(AccountSnapshotAddModal, {
        props: { modelValue: false, accountPublicId: 'A1', snapshot: existing },
        global: { plugins: [vuetify], stubs }
    });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    return wrapper;
}

function formOf(wrapper: Awaited<ReturnType<typeof openModal>>) {
    return wrapper.findComponent(FormStub).props('form') as { balance: number; snapshotAt: string; note: string };
}

async function submit(wrapper: Awaited<ReturnType<typeof openModal>>, label: string) {
    await wrapper
        .findAll('button')
        .find((b) => b.text() === label)!
        .trigger('click');
    await flushPromises();
}

beforeEach(() => {
    createTestPinia();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 16:00 UTC le 31 mars : déjà le 1er avril à Tokyo, encore le 31 mars en Europe et en Amérique.
    vi.setSystemTime(new Date(NOW));
    useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone: 'Asia/Tokyo' };
});

afterEach(() => {
    vi.useRealTimers();
});

describe('ajout / modification d’un relevé de solde dans le fuseau des réglages', () => {
    it('nouveau relevé : la date proposée est le jour du fuseau réglé', async () => {
        const wrapper = await openModal();
        expect(formOf(wrapper).snapshotAt).toBe('2026-04-01');
    });

    it('nouveau relevé daté du jour (fuseau réglé) : enregistré à l’heure actuelle', async () => {
        const create = vi.spyOn(useAccountsStore(), 'createBalanceSnapshot').mockResolvedValue(undefined as never);
        const wrapper = await openModal();
        await submit(wrapper, 'comptesPage.snapshots.add');
        expect(create).toHaveBeenCalledWith('A1', { balance: 0, snapshotAt: NOW, note: null });
    });

    it('nouveau relevé daté de la veille (fuseau réglé) : jour passé → midi UTC, pas l’heure actuelle', async () => {
        const create = vi.spyOn(useAccountsStore(), 'createBalanceSnapshot').mockResolvedValue(undefined as never);
        const wrapper = await openModal();
        // Le 31 mars est « aujourd’hui » pour le navigateur, mais la veille à Tokyo.
        formOf(wrapper).snapshotAt = '2026-03-31';
        await submit(wrapper, 'comptesPage.snapshots.add');
        expect(create).toHaveBeenCalledWith('A1', { balance: 0, snapshotAt: '2026-03-31T12:00:00.000Z', note: null });
    });

    it('modification : le jour affiché est celui du fuseau réglé et l’heure d’origine est conservée', async () => {
        const update = vi.spyOn(useAccountsStore(), 'updateBalanceSnapshot').mockResolvedValue(undefined as never);
        const original = '2026-03-31T16:00:00Z';
        const wrapper = await openModal(snapshot(original));
        expect(formOf(wrapper).snapshotAt).toBe('2026-04-01');
        await submit(wrapper, 'common.save');
        expect(update).toHaveBeenCalledWith('A1', 'S1', { balance: 100, snapshotAt: original, note: null });
    });
});
