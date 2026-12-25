<script lang="ts">
/**
 * Infobulle (`app-tooltip`), maison : reprise de `VTooltip` de Vuetify 3.12.8 (licence MIT),
 * ouverte au survol et au focus clavier, sur la surcouche maison (`AppOverlay`). Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/tooltip.css';
import { computed, defineComponent, h, mergeProps, ref, toRef, useId } from 'vue';
import AppOverlay from '@/components/shared/overlay/AppOverlay.vue';
import { OVERLAY_KEYS, overlayProps, withDefaults } from '@/components/shared/overlay/overlayProps';
import { useScopeId } from '@/components/shared/overlay/overlayTools';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';

const isPrecise = (anchor: string): boolean => anchor.split(' ').length > 1;

export default defineComponent({
    name: 'AppTooltip',
    props: {
        id: String,
        interactive: Boolean,
        text: String,
        ...omit(
            withDefaults(overlayProps, {
                closeOnBack: false,
                location: 'end',
                locationStrategy: 'connected',
                eager: true,
                minWidth: 0,
                offset: 10,
                openOnClick: false,
                openOnHover: true,
                origin: 'auto',
                scrim: false,
                scrollStrategy: 'reposition',
                transition: null
            }),
            ['absolute', 'retainFocus', 'captureFocus']
        ),
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppTooltip');
        const isActive = useProxiedModel<boolean>(props, 'modelValue');
        const scopeId = useScopeId();
        const uid = useId();
        const id = toRef(() => props.id || `app-tooltip-${uid}`);
        const overlay = ref();
        const location = computed(() => (isPrecise(props.location) ? props.location : `${props.location} center`));
        const origin = computed(() =>
            props.origin === 'auto' || props.origin === 'overlap' || isPrecise(props.origin) || isPrecise(props.location)
                ? props.origin
                : `${props.origin} center`
        );
        const transition = toRef(() => props.transition ?? (isActive.value ? 'scale-transition' : 'fade-transition'));
        const activatorProps = computed(() => mergeProps({ 'aria-describedby': id.value }, props.activatorProps));

        expose(forwardRefs({}, overlay));
        provideSubDefaults();

        return () =>
            h(
                AppOverlay,
                mergeProps(
                    {
                        ref: overlay,
                        class: ['app-tooltip', { 'app-tooltip--interactive': props.interactive }, props.class],
                        style: props.style,
                        id: id.value
                    } as Record<string, unknown>,
                    filterProps(props, OVERLAY_KEYS),
                    {
                        modelValue: isActive.value,
                        'onUpdate:modelValue': (value: boolean) => (isActive.value = value),
                        transition: transition.value,
                        absolute: true,
                        location: location.value,
                        origin: origin.value,
                        // Fermée, elle reste dans la page sans texte : elle n'est une infobulle que lorsqu'elle s'affiche.
                        role: isActive.value ? 'tooltip' : undefined,
                        activatorProps: activatorProps.value,
                        _disableGlobalStack: true
                    } as Record<string, unknown>,
                    scopeId ?? {}
                ),
                {
                    activator: slots.activator,
                    default: (...args: unknown[]) => slots.default?.(...args) ?? props.text
                }
            );
    }
});
</script>
