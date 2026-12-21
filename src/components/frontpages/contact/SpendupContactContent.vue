<script setup lang="ts">
import { computed, reactive, ref, type Component } from 'vue';
import {
    ArrowRightIcon,
    ArrowUpRightIcon,
    BrandInstagramIcon,
    CheckIcon,
    CopyIcon,
    DatabaseExportIcon,
    LifebuoyIcon,
    MailIcon,
    MailOpenedIcon,
    MapPinIcon,
    SendIcon
} from 'vue-tabler-icons';
import { ApiError } from '@/features/auth/api';
import { crossHref } from '@/utils/helpers/app-target';
import {
    buildContactMailto,
    contactEmail,
    sendContactMessage,
    CONTACT_MESSAGE_MAX,
    CONTACT_MESSAGE_MIN,
    CONTACT_NAME_MAX,
    CONTACT_SUBJECTS,
    validateContactForm,
    type ContactFormErrors,
    type ContactFormValues
} from './contact-form';
import { vAnnounce } from '@/app/a11y/announcer';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppContainer from '@/components/shared/grid/AppContainer.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const { t } = useLandingI18n();

const email = contactEmail();

const form = reactive<ContactFormValues>({
    name: '',
    email: '',
    subject: 'question',
    message: '',
    consent: false
});

const errors = ref<ContactFormErrors>({});
const submitted = ref(false);
const sending = ref(false);
const sent = ref(false);
const sendError = ref<string | null>(null);
const copied = ref(false);
/** Champ piège invisible : un robot le remplit, un humain ne le voit pas. */
const website = ref('');

/** Lien de secours : le même message, ouvert dans la messagerie du visiteur. */
const fallbackMailto = computed(() => (email ? buildContactMailto(email, form, t(`landing.contact.subjects.${form.subject}`)) : null));

/** Texte de l'erreur d'un champ, dans la langue courante. */
function errorText(field: keyof ContactFormValues): string | undefined {
    const code = errors.value[field];
    return code
        ? t(`landing.contact.errors.${code}`, { min: CONTACT_MESSAGE_MIN, max: field === 'name' ? CONTACT_NAME_MAX : CONTACT_MESSAGE_MAX })
        : undefined;
}

const messageLength = computed(() => form.message.trim().length);

function revalidate() {
    if (submitted.value) errors.value = validateContactForm(form);
}

async function onSubmit() {
    if (sending.value) return;
    submitted.value = true;
    sendError.value = null;
    errors.value = validateContactForm(form);
    if (Object.keys(errors.value).length) return;
    sending.value = true;
    try {
        await sendContactMessage(form, website.value);
        sent.value = true;
    } catch (e) {
        sendError.value = e instanceof ApiError && e.status === 400 && e.message ? e.message : t('landing.contact.form.sendError');
    } finally {
        sending.value = false;
    }
}

function resetForm() {
    Object.assign(form, { name: '', email: '', subject: 'question', message: '', consent: false });
    errors.value = {};
    submitted.value = false;
    sent.value = false;
    sendError.value = null;
}

async function copyEmail() {
    if (!email) return;
    try {
        await navigator.clipboard.writeText(email);
        copied.value = true;
        window.setTimeout(() => (copied.value = false), 2000);
    } catch {
        // presse-papiers indisponible : l'adresse reste affichée et sélectionnable
    }
}

type ContactChannel = { key: string; icon: Component; title: string; text: string } & (
    | { action: 'copy' }
    | { to: string; linkLabel: string }
    | { href: string; linkLabel: string }
);

