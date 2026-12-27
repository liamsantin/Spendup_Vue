/** Élément personnel ou du foyer : l'API refuse de mélanger les deux dans une même écriture. */
export function inScope(item: { isFamily?: boolean }, family: boolean): boolean {
    return (item.isFamily === true) === family;
}
