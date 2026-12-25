<script setup lang="ts">
/**
 * Sommaire des pages légales : construit à partir des titres `section > h2` du conteneur parent,
 * ajoute une ancre à chacun et surligne la section en cours de lecture.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';

interface TocEntry {
    id: string;
    label: string;
}

const root = ref<HTMLElement | null>(null);
const entries = ref<TocEntry[]>([]);
const activeId = ref<string | null>(null);
let headings: HTMLHeadingElement[] = [];
let frame = 0;

/** Sous l’en-tête fixe, en px : un titre atteint par un lien s’arrête juste en dessous. */
const READING_TOP = 80;
/** Bas de la zone de lecture, en part de la hauteur de l’écran. */
const READING_BOTTOM = 0.4;

function slugify(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

/** Section lue : le premier titre de la zone de lecture, sinon le dernier déjà passé. En bas de page, le dernier visible. */
function updateActive() {
    frame = 0;
    const tops = headings.map((heading) => heading.getBoundingClientRect().top);
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let index = tops.findIndex((top) => top >= READING_TOP && top <= window.innerHeight * READING_BOTTOM);
    if (atEnd) index = tops.filter((top) => top < window.innerHeight).length - 1;
    if (index < 0) index = tops.filter((top) => top < READING_TOP).length - 1;
    activeId.value = entries.value[Math.max(index, 0)]?.id ?? null;
}

function onScroll() {
    frame ||= requestAnimationFrame(updateActive);
}

onMounted(() => {
    const container = root.value?.parentElement;
    if (!container) return;

    headings = Array.from(container.querySelectorAll<HTMLHeadingElement>(':scope > section > h2'));
    entries.value = headings.map((heading) => {
        if (!heading.id) heading.id = slugify(heading.textContent ?? '');
        return { id: heading.id, label: (heading.textContent ?? '').trim() };
    });

    updateActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
});

onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    cancelAnimationFrame(frame);
});
</script>

<template>
    <nav ref="root" class="legal-toc" aria-label="Sommaire">
        <p class="legal-toc__title">Sommaire</p>
        <ol>
            <li v-for="entry in entries" :key="entry.id">
                <a :href="`#${entry.id}`" :class="{ 'is-active': entry.id === activeId }">{{ entry.label }}</a>
            </li>
        </ol>
    </nav>
</template>
