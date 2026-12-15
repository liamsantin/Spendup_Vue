import { benchStage, forceState, openBench, snapElement, sweepSection, test } from '../support/bench';

const SECTION = 'BoutonsBench';

test.describe('Banc — boutons et petits éléments', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        await sweepSection(page, SECTION);
    });

    test('états forcés : survol, focus clavier, appui', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of ['btn--primaire', 'btn--plat']) {
            const button = benchStage(page, id).getByRole('button');
            for (const state of ['hover', 'focus-visible', 'active'] as const) {
                const release = await forceState(button, state === 'focus-visible' ? ['focus', 'focus-visible'] : [state]);
                await snapElement(benchStage(page, id), `${id}--${state}`, { aria: false });
                await release();
            }
        }
    });
});
