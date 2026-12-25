import { nextTick, onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';

/** Espace réservé aux deux flèches (32px × 2) quand overflow. */
const ARROW_RESERVE_PX = 64;

/**
 * Extrait un `HTMLElement` depuis une ref de composant (`$el` ou nœud commentaire).
 * @param value Valeur de ref inconnue.
 */
function asElement(value: unknown): HTMLElement | null {
    if (!value) return null;
    if (value instanceof HTMLElement) return value;
    const maybe = value as { $el?: unknown };
    const el = maybe.$el;
    if (el instanceof HTMLElement) return el;
    // `$el` peut être un nœud commentaire avant la vraie racine.
    if (el && typeof el === 'object' && 'nextElementSibling' in el) {
        const next = (el as { nextElementSibling: Element | null }).nextElementSibling;
        if (next instanceof HTMLElement) return next;
    }
    return null;
}

/**
 * Mesure la largeur totale des onglets dans la piste.
 * @param track Élément piste (slide-group).
 */
function measureTabsWidth(track: HTMLElement): number {
    const content = track.querySelector<HTMLElement>('.kit-slide-group__content');
    if (content && content.scrollWidth > 0) return content.scrollWidth;

    let width = 0;
    track.querySelectorAll<HTMLElement>('.kit-tab').forEach((tab) => {
        width += tab.offsetWidth;
    });
    return width;
}

/**
 * Calcule le style du pill sous l’onglet actif.
 * @param track Piste des onglets.
 * @param active Onglet sélectionné.
 */
function measureActiveTab(track: HTMLElement, active: HTMLElement) {
    const trackRect = track.getBoundingClientRect();
    const tabRect = active.getBoundingClientRect();
    return {
        width: `${active.offsetWidth}px`,
        height: `${active.offsetHeight}px`,
        transform: `translate(${tabRect.left - trackRect.left + track.scrollLeft}px, ${tabRect.top - trackRect.top}px)`
    };
}

/**
 * Overflow / scroll et animation du pill pour `AppBaseTabs`.
 * @param options Mode pillé, grow, liste d’onglets, valeur courante.
 * @returns Refs DOM + état overflow / pill + helpers scroll.
 */
export function useAppBaseTabsOverflow(options: {
    isPilled: MaybeRefOrGetter<boolean>;
    grow: MaybeRefOrGetter<boolean>;
    tabs: MaybeRefOrGetter<unknown>;
    currentValue: MaybeRefOrGetter<string>;
}) {
    const trackRef = ref<HTMLElement | null>(null);
    const rootRef = ref<HTMLElement | null>(null) as Ref<HTMLElement | null>;
    const pillVisible = ref(false);
    const pillAnimate = ref(false);
    const pillStyle = ref<Record<string, string>>({
        width: '0px',
        height: '0px',
        transform: 'translate(0px, 0px)'
    });

    const isOverflowing = ref(false);
    const canScrollPrev = ref(false);
    const canScrollNext = ref(false);

    let resizeObserver: ResizeObserver | null = null;

    /** Met à jour overflow et disponibilité des flèches. */
    function updateScrollState() {
        if (!toValue(options.isPilled) || toValue(options.grow) || !trackRef.value) {
            isOverflowing.value = false;
            canScrollPrev.value = false;
            canScrollNext.value = false;
            return;
        }

        const track = trackRef.value;
        const hostEl = asElement(rootRef.value) ?? (track.closest('.app-base-tabs') as HTMLElement | null);
        if (!hostEl) return;

        const parent = hostEl.parentElement;
        const contentWidthOf = (el: HTMLElement) => {
            const cs = getComputedStyle(el);
            const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            return Math.max(0, el.clientWidth - pad);
        };
        // La boîte contenu du parent (header) est la largeur réelle — le host peut grandir avec les onglets.
        const available = parent ? contentWidthOf(parent) : hostEl.clientWidth;
        if (available <= 0) return;

        const tabsWidth = measureTabsWidth(track);
        const overflowing = tabsWidth > available + 1;
        isOverflowing.value = overflowing;

        if (!overflowing) {
            canScrollPrev.value = false;
            canScrollNext.value = false;
            return;
        }

        // Track contrainte (classe --scrollable) : position de scroll réelle.
        const maxScroll = track.scrollWidth - track.clientWidth;
        if (maxScroll > 1) {
            canScrollPrev.value = track.scrollLeft > 1;
            canScrollNext.value = track.scrollLeft < maxScroll - 1;
            return;
        }

        // Layout pas encore appliqué : on suppose qu'on est au début.
        canScrollPrev.value = false;
        canScrollNext.value = tabsWidth > available - ARROW_RESERVE_PX;
    }

    /**
     * Fait défiler la piste des onglets.
     * @param direction `-1` précédent, `1` suivant.
     */
    function scrollTabs(direction: -1 | 1) {
        if (!trackRef.value) return;
        const delta = Math.max(140, Math.floor(trackRef.value.clientWidth * 0.65));
        trackRef.value.scrollBy({ left: direction * delta, behavior: 'smooth' });
    }

    /**
     * Amène l’onglet actif dans la zone visible ; seule la piste défile, pas la page.
     * @param behavior `instant` à l'affichage, `smooth` à un changement d'onglet.
     */
    function scrollActiveIntoView(behavior: ScrollBehavior) {
        const track = trackRef.value;
        const active = track?.querySelector<HTMLElement>('.kit-tab--selected');
        if (!track || !active || !isOverflowing.value) return;
        const view = track.getBoundingClientRect();
        const tab = active.getBoundingClientRect();
        const left = tab.left < view.left ? tab.left - view.left : Math.max(0, tab.right - view.right);
        if (left) track.scrollBy({ left, behavior });
    }

    /**
     * Recalcule la position / taille du pill.
     * @param animate Si `true`, active la transition CSS.
     */
    function updatePill(animate = false) {
        if (!toValue(options.isPilled) || !trackRef.value) return;

        const active = trackRef.value.querySelector<HTMLElement>('.kit-tab--selected');
        if (!active || active.offsetWidth <= 0 || active.offsetHeight <= 0) return;

        pillStyle.value = measureActiveTab(trackRef.value, active);
        pillVisible.value = true;
        pillAnimate.value = animate;
    }

    function handleWindowResize() {
        updateScrollState();
        updatePill(false);
    }

    /**
     * Recalcule layout après le prochain tick (+ rAF).
     * @param animatePill Animer le pill.
     * @param scroll Défilement jusqu’à l’onglet actif, s’il est hors de la vue.
     */
    function scheduleLayoutUpdate(animatePill = false, scroll?: ScrollBehavior) {
        nextTick(() => {
            updateScrollState();
            // 2e frame : après application de --scrollable / flèches.
            requestAnimationFrame(() => {
                updateScrollState();
                updatePill(animatePill);
                if (scroll) scrollActiveIntoView(scroll);
            });
        });
    }

    /** Handler scroll de la piste. */
    function onTrackScroll() {
        updateScrollState();
        updatePill(false);
    }

    watch(
        () => toValue(options.currentValue),
        () => scheduleLayoutUpdate(true, 'smooth')
    );
    watch(
        () => toValue(options.isPilled),
        (enabled) => {
            if (!enabled) {
                pillVisible.value = false;
                pillAnimate.value = false;
                isOverflowing.value = false;
                return;
            }
            scheduleLayoutUpdate(false);
        }
    );
    watch(
        () => toValue(options.grow),
        () => scheduleLayoutUpdate(false)
    );
    watch(
        () => toValue(options.tabs),
        () => scheduleLayoutUpdate(false),
        { deep: true }
    );
    watch(isOverflowing, () => {
        nextTick(() => {
            updateScrollState();
            updatePill(false);
        });
    });

    onMounted(() => {
        scheduleLayoutUpdate(false, 'instant');
        window.addEventListener('resize', handleWindowResize);

        nextTick(() => {
            if (typeof ResizeObserver === 'undefined') return;

            resizeObserver = new ResizeObserver(() => {
                updateScrollState();
                updatePill(false);
            });

            const observe = (value: unknown) => {
                if (value instanceof Element) {
                    resizeObserver?.observe(value);
                    return;
                }
                const el = asElement(value);
                if (el) resizeObserver?.observe(el);
            };

            const rootEl = asElement(rootRef.value);
            observe(rootEl);
            if (rootEl?.parentElement) observe(rootEl.parentElement);
            observe(trackRef.value);
            observe(trackRef.value?.querySelector('.kit-slide-group__content'));
        });
    });

    onBeforeUnmount(() => {
        resizeObserver?.disconnect();
        window.removeEventListener('resize', handleWindowResize);
    });

    return {
        trackRef,
        rootRef,
        pillVisible,
        pillAnimate,
        pillStyle,
        isOverflowing,
        canScrollPrev,
        canScrollNext,
        scrollTabs,
        updateScrollState,
        updatePill,
        onTrackScroll
    };
}
