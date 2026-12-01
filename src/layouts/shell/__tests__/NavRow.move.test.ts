import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key) })
}));

import NavRow from '../components/NavRow.vue';

const item = { id: 'finances', label: 'Finances', icon: 'finance', children: [{ id: 'tx', label: 'Transactions', icon: 'finance' }] };

describe('NavRow : déplacer une section sans glisser (WCAG 2.5.7)', () => {
    it('affiche Monter / Descendre et émet le déplacement', async () => {
        const wrapper = mount(NavRow, { props: { item, expanded: true, movable: true, canMoveUp: false, canMoveDown: true } } as never);
        const buttons = wrapper.findAll('.move__btn');
        expect(buttons).toHaveLength(2);
        expect(buttons[0].attributes('aria-label')).toBe('nav.moveUp {"label":"Finances"}');
        expect(buttons[0].attributes('disabled')).toBeDefined();
        await buttons[1].trigger('click');
        expect(wrapper.emitted('move')).toEqual([[item, 1]]);
        expect(wrapper.find('.row').attributes('aria-keyshortcuts')).toBe('Alt+ArrowUp Alt+ArrowDown');
    });

    it('rien sur une section non déplaçable ou dans le rail replié', () => {
        expect(
            mount(NavRow, { props: { item, expanded: true } } as never)
                .find('.move')
                .exists()
        ).toBe(false);
        expect(
            mount(NavRow, { props: { item, expanded: false, movable: true } } as never)
                .find('.move')
                .exists()
        ).toBe(false);
    });
});
