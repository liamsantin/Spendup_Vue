<script lang="ts">
/**
 * Barre du haut (`v-app-bar`), maison (sortie de Vuetify, phase 6) : reprise de `VAppBar` de Vuetify 3.12.8 (licence
 * MIT), une `AppToolbar` placée par la mise en page. Non repris, faute d'usage : `scroll-behavior` (se cacher ou changer
 * au défilement ; l'en-tête du site gère le sien). Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VAppBar/VAppBar.css';
import { computed, defineComponent, h, mergeProps, ref, shallowRef, toRef, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps, forwardedKeys, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { useSsrBoot } from '@/components/shared/kit/ssrBoot';
import { layoutItemProps, useLayoutItem } from '@/components/shared/layout/layout';
import AppToolbar from '@/components/shared/toolbar/AppToolbar.vue';
import { toolbarProps } from '@/components/shared/toolbar/toolbarProps';

const TOOLBAR_KEYS = forwardedKeys(omit(toolbarProps, ['location']));

export default defineComponent({
    name: 'AppTopBar',
    props: {
        modelValue: { type: Boolean, default: true },
        ...toolbarProps,
        location: { type: String as PropType<'top' | 'bottom'>, default: 'top' },
        ...layoutItemProps,
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VAppBar');
        const toolbarRef = ref<{ contentHeight: number; extensionHeight: number } | null>(null);
        const isActive = useProxiedModel<boolean>(props, 'modelValue');
        const height = computed(() => (toolbarRef.value?.contentHeight ?? 0) + (toolbarRef.value?.extensionHeight ?? 0));
        const { ssrBootStyles } = useSsrBoot();
        const { layoutItemStyles } = useLayoutItem({
            id: props.name,
            order: computed(() => parseInt(String(props.order), 10)),
            position: toRef(() => props.location),
            layoutSize: height,
            elementSize: shallowRef(undefined),
            active: isActive,
            absolute: toRef(() => props.absolute)
        });
        provideSubDefaults();

        return () =>
            h(
                AppToolbar,
                mergeProps(
                    {
                        ref: toolbarRef,
                        class: ['v-app-bar', { 'v-app-bar--bottom': props.location === 'bottom' }, props.class],
                        style: [{ ...layoutItemStyles.value, height: undefined, ...ssrBootStyles.value }, props.style]
                    } as Record<string, unknown>,
                    filterProps(props, TOOLBAR_KEYS)
                ),
                slots
            );
    }
});
</script>
