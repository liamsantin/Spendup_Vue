/**
 * Page Téléchargements : le bouton mène à l'installeur publié (ou à `VITE_WINDOWS_APP_DOWNLOAD_URL`), le poids affiché
 * est celui du fichier, et les adresses `/telechargements` et `/download` ouvrent la page.
 */
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createVuetify } from 'vuetify';
import { i18n } from '@/plugins/i18n';
import SpendupDownloadContent from '@/components/frontpages/download/SpendupDownloadContent.vue';
import FrontPagesRoutes from '@/router/FrontPagesRoutes';
import { crossHref } from '@/utils/helpers/app-target';
import { getWindowsDownloadUrl, WINDOWS_INSTALLER_PATH, WINDOWS_INSTALLER_SIZE_MB } from '@/utils/helpers/windows-installer-helpers';

function render() {
    return mount(SpendupDownloadContent, {
        global: { plugins: [i18n, createVuetify()], directives: { reveal: {} }, mocks: { $crossHref: crossHref } }
    });
}

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('page Téléchargements', () => {
    it('télécharge l’installeur du site', () => {
        const link = render().get('[data-test="download-windows"]');
        expect(link.element.tagName).toBe('A');
        expect(link.attributes('href')).toBe('/downloads/SpendUp-Setup-x64.msi');
        expect(link.attributes('download')).toBeDefined();
        expect(link.text()).toBe('Télécharger pour Windows');
    });

    it('suit VITE_WINDOWS_APP_DOWNLOAD_URL quand elle est renseignée', () => {
        vi.stubEnv('VITE_WINDOWS_APP_DOWNLOAD_URL', '  https://fichiers.example.ch/SpendUp.msi ');
        expect(render().get('[data-test="download-windows"]').attributes('href')).toBe('https://fichiers.example.ch/SpendUp.msi');
        vi.stubEnv('VITE_WINDOWS_APP_DOWNLOAD_URL', '   ');
        expect(getWindowsDownloadUrl()).toBe(WINDOWS_INSTALLER_PATH);
    });

    it('annonce le poids du fichier publié', () => {
        const file = resolve('public', WINDOWS_INSTALLER_PATH.slice(1));
        expect(existsSync(file)).toBe(true);
        expect(WINDOWS_INSTALLER_SIZE_MB).toBe(Math.round(statSync(file).size / 1e6));
        expect(render().text()).toContain(`environ ${WINDOWS_INSTALLER_SIZE_MB} Mo`);
    });

    it('relie le sommaire aux sections, et les autres appareils à la connexion et à l’inscription', () => {
        const page = render();
        const anchors = page.findAll('a[href^="#"]').map((a) => a.attributes('href')!);
        expect(anchors).toHaveLength(5);
        for (const anchor of anchors) expect(page.find(anchor).exists()).toBe(true);
        const others = page.get('#autres-appareils');
        expect(others.findAll('a').map((a) => a.attributes('href'))).toEqual(['/auth?tab=register', '/auth?tab=login']);
    });

    it('s’ouvre sur /telechargements, et /download y renvoie', async () => {
        const router = createRouter({ history: createMemoryHistory(), routes: [FrontPagesRoutes] });
        expect(router.resolve('/telechargements').name).toBe('Download');
        // la garde arrête la navigation après la redirection, avant le chargement de la page
        const opened: string[] = [];
        router.beforeEach((to) => {
            opened.push(to.fullPath);
            return false;
        });
        await router.push('/download');
        expect(opened).toEqual(['/telechargements']);
    });
});
