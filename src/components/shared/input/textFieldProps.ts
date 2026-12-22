import type { PropType } from 'vue';
import { forwardedKeys, omit } from '@/components/shared/kit/inputHelpers';
import { kitFieldProps } from './KitField';
import { kitInputProps } from './KitInput';

/** Props du champ texte maison, reprises par la liste de choix et l'autocomplétion (`makeVTextFieldProps` de Vuetify). */
export const textFieldProps = {
    autofocus: Boolean,
    counter: [Boolean, Number, String],
    counterValue: [Number, Function] as PropType<number | ((value: never) => number)>,
    prefix: String,
    placeholder: String,
    persistentPlaceholder: Boolean,
    persistentCounter: Boolean,
    suffix: String,
    role: String,
    type: { type: String, default: 'text' },
    modelModifiers: Object as PropType<Record<string, boolean>>,
    autocomplete: String,
    ...omit(kitInputProps, ['direction']),
    ...kitFieldProps
};

/** Props passées par les composants à leur `AppTextField` (`VTextField.filterProps`). */
export const TEXT_FIELD_KEYS = forwardedKeys(textFieldProps);
