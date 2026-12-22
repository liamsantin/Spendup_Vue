/**
 * Parents qui défilent (sortie de Vuetify, phase 5) : reprise de `util/getScrollParent` de Vuetify 3.12.8 (licence MIT).
 * Sert aux surcouches (placement, blocage du défilement) et à la liste virtualisée.
 */
const isElement = (el: Node | null | undefined): el is HTMLElement => !!el && el.nodeType === Node.ELEMENT_NODE;

/** Vrai si l'élément a une barre de défilement (`auto` ne compte que si le contenu dépasse). */
export function hasScrollbar(el?: Node | null): boolean {
    if (!isElement(el)) return false;
    const style = window.getComputedStyle(el);
    const vertical = style.overflowY === 'scroll' || (style.overflowY === 'auto' && el.scrollHeight > el.clientHeight);
    const horizontal = style.overflowX === 'scroll' || (style.overflowX === 'auto' && el.scrollWidth > el.clientWidth);
    return vertical || horizontal;
}

function isPotentiallyScrollable(el: Node): boolean {
    return isElement(el) && ['scroll', 'auto'].includes(window.getComputedStyle(el).overflowY);
}

/** Plus proche parent qui défile ; `includeHidden` : même s'il n'a pas encore de barre de défilement. */
export function getScrollParent(start?: Node | null, includeHidden = false): HTMLElement {
    let el = start as HTMLElement | null | undefined;
    while (el) {
        if (includeHidden ? isPotentiallyScrollable(el) : hasScrollbar(el)) return el;
        el = el.parentElement;
    }
    return document.scrollingElement as HTMLElement;
}

/** Tous les parents qui défilent, du plus proche au plus lointain, jusqu'à `stopAt` compris. */
export function getScrollParents(start?: Element | null, stopAt?: Element | null): HTMLElement[] {
    const elements: HTMLElement[] = [];
    if (stopAt && start && !stopAt.contains(start)) return elements;
    let el = start as HTMLElement | null | undefined;
    while (el) {
        if (hasScrollbar(el)) elements.push(el);
        if (el === stopAt) break;
        el = el.parentElement;
    }
    return elements;
}
