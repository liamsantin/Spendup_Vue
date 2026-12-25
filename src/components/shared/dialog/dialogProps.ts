import { DialogTransition } from '@/components/shared/kit/dialogTransition';
import { forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { overlayProps, withDefaults } from '@/components/shared/overlay/overlayProps';

/** Props du dialogue (`makeVDialogProps` de Vuetify 3.12.8, licence MIT), partagées avec le panneau du bas. */
export const dialogProps = {
    fullscreen: Boolean,
    scrollable: Boolean,
    ...withDefaults(overlayProps, {
        captureFocus: true,
        returnFocus: true,
        origin: 'center center',
        scrollStrategy: 'block',
        transition: { component: DialogTransition },
        zIndex: 2400,
        retainFocus: true
    })
};

/** Noms des props que le panneau du bas passe à son dialogue. */
export const DIALOG_KEYS = forwardedKeys(dialogProps);
