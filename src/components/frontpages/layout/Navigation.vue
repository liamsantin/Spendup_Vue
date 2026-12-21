<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import Logo from '@/layouts/full/logo/Logo.vue';
import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import { APP_TARGET, crossHref } from '@/utils/helpers/app-target';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppChip from '@/components/shared/chip/AppChip.vue';

const { t } = useLandingI18n();

const props = withDefaults(
    defineProps<{
        /** Navigation horizontale desktop (lg+) */
        mobile?: boolean;
        /** Menu déroulant mobile/tablette (remplace le drawer) */
        dropdown?: boolean;
    }>(),
    { mobile: false, dropdown: false }
);

const emit = defineEmits<{ navigate: [] }>();

const route = useRoute();

const navigation = computed(() => {
    const items = [
        { menu: t('landing.nav.home'), href: '/', badge: false },
        { menu: t('landing.nav.features'), href: '/fonctionnalites', badge: false },
        ...(isPricingPageEnabled() ? [{ menu: t('landing.nav.pricing'), href: '/tarifs', badge: false }] : []),
        { menu: t('landing.nav.about'), href: '/a-propos', badge: false },
        { menu: t('landing.nav.contact'), href: '/contact', badge: false }
    ];
    return items;
});

/** Sur les cibles `app` et `demo`, les pages publiques vivent sur un autre domaine : lien classique, pas de routeur. */
const external = APP_TARGET === 'app' || APP_TARGET === 'demo';
const linkProps = (href: string) => (external ? { href: crossHref('landing', href) } : { to: href });

const isActive = (href: string) => !external && (href === '/' ? route.path === '/' : route.path.startsWith(href));

const linkClass = (href: string) => [
    'text-15 font-weight-medium text-decoration-none text-hover-primary d-flex align-center ga-2 px-3 py-lg-1 py-2',
    props.mobile ? 'w-100' : 'flex-shrink-0',
    isActive(href) ? 'text-primary light-primary rounded-md' : ''
];
</script>

<template>
    <nav v-if="!mobile && !dropdown" class="front-nav front-nav--desktop d-flex align-center flex-wrap ga-2">
        <component
            :is="external ? 'a' : RouterLink"
            v-for="(item, i) in navigation"
            :key="i"
            v-bind="linkProps(item.href)"
            :class="linkClass(item.href)"
        >
            {{ item.menu }}
            <AppChip v-if="item.badge" rounded="md" class="font-weight-semibold h-23" color="primary" size="small" label> New </AppChip>
        </component>
    </nav>

    <nav v-else-if="dropdown" class="front-nav-dropdown" :aria-label="t('landing.nav.menuLabel')">
        <ul class="front-nav-dropdown__links">
            <li v-for="(item, i) in navigation" :key="i">
                <component
                    :is="external ? 'a' : RouterLink"
                    v-bind="linkProps(item.href)"
                    :aria-current="isActive(item.href) ? 'page' : undefined"
                    :class="{ 'is-active': isActive(item.href) }"
                    @click="emit('navigate')"
                >
                    {{ item.menu }}
                </component>
            </li>
        </ul>

        <div class="front-nav-dropdown__actions">
            <AppButton
                class="text-none"
                size="x-large"
                variant="outlined"
                block
                :href="$crossHref('demo', '/demo')"
                @click="emit('navigate')"
                >{{ t('landing.header.demo') }}</AppButton
            >
            <AppButton
                class="text-none"
                size="x-large"
                flat
                block
                :href="$crossHref('app', '/auth?tab=register')"
                @click="emit('navigate')"
                >{{ t('landing.header.register') }}</AppButton
            >
            <AppButton
                class="text-none"
                size="x-large"
                variant="outlined"
                block
                :href="$crossHref('app', '/auth?tab=login')"
                @click="emit('navigate')"
            >
                {{ t('landing.header.login') }}
            </AppButton>
        </div>
    </nav>

    <div v-else class="front-nav front-nav--mobile d-flex flex-column w-100 ga-4 pa-6">
        <div class="mb-2">
            <Logo home-to="/" />
        </div>

        <component
            :is="external ? 'a' : RouterLink"
            v-for="(item, i) in navigation"
            :key="i"
            v-bind="linkProps(item.href)"
            :class="linkClass(item.href)"
        >
            {{ item.menu }}
            <AppChip v-if="item.badge" rounded="md" class="font-weight-semibold h-23" color="primary" size="small" label> New </AppChip>
        </component>

        <AppButton
            class="custom-hover-primary bg-primary d-flex w-100 text-white h-43 px-5 transform-none mt-2"
            flat
            :href="$crossHref('app', '/auth?tab=login')"
        >
            <span class="text-white">{{ t('landing.header.login') }}</span>
        </AppButton>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/layout/navigation';
</style>
