import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';
import AppAmountRangeFields from '@/components/shared/dropdown-filter/AppAmountRangeFields.vue';
import { serializeAmountFilter } from '@/components/shared/dropdown-filter/amount-range';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));

/** Comme les pages : la valeur va dans l'adresse sous sa forme numérique, puis en revient. */
function mountFields() {
    const query = ref('');
    const wrapper = mount(
        defineComponent({
            components: { AppAmountRangeFields },
            setup: () => ({ query, set: (value: string) => (query.value = serializeAmountFilter(value) ?? '') }),
            template: '<AppAmountRangeFields :min="query" @update:min="set" />'
        })
    );
    return { query, input: wrapper.findAll('input')[0] };
}

describe('champs « Montant min. / max. »', () => {
    it('laissent taper des centimes et des milliers', async () => {
        const { query, input } = mountFields();
        for (const [typed, filtered] of [
            ['4', '4'],
            ['49', '49'],
            ['49.', '49'],
            ['49.9', '49.9'],
            ['49.95', '49.95'],
            ['1’200,50', '1200.5']
        ]) {
            await input.setValue(typed);
            expect(input.element.value).toBe(typed);
            expect(query.value).toBe(filtered);
        }
    });

    it('se vident avec les filtres et reviennent au montant filtré en quittant le champ', async () => {
        const { query, input } = mountFields();
        await input.setValue('12');
        await input.setValue('12x');
        await input.trigger('blur');
        expect(input.element.value).toBe('12');
        query.value = '';
        await Promise.resolve();
        await input.trigger('focus');
        expect(input.element.value).toBe('');
    });
});
