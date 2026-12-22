import type { ComponentInternalInstance, VNode } from 'vue';

/**
 * `findChildrenWithProvide` de Vuetify 3.12.8 (licence MIT) : composants enfants qui fournissent `key`, dans l'ordre du
 * rendu. Donne sa place à un élément de groupe ou de mise en page ajouté au milieu des autres.
 */
export function findChildrenWithProvide(key: symbol, vnode?: unknown): ComponentInternalInstance[] {
    if (!vnode || typeof vnode !== 'object') return [];
    if (Array.isArray(vnode)) return vnode.flatMap((child) => findChildrenWithProvide(key, child));
    const node = vnode as VNode & { ssContent?: VNode };
    if (node.suspense) return findChildrenWithProvide(key, node.ssContent);
    if (Array.isArray(node.children)) return node.children.flatMap((child) => findChildrenWithProvide(key, child));
    if (node.component) {
        const { provides } = node.component as unknown as { provides: object };
        if (Object.getOwnPropertyDescriptor(provides, key)) return [node.component];
        if (node.component.subTree) return findChildrenWithProvide(key, node.component.subTree);
    }
    return [];
}
