<script setup>
import AppCard from '@/components/shared/card/AppCard.vue';
import KitBreadcrumbs from '@/components/shared/breadcrumb/KitBreadcrumbs';
defineProps({
    title: String,
    breadcrumbs: Array,
    icon: String,
    text: String
});
</script>

<template>
    <AppCard class="bg-lightprimary elevation-0 rounded-md mb-8">
        <div class="px-8 py-8 py-lg-0">
            <div class="d-flex justify-space-between">
                <div class="d-flex py-0 align-center">
                    <div>
                        <h3 class="text-h3 mb-2">{{ title }}</h3>
                        <KitBreadcrumbs :items="breadcrumbs" class="text-h6 font-weight-medium pa-0 ml-n1">
                            <template v-slot:divider>
                                <div class="d-flex align-center text-h3 mt-n4">.</div>
                            </template>
                            <template v-slot:title="{ item }">
                                <h6 class="text-subtitle-1">{{ item.text }}</h6>
                            </template>
                        </KitBreadcrumbs>
                    </div>
                </div>
                <div class="d-none py-0 d-lg-block overflow-hidden">
                    <div class="mb-n16 mt-3">
                        <img src="@/assets/images/breadcrumb/ChatBc.png" alt="" />
                    </div>
                </div>
            </div>
        </div>
    </AppCard>
</template>

<style lang="scss">
.page-breadcrumb {
    .app-toolbar {
        background: transparent;
    }
}
</style>
