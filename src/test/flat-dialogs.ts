/** Fenêtre à plat : titre, contenu, pied et bouton de confirmation, sans téléport ni animation. */
function dialogStub(name: string) {
    return {
        props: ['modelValue', 'title', 'subtitle', 'message', 'confirmLabel'],
        emits: ['update:modelValue', 'confirm'],
        template: `<div v-if="modelValue" data-test="${name}">
            <h2>{{ title }}</h2><p>{{ subtitle }} {{ message }}</p>
            <slot name="toolbar" /><slot name="header-extra" /><slot />
            <slot name="footer" :close="() => $emit('update:modelValue', false)" />
            <button v-if="confirmLabel" type="button" @click="$emit('confirm')">{{ confirmLabel }}</button>
        </div>`
    };
}

/** `stubs` d'un écran : ses fenêtres (`data-test="dialog"`) et confirmations (`data-test="confirmation"`) se lisent sur place. */
export const flatDialogs = {
    AppModalBase: dialogStub('dialog'),
    AppConfirmationModal: dialogStub('confirmation'),
    PerfectScrollbar: { template: '<div><slot /></div>' }
};
