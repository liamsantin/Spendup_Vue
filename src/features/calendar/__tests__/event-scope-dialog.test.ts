import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));

import ScopeDialog from '@/features/calendar/components/modals/CalendarEventScopeDialog.vue';

const stubs = {
    AppConfirmationModal: {
        emits: ['confirm'],
        template: '<div><slot name="header-extra" /><button class="ok" @click="$emit(\'confirm\')" /></div>'
    },
    AppRadioButton: { props: ['items'], template: '<ul><li v-for="i in items" :key="i.value">{{ i.value }}</li></ul>' }
};

async function openDialog(props: { allowOccurrence: boolean; seriesOnly?: boolean }) {
    const wrapper = mount(ScopeDialog, { props: { modelValue: false, mode: 'save', ...props }, global: { stubs } });
    await wrapper.setProps({ modelValue: true });
    await wrapper.find('.ok').trigger('click');
    return { items: wrapper.findAll('li').map((li) => li.text()), scope: wrapper.emitted('confirm')?.[0]?.[0], text: wrapper.text() };
}

describe('CalendarEventScopeDialog', () => {
    it('occurrence connue : les trois portées, « cet événement » par défaut', async () => {
        expect(await openDialog({ allowOccurrence: true })).toMatchObject({
            items: ['occurrence', 'following', 'series'],
            scope: 'occurrence'
        });
        expect((await openDialog({ allowOccurrence: false })).scope).toBe('following');
    });

    it('occurrence inconnue (lien, invitation) : seulement toute la série', async () => {
        const dialog = await openDialog({ allowOccurrence: false, seriesOnly: true });
        expect(dialog).toMatchObject({ items: ['series'], scope: 'series' });
        expect(dialog.text).not.toContain('occurrenceLocked');
    });
});
