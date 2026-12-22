import 'vuetify/lib/components/VDatePicker/VDatePickerYears.css';
import { computed, defineComponent, h, shallowRef, withDirectives, type PropType, type VNodeRef } from 'vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import { vIntersect } from '@/components/shared/kit/observers';
import { convertToUnit } from '@/components/shared/kit/styling';
import { templateRef } from '@/components/shared/overlay/activator';
import { formatCalendarDate } from '@/utils/helpers/calendar-formats';
import { useCalendarLocale } from './dateAdapter';

/**
 * Choix de l'année dans le calendrier (`v-date-picker-years`), maison (sortie de Vuetify, phase 6) : reprise de
 * `VDatePickerYears` de Vuetify 3.12.8 (licence MIT) : de 100 ans avant à 52 ans après, ou entre les bornes, l'année
 * affichée au centre.
 */
export default defineComponent({
    name: 'KitCalendarYears',
    props: {
        year: { type: Number, required: true as const },
        color: String,
        height: [String, Number],
        min: { type: Date as PropType<Date | null>, default: null },
        max: { type: Date as PropType<Date | null>, default: null }
    },
    emits: ['pick'],
    setup(props, { emit }) {
        const locale = useCalendarLocale();
        const hasFocusedItem = shallowRef(false);
        const containerRef = shallowRef<HTMLElement | null>(null);
        const yearRef = templateRef();
        const years = computed(() => {
            const current = new Date().getFullYear();
            const min = props.min ? props.min.getFullYear() : current - 100;
            const max = props.max ? props.max.getFullYear() : current + 52;
            return Array.from({ length: Math.max(0, max - min + 1) }, (_, index) => ({
                value: min + index,
                text: formatCalendarDate(new Date(min + index, 0, 1), 'year', locale.value)
            }));
        });
        function centerSelectedYear(): void {
            const container = containerRef.value;
            const target = yearRef.el;
            if (!container || !target) return;
            const targetRect = target.getBoundingClientRect();
            container.scrollTop +=
                targetRect.top - container.getBoundingClientRect().top - container.clientHeight / 2 + targetRect.height / 2;
        }
        return () =>
            withDirectives(
                h('div', { class: 'v-date-picker-years', ref: containerRef, style: { height: convertToUnit(props.height) } }, [
                    h(
                        'div',
                        {
                            class: 'v-date-picker-years__content',
                            onFocus: () => yearRef.el?.focus(),
                            onFocusin: () => (hasFocusedItem.value = true),
                            onFocusout: () => (hasFocusedItem.value = false),
                            tabindex: hasFocusedItem.value ? -1 : 0
                        },
                        [
                            years.value.map(({ value, text }) => {
                                const isActive = props.year === value;
                                return h(AppButton, {
                                    key: value,
                                    ref: isActive ? (yearRef as unknown as VNodeRef) : undefined,
                                    active: isActive,
                                    color: isActive ? props.color : undefined,
                                    rounded: true,
                                    text,
                                    disabled: false,
                                    variant: isActive ? 'flat' : 'text',
                                    onClick: () => emit('pick', value)
                                });
                            })
                        ]
                    )
                ]),
                [[vIntersect, { handler: centerSelectedYear }, '', { once: true }]]
            );
    }
});
