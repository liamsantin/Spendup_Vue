/**
 * Audit axe-core d'un rendu de composant (WCAG 2.2 A/AA). Le contraste n'est pas calculable sous
 * jsdom (pas de rendu CSS) : il est vérifié sur les jetons de design, pas ici.
 */
import axe from 'axe-core';

export async function axeViolations(element: Element): Promise<string[]> {
    const result = await axe.run(element, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        rules: { 'color-contrast': { enabled: false } }
    });
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