const channels = computed<ContactChannel[]>(() => [
    ...(email
        ? [
              {
                  key: 'write',
                  icon: MailIcon,
                  title: t('landing.contact.channels.write.title'),
                  text: t('landing.contact.channels.write.text'),
                  action: 'copy' as const
              }
          ]
        : []),
    {
        key: 'user',
        icon: LifebuoyIcon,
        title: t('landing.contact.channels.user.title'),
        text: t('landing.contact.channels.user.text'),
        href: crossHref('app', '/auth?tab=login'),
        linkLabel: t('landing.contact.channels.user.link')
    },
    {
        key: 'data',
        icon: DatabaseExportIcon,
        title: t('landing.contact.channels.data.title'),
        text: t('landing.contact.channels.data.text'),
        to: '/protection-des-donnees',
        linkLabel: t('landing.contact.channels.data.link')
    },
    {
        key: 'follow',
        icon: BrandInstagramIcon,
        title: t('landing.contact.channels.follow.title'),
        text: t('landing.contact.channels.follow.text'),
        href: 'https://www.instagram.com/spendupapp/',
        linkLabel: '@spendupapp'
    }
]);
</script>

<template>
    <div class="contact-page">
        <section class="contact-main">
            <AppContainer class="max-width-1218">
                <div class="contact-layout">
                    <div class="contact-intro">
                        <div class="contact-hero__copy">
                            <span class="contact-kicker su-hero-in">{{ t('landing.contact.kicker') }}</span>
                            <h1 class="textPrimary su-hero-in" style="--su-in-delay: 80ms">
                                {{ t('landing.contact.title') }} <span class="s-primary">{{ t('landing.contact.titleAccent') }}</span>
                            </h1>
                            <p class="text-medium-emphasis su-hero-in" style="--su-in-delay: 160ms">
                                {{ t('landing.contact.lead') }}
                            </p>
                        </div>
                        <aside class="contact-aside">
                            <article v-for="channel in channels" :key="channel.key" class="contact-channel">
                                <span class="contact-channel__icon"><component :is="channel.icon" size="21" stroke-width="1.7" /></span>
                                <div>
                                    <h3 class="textPrimary">{{ channel.title }}</h3>
                                    <p class="text-medium-emphasis">{{ channel.text }}</p>
                                    <button
                                        v-if="'action' in channel && email"
                                        type="button"
                                        class="contact-channel__email"
                                        @click="copyEmail"
                                    >
                                        <span>{{ email }}</span>
                                        <component :is="copied ? CheckIcon : CopyIcon" size="16" />
                                        <span class="contact-sr">{{
                                            copied ? t('landing.contact.copied') : t('landing.contact.copy')
                                        }}</span>
                                    </button>
                                    <RouterLink v-else-if="'to' in channel" :to="channel.to" class="contact-channel__link">
                                        {{ channel.linkLabel }}
                                        <ArrowRightIcon size="16" />
                                    </RouterLink>
                                    <a
                                        v-else-if="'href' in channel"
                                        :href="channel.href"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="contact-channel__link"
                                    >
                                        {{ channel.linkLabel }}
                                        <ArrowUpRightIcon size="16" />
                                    </a>
                                </div>
                            </article>

                            <div class="contact-swiss">
                                <svg viewBox="0 0 32 32" aria-hidden="true">
                                    <rect width="32" height="32" fill="#E4002B" />
                                    <rect x="13" y="6" width="6" height="20" fill="#FFFFFF" />
                                    <rect x="6" y="13" width="20" height="6" fill="#FFFFFF" />
                                </svg>
                                <div>
                                    <strong>{{ t('landing.contact.swissTitle') }}</strong>
                                    <span><MapPinIcon size="14" /> {{ t('landing.contact.swissText') }}</span>
                                </div>
                            </div>
                        </aside>
                    </div>

                    <div class="contact-card">
                        <div v-if="sent" v-announce class="contact-sent">
                            <span class="contact-sent__icon"><MailOpenedIcon size="30" stroke-width="1.6" /></span>
                            <h2 class="textPrimary">{{ t('landing.contact.sent.title') }}</h2>
                            <p class="text-medium-emphasis">
                                {{ t('landing.contact.sent.before') }}
                                <strong>{{ form.email.trim() }}</strong
                                >{{ t('landing.contact.sent.after') }}
                            </p>
                            <AppButton color="primary" variant="outlined" size="large" class="text-none" @click="resetForm">
                                {{ t('landing.contact.sent.again') }}
                            </AppButton>
                        </div>

                        <form v-else class="contact-form" novalidate @submit.prevent="onSubmit">
                            <header class="contact-form__head">
                                <h2 class="textPrimary">{{ t('landing.contact.form.title') }}</h2>
                                <p class="text-medium-emphasis">{{ t('landing.contact.form.text') }}</p>
                            </header>

                            <fieldset class="contact-subjects">
                                <legend>{{ t('landing.contact.form.subjectLegend') }}</legend>
                                <label
                                    v-for="subject in CONTACT_SUBJECTS"
                                    :key="subject.value"
                                    class="contact-subject"
                                    :class="{ 'is-active': form.subject === subject.value }"
                                >
                                    <input v-model="form.subject" type="radio" name="subject" :value="subject.value" />
                                    <CheckIcon v-if="form.subject === subject.value" size="15" stroke-width="2.4" />
                                    {{ t(`landing.contact.subjects.${subject.value}`) }}
                                </label>
                            </fieldset>

                            <div class="contact-form__row">
                                <AppTextField
                                    v-model="form.name"
                                    :label="t('landing.contact.form.name')"
                                    variant="outlined"
                                    color="primary"
                                    autocomplete="name"
                                    :maxlength="CONTACT_NAME_MAX"
                                    :error-messages="errorText('name')"
                                    @update:model-value="revalidate"
                                />
                                <AppTextField
                                    v-model="form.email"
                                    :label="t('landing.contact.form.email')"
                                    type="email"
                                    variant="outlined"
                                    color="primary"
                                    autocomplete="email"
                                    :error-messages="errorText('email')"
                                    @update:model-value="revalidate"
                                />
                            </div>

                            <AppTextarea
                                v-model="form.message"
                                :label="t('landing.contact.form.message')"
                                variant="outlined"
                                color="primary"
                                rows="6"
                                auto-grow
                                :maxlength="CONTACT_MESSAGE_MAX"
                                :counter="CONTACT_MESSAGE_MAX"
                                :counter-value="() => messageLength"
                                :error-messages="errorText('message')"
                                @update:model-value="revalidate"
                            />

                            <AppCheckboxField
                                v-model="form.consent"
                                color="primary"
                                density="comfortable"
                                :error-messages="errorText('consent')"
                                @update:model-value="revalidate"
                            >
                                <template #label>
                                    <i18n-t keypath="landing.contact.form.consent" tag="span" class="contact-consent" scope="global">
                                        <template #link>
                                            <RouterLink to="/protection-des-donnees" @click.stop>{{
                                                t('landing.contact.form.consentLink')
                                            }}</RouterLink>
                                        </template>
                                    </i18n-t>
                                </template>
                            </AppCheckboxField>

                            <!-- Champ piège : hors écran, ignoré des lecteurs d'écran et du remplissage automatique -->
                            <div class="contact-trap" aria-hidden="true">
                                <label for="contact-website">{{ t('landing.contact.form.website') }}</label>
                                <input id="contact-website" v-model="website" type="text" name="website" tabindex="-1" autocomplete="off" />
                            </div>

                            <p v-if="sendError" class="contact-form__error" role="alert">
                                {{ sendError }}
                                <template v-if="fallbackMailto">
                                    <a :href="fallbackMailto">{{ t('landing.contact.form.openMail') }}</a>
                                </template>
                            </p>

                            <div class="contact-form__actions">
                                <AppButton
                                    type="submit"
                                    color="primary"
                                    size="x-large"
                                    flat
                                    class="text-none px-8"
                                    :loading="sending"
                                    :disabled="sending"
                                >
                                    <SendIcon size="18" class="me-2" />
                                    {{ t('landing.contact.form.send') }}
                                </AppButton>
                                <span class="contact-form__hint">{{ t('landing.contact.form.hint') }}</span>
                            </div>
                        </form>
                    </div>
                </div>
            </AppContainer>
        </section>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/pages/contact';
</style>
