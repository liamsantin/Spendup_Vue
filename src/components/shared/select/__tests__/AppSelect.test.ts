import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { describe, expect, it } from 'vitest';
import AppSelect from '@/components/shared/select/AppSelect.vue';

const i18n = createI18n({ legacy: false, locale: 'fr', messages: { fr: {} }, missingWarn: false, fallbackWarn: false });

describe('AppSelect', () => {
    it('pose la classe et le style sur le cadre, les autres attributs sur le champ', () => {
        const wrapper = mount(AppSelect, {
            props: { modelValue: 'a', items: ['a', 'b'], label: 'Niveau' },
            attrs: { class: 'niveau', style: 'max-width: 200px', id: 'niveau-champ', 'data-test': 'niveau' },
            global: { plugins: [i18n] }
        });
        const input = wrapper.get('input');

        expect(wrapper.classes()).toEqual(expect.arrayContaining(['app-select', 'niveau']));
        expect(wrapper.attributes('style')).toContain('max-width: 200px');
        expect(input.classes()).not.toContain('niveau');
        expect(input.attributes('style')).toBeUndefined();
        expect(input.attributes()).toMatchObject({ id: 'niveau-champ', 'data-test': 'niveau' });
    });
});
