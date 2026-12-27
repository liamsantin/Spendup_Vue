import { expect, openDemoPage, test } from './fixtures';

test('une transaction supprimée revient avec Ctrl+Z', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/finances/transactions', 'Transactions');
    const rows = page.getByRole('main').locator('.tx-row');
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    // En desktop, les boutons de la ligne apparaissent au survol ; en mobile, ils sont dans un menu.
    await rows.first().hover();
    const more = rows.first().getByRole('button', { name: 'Plus d’actions' });
    if (await more.isVisible()) await more.click();
    await page.getByRole('button', { name: 'Supprimer' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();

    const bar = page.locator('.undo-bar');
    await expect(bar).toContainText('Transaction supprimée.');
    await expect(rows).toHaveCount(before - 1);
    await checkA11y('.undo-bar');

    await page.keyboard.press('Control+z');
    await expect(bar).toContainText('C’est annulé.');
    await expect(rows).toHaveCount(before);
});

test('une notification reportée quitte la boîte et se remet en place', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/notifications', 'Notifications');
    const menu = page
        .getByRole('main')
        .getByRole('button', { name: /^Reporter : / })
        .first();
    const title = ((await menu.getAttribute('aria-label')) ?? '').replace('Reporter : ', '');
    await menu.click();
    await page.getByRole('button', { name: 'Demain', exact: true }).click();

    await expect(page.locator('.undo-bar')).toContainText('Notification reportée au');
    await page.getByRole('button', { name: '1 notification reportée' }).click();
    const restore = page.getByRole('button', { name: `Remettre dans la boîte : ${title}` });
    await expect(restore).toBeVisible();
    await checkA11y('main');
    await restore.click();
    await expect(restore).toBeHidden();
    await expect(page.getByRole('button', { name: `Reporter : ${title}` })).toBeVisible();
});
