/** Clavier Apple : les raccourcis passent par la touche Commande. */
export const isAppleKeyboard = /Mac|iPhone|iPad/.test(navigator.platform);

/** Raccourci tel qu'il se lit sur le clavier : `⌘ K` sur Mac, `Ctrl K` ailleurs. */
export function shortcutLabel(key: string): string {
    return isAppleKeyboard ? `⌘ ${key}` : `Ctrl ${key}`;
}
