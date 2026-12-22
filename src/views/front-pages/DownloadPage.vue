<script setup lang="ts">
import AnnounceBar from '@/components/frontpages/layout/AnnounceBar.vue';
import Header from '@/components/frontpages/layout/Header.vue';
import Footer from '@/components/frontpages/layout/Footer.vue';
import SpendupDownloadContent from '@/components/frontpages/download/SpendupDownloadContent.vue';
</script>

<template>
    <div class="front-wraper">
        <AnnounceBar />
        <Header />

        <div>
            <SpendupDownloadContent />
        </div>

        <Footer />
    </div>
</template>
