import { nextTick, ref, watch, type Ref } from 'vue';

/**
 * Barre de défilement d'un menu à recherche : remesurée quand les lignes d'une recherche sont affichées, et pas avant la fin
 * de l'ouverture (`@after-enter` du menu) : réduit par l'animation, le menu donnerait une hauteur trop petite.
 */
export function usePickerScrollbar(open: Ref<boolean>, searching: Ref<boolean>) {
    const scrollbar = ref<{ ps?: { update: () => void } } | null>(null);
    const opened = ref(false);
    watch(open, () => (opened.value = false));
    watch([opened, searching], async () => {
        if (!opened.value || searching.value) return;
        await nextTick();
        scrollbar.value?.ps?.update();
    });
    return { scrollbar, onOpened: () => (opened.value = true) };
}

/**
 * Clavier des menus à recherche (`TierPicker`, `BankPicker`, `InstrumentPicker`) : les flèches vont du champ aux entrées et
 * en reviennent, Début et Fin vont à la première et à la dernière. Entrée et Espace choisissent : ce sont des boutons.
 */
export function onPickerKeydown(event: KeyboardEvent): void {
    const menu = event.currentTarget as HTMLElement;
    const options = [...menu.querySelectorAll<HTMLElement>('.app-select-menu__option')];
    const index = options.indexOf(document.activeElement as HTMLElement);
    let target: HTMLElement | null | undefined;
    if (event.key === 'ArrowDown') target = options[index + 1];
    else if (index < 0) return;
    else if (event.key === 'ArrowUp') target = options[index - 1] ?? menu.querySelector<HTMLElement>('input');
    else if (event.key === 'Home') target = options[0];
    else if (event.key === 'End') target = options[options.length - 1];
    else return;
    event.preventDefault();
    target?.focus();
}
