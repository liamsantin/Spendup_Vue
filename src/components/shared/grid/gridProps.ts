/**
 * Points de rupture des props de grille (`align-md`, `cols`, `offset-lg`…), repris de Vuetify 3.12.8 (licence MIT) :
 * pas de `xs`, comme `breakpoints` de `composables/display`.
 */
export const GRID_BREAKPOINTS = ['sm', 'md', 'lg', 'xl', 'xxl'] as const;

export function capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
}
