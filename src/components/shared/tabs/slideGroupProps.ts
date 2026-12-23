import type { PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { displayProps } from '@/components/shared/kit/display';
import { groupProps } from '@/components/shared/kit/groupRoot';
import { forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { componentProps, tagProps } from '@/components/shared/kit/styling';

const SLIDE_GROUP_KEY = Symbol.for('app:kit-slide-group');

export const slideGroupProps = {
    centerActive: Boolean,
    scrollToActive: { type: Boolean, default: true },
    contentClass: null,
    direction: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    symbol: { type: null as unknown as PropType<symbol>, default: SLIDE_GROUP_KEY },
    nextIcon: { type: IconValueProp, default: '$next' },
    prevIcon: { type: IconValueProp, default: '$prev' },
    showArrows: { type: [Boolean, String] as PropType<boolean | 'always' | 'desktop' | 'mobile' | 'never'> },
    ...componentProps,
    ...displayProps,
    ...tagProps(),
    ...groupProps({ selectedClass: 'kit-slide-group-item--active' })
};

export const SLIDE_GROUP_KEYS = forwardedKeys(slideGroupProps);
