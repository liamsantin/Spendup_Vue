import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import LegalToc from '@/components/frontpages/legal/LegalToc.vue';

const PAGE = {
    components: { LegalToc },
    template: '<div><LegalToc /><section v-for="n in 4" :key="n"><h2>{{ n }}. Section</h2></section></div>'
};

/** Écran de 1000 px : la zone de lecture va de 80 à 400 px. */
let tops: number[] = [];
let wrapper: VueWrapper;

const active = () => wrapper.findAll('.is-active').map((link) => link.text());

async function scrollTo(next: number[], left = 5000) {
    tops = next;
    vi.stubGlobal('scrollY', 0);
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(1000 + left);
    window.dispatchEvent(new Event('scroll'));
    await nextTick();
}

describe('sommaire des pages légales', () => {
    beforeEach(() => {
        vi.stubGlobal('innerHeight', 1000);
        vi.stubGlobal('requestAnimationFrame', (run: () => void) => (run(), 0));
        vi.spyOn(HTMLHeadingElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLHeadingElement) {
            return { top: tops[Number.parseInt(this.textContent ?? '', 10) - 1] } as DOMRect;
        });
        tops = [700, 1200, 1700, 2200];
        wrapper = mount(PAGE);
    });

    afterEach(() => {
        wrapper.unmount();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('ouvre sur la première section', async () => {
        await scrollTo([700, 1200, 1700, 2200]);
        expect(active()).toEqual(['1. Section']);
    });

    it('un lien vers une section courte la garde en avant, même si la suivante est proche', async () => {
        await scrollTo([-300, 90, 360, 900]);
        expect(active()).toEqual(['2. Section']);
    });

    it('suit un saut : aucun titre dans la zone de lecture, la section entamée est la dernière passée', async () => {
        await scrollTo([-2000, -1500, -300, 900]);
        expect(active()).toEqual(['3. Section']);
        await scrollTo([700, 1200, 1700, 2200]);
        expect(active()).toEqual(['1. Section']);
    });

    it('en bas de page, met en avant la dernière section visible', async () => {
        await scrollTo([-900, -400, 300, 800], 0);
        expect(active()).toEqual(['4. Section']);
    });
});
