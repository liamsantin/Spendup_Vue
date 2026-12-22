<script lang="ts">
/**
 * Formulaire (`v-form`), maison (sortie de Vuetify, phase 4) : reprise de `VForm` de Vuetify 3.12.8 (licence MIT) —
 * validation des champs inscrits, à la soumission et à la demande. Usages : docs/components/vuetify-wrappers.md.
 */
import { defineComponent, h, ref } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { forwardRefs } from '@/components/shared/kit/inputHelpers';
import { componentProps } from '@/components/shared/kit/styling';
import { createForm, formProps, type FormValidationResult } from '@/components/shared/kit/validation';

type SubmitEventPromise = SubmitEvent & Promise<FormValidationResult>;

export default defineComponent({
    name: 'AppForm',
    props: { ...componentProps, ...formProps, ...asProp },
    emits: ['update:modelValue', 'submit'],
    setup(rawProps, { slots, emit, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VForm');
        const form = createForm(props);
        const formRef = ref<HTMLFormElement>();

        function onReset(e: Event) {
            e.preventDefault();
            form.reset();
        }
        function onSubmit(event: Event) {
            // L'événement transmis est aussi une promesse du résultat (`await event`), comme dans Vuetify.
            const e = event as SubmitEventPromise;
            const ready = form.validate();
            e.then = ready.then.bind(ready);
            e.catch = ready.catch.bind(ready);
            e.finally = ready.finally.bind(ready);
            emit('submit', e);
            if (!e.defaultPrevented) {
                ready.then(({ valid }) => {
                    if (valid) formRef.value?.submit();
                });
            }
            e.preventDefault();
        }

        expose(forwardRefs(form, formRef));
        provideSubDefaults();

        return () =>
            h('form', { ref: formRef, class: ['v-form', props.class], style: props.style, novalidate: true, onReset, onSubmit }, [
                slots.default?.(form)
            ]);
    }
});
</script>
