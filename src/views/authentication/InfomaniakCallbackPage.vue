<script setup lang="ts">
/**
 * Page de retour d'Infomaniak (`/auth/infomaniak/callback`), ouverte dans la fenêtre de connexion : relaie le code
 * à la page qui a lancé la connexion, puis ferme la fenêtre. Le code n'est jamais échangé ici.
 */
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { relayInfomaniakCallback } from '@/features/auth/infomaniak-oauth';

const { t } = useI18n();
const relayed = ref(false);

onMounted(() => {
    relayInfomaniakCallback(window.location.search);
    // Le code ne doit pas rester dans l'historique ni dans la barre d'adresse.
    window.history.replaceState(null, '', window.location.pathname);
    relayed.value = true;
    window.close();
});
</script>

<template>
    <div class="d-flex align-center justify-center pa-8 text-center" style="min-height: 60vh">
        <p class="text-body-1 text-medium-emphasis">
            {{ relayed ? t('auth.infomaniak.callbackDone') : t('auth.infomaniak.callbackRelaying') }}
        </p>
    </div>
</template>
