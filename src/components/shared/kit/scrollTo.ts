import { clamp, PREFERS_REDUCED_MOTION } from './observers';

/**
 * Défilement animé d'un conteneur (sortie de Vuetify, phase 6) : reprise de `composables/goto` de Vuetify 3.12.8
 * (licence MIT), réduite à la barre d'onglets : 200 ms, courbe `easeOutQuart`, saut direct si l'appareil demande moins
 * d'animations.
 */
const DURATION = 200;
const easeOutQuart = (t: number): number => 1 - (t - 1) ** 4;

export function scrollContainerTo(container: HTMLElement, position: number, horizontal: boolean, rtl: boolean): void {
    const property = horizontal ? 'scrollLeft' : 'scrollTop';
    const ease = PREFERS_REDUCED_MOTION() ? () => 1 : easeOutQuart;
    const { scrollWidth, scrollHeight, offsetWidth, offsetHeight } = container;
    const hiddenSize = horizontal ? scrollWidth - offsetWidth : scrollHeight - offsetHeight;
    const target = horizontal && rtl ? clamp(-position, -hiddenSize, 0) : clamp(position, 0, hiddenSize);
    const start = container[property] ?? 0;
    if (target === start) return;
    const startTime = performance.now();
    requestAnimationFrame(function step(currentTime: number) {
        const progress = (currentTime - startTime) / DURATION;
        const location = Math.floor(start + (target - start) * ease(clamp(progress, 0, 1)));
        container[property] = location;
        // Arrivé (à quelques pixels près), ou cible hors d'atteinte.
        if ((progress >= 1 && Math.abs(location - container[property]) < 10) || progress > 2) return;
        requestAnimationFrame(step);
    });
}
