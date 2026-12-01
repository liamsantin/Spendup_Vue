/**
 * Annonceur global (WCAG 4.1.3) : deux zones `aria-live` permanentes rendues par `AppAnnouncer`
 * dans `App.vue`. Un message injecté dans une zone qui existe déjà est lu de façon fiable, ce qui
 * n'est pas le cas d'un `role="status"` créé par `v-if` en même temps que son texte.
 */
import { ref, type Directive } from 'vue';

export type Politeness = 'polite' | 'assertive';

export const politeMessage = ref('');
export const assertiveMessage = ref('');

let timer: ReturnType<typeof setTimeout> | undefined;

export function announce(message: string, politeness: Politeness = 'polite') {
    const text = message.replace(/\s+/g, ' ').trim();
    if (!text) return;
    const target = politeness === 'assertive' ? assertiveMessage : politeMessage;
    // Vider puis remplir : un message identique au précédent est relu.
    target.value = '';
    clearTimeout(timer);
    timer = setTimeout(() => {
        target.value = text;
    }, 50);
}

function readText(el: HTMLElement) {
    return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * `v-announce` sur un élément affiché par `v-if` : son texte est annoncé à l'apparition et à chaque
 * changement. Valeur optionnelle : `'assertive'` pour une erreur. `v-announce.once` : seulement à
 * l'apparition (progression qui change à chaque pourcent).
 */
export const vAnnounce: Directive<HTMLElement, Politeness | undefined> = {
    mounted(el, binding) {
        const text = readText(el);
        el.dataset.announced = text;
        announce(text, binding.value);
    },
    updated(el, binding) {
        if (binding.modifiers.once) return;
        const text = readText(el);
        if (text === el.dataset.announced) return;
        el.dataset.announced = text;
        announce(text, binding.value);
    }
};
