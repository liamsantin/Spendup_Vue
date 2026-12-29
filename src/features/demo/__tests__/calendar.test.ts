import { beforeEach, describe, expect, it } from 'vitest';
import { demoEventsForMonth, demoOccurrences, routeCalendar } from '@/features/demo/calendar';
import { resetDemoDb } from '@/features/demo/db';
import type {
    CalendarEvent,
    CalendarFeed,
    CalendarOccurrencesResult,
    CalendarSourceSetting,
    CalendarYear,
    CreatedCalendarFeed
} from '@/features/calendar/types';

describe('demoEventsForMonth', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('reprend les écritures de novembre sans doubler le salaire', () => {
        const events = demoEventsForMonth(2026, 10);
        const titles = events.map((event) => event.title);
        expect(titles.filter((title) => title.startsWith('Salaire'))).toEqual(['Salaire novembre']);
        expect(events.find((event) => event.title === 'Loyer')?.amount).toBe(-1850);
        expect(events.find((event) => event.title === 'Versement vacances')?.kind).toBe('goal');
    });

    it('projette le rythme mensuel quand le mois n’a pas d’écritures', () => {
        const events = demoEventsForMonth(2026, 11);
        expect(events.map((event) => event.title)).toContain('Salaire décembre');
        expect(events.find((event) => event.title === 'Loyer')?.date).toBe('2026-12-02');
    });
});

describe('demoOccurrences', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('sert la grille au format de l’API, mois voisins compris', () => {
        const result = demoOccurrences('2026-10-26', '2026-12-06');
        const loyer = result.items.find((o) => o.title === 'Loyer' && o.startDate === '2026-12-02');
        expect(loyer).toMatchObject({ sourceKey: 'recurringExpense', amount: -1850, currency: 'CHF', isFullDay: true });
        expect(result.items.find((o) => o.title === 'Dentiste')).toMatchObject({ sourceKey: null, eventPublicId: 'DEMOEVTDENT' });
        expect(result.items.some((o) => o.isFullDay && (o.endDate ?? '') < '2026-10-26')).toBe(false);
    });

    it('garde un séjour qui commence avant la fenêtre', () => {
        const result = demoOccurrences('2026-11-21', '2026-11-30');
        expect(result.items.find((o) => o.title === 'Week-end au Tessin')).toMatchObject({
            startDate: '2026-11-20',
            endDate: '2026-11-22'
        });
    });

    it('déplie le cours hebdomadaire, chaque mercredi', () => {
        const swims = demoOccurrences('2026-12-01', '2026-12-31').items.filter((o) => o.title === 'Cours de natation');
        expect(swims.map((o) => new Date(o.startUtc!).getDate())).toEqual([2, 9, 16, 23, 30]);
        expect(swims.every((o) => o.isRecurring && new Date(o.startUtc!).getHours() === 18)).toBe(true);
    });

    it('ne renvoie aucun montant en mode discret', () => {
        expect(demoOccurrences('2026-12-01', '2026-12-31').items.some((o) => o.amount != null)).toBe(true);
        routeCalendar('PATCH', '/api/calendar/preferences', new URLSearchParams(), { discreetMode: true });
        const hidden = demoOccurrences('2026-12-01', '2026-12-31').items;
        expect(hidden.length).toBeGreaterThan(0);
        expect(hidden.every((o) => o.amount == null)).toBe(true);
        const prefs = routeCalendar('GET', '/api/calendar/preferences', new URLSearchParams())!.body as { discreetMode: boolean };
        expect(prefs.discreetMode).toBe(true);
    });

    it('enregistre la fréquence du résumé (aucun par défaut)', () => {
        const read = () =>
            (routeCalendar('GET', '/api/calendar/preferences', new URLSearchParams())!.body as { digestFrequency: string }).digestFrequency;
        expect(read()).toBe('none');
        routeCalendar('PATCH', '/api/calendar/preferences', new URLSearchParams(), { digestFrequency: 'weekly' });
        expect(read()).toBe('weekly');
    });
});

describe('routeCalendar', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    const get = (from: string, to: string) =>
        routeCalendar('GET', '/api/calendar/occurrences', new URLSearchParams({ from, to }))!.body as CalendarOccurrencesResult;
    const titlesOn = (ymd: string) => get(ymd, ymd).items.map((o) => o.title);

    it('enregistre les réglages généraux', () => {
        const saved = routeCalendar('PATCH', '/api/calendar/preferences', new URLSearchParams(), {
            defaultView: 'week',
            showWeekNumbers: true,
            clearDefaultReminder: true
        })!.body as { defaultView: string; showWeekNumbers: boolean; defaultReminderMinutes: number | null };
        expect(saved).toMatchObject({ defaultView: 'week', showWeekNumbers: true, defaultReminderMinutes: null });
        const again = routeCalendar('GET', '/api/calendar/preferences', new URLSearchParams())!.body as { defaultView: string };
        expect(again.defaultView).toBe('week');
    });

    it('enregistre le groupe Social et sert un agenda sans invité ni partage', () => {
        const saved = routeCalendar('PATCH', '/api/calendar/preferences', new URLSearchParams(), {
            eventInvitesFrom: 'nobody',
            autoAcceptFamilyInvites: true,
            showDeclinedEvents: true
        })!.body;
        expect(saved).toMatchObject({ eventInvitesFrom: 'nobody', autoAcceptFamilyInvites: true, showDeclinedEvents: true });
        const query = new URLSearchParams();
        expect(routeCalendar('GET', '/api/calendar/invitations', query)!.body).toEqual({ items: [] });
        expect(routeCalendar('GET', '/api/calendar-events/DEMOEVTDENT/participants', query)!.body).toMatchObject({ items: [], pending: 0 });
        expect(routeCalendar('GET', '/api/calendar-events/DEMOEVTDENT/poll', query)!.body).toMatchObject({
            isOrganizer: false,
            options: []
        });
        expect(routeCalendar('GET', '/api/calendars/x/shares', query)!.body).toEqual({ items: [] });
        expect(routeCalendar('GET', '/api/calendar/transactions/TXN0001/budget-events', query)!.body).toEqual({ items: [] });
        expect(() => routeCalendar('PUT', '/api/calendar-events/DEMOEVTDENT/response', query, { status: 'accepte' })).toThrow(
            'Disponible avec un compte.'
        );
    });

    it('ne répond qu’aux chemins du calendrier', () => {
        expect(routeCalendar('GET', '/api/accounts', new URLSearchParams())).toBeNull();
    });

    it('refuse une fenêtre invalide et ce qui demande un compte', () => {
        expect(() =>
            routeCalendar('GET', '/api/calendar/occurrences', new URLSearchParams({ from: '2026-12-31', to: '2026-12-01' }))
        ).toThrow();
        expect(() => routeCalendar('POST', '/api/calendar/ics/import', new URLSearchParams(), {})).toThrow('Disponible avec un compte.');
    });

    it('crée, lit et supprime un événement', () => {
        const created = routeCalendar('POST', '/api/calendar-events', new URLSearchParams(), {
            calendarPublicId: null,
            title: 'Apéro',
            isFullDay: true,
            startDate: '2026-11-27',
            reminders: []
        })!.body as CalendarEvent;
        expect(titlesOn('2026-11-27')).toContain('Apéro');
        expect(routeCalendar('GET', `/api/calendar-events/${created.publicId}`, new URLSearchParams())!.body).toMatchObject({
            title: 'Apéro',
            endDate: '2026-11-27'
        });

        routeCalendar('DELETE', `/api/calendar-events/${created.publicId}`, new URLSearchParams({ rowVersion: '1', scope: 'series' }));
        expect(titlesOn('2026-11-27')).not.toContain('Apéro');
    });

    it('modifie une occurrence, coupe la série et refuse une version périmée', () => {
        const occ = get('2026-12-09', '2026-12-09').items.find((o) => o.title === 'Cours de natation')!;
        const start = occ.id.slice('DEMOEVTSWIM:'.length);
        const one = routeCalendar('PATCH', '/api/calendar-events/DEMOEVTSWIM', new URLSearchParams(), {
            rowVersion: 1,
            scope: 'occurrence',
            occurrenceStart: start,
            title: 'Natation (bassin extérieur)'
        })!.body as CalendarEvent;
        expect(one.rowVersion).toBe(2);
        expect(titlesOn('2026-12-09')).toContain('Natation (bassin extérieur)');
        expect(titlesOn('2026-12-02')).toContain('Cours de natation');

        expect(() =>
            routeCalendar('PATCH', '/api/calendar-events/DEMOEVTSWIM', new URLSearchParams(), {
                rowVersion: 1,
                scope: 'series',
                title: 'X'
            })
        ).toThrow('modifié entre-temps');

        const next = routeCalendar('PATCH', '/api/calendar-events/DEMOEVTSWIM', new URLSearchParams(), {
            rowVersion: 2,
            scope: 'following',
            occurrenceStart: start,
            title: 'Aquagym'
        })!.body as CalendarEvent;
        expect(next.publicId).not.toBe('DEMOEVTSWIM');
        expect(titlesOn('2026-12-02')).toContain('Cours de natation');
        // L'exception du 9 suit la nouvelle série ; les mercredis suivants prennent le nouveau titre.
        expect(titlesOn('2026-12-09')).toContain('Natation (bassin extérieur)');
        expect(titlesOn('2026-12-16')).toContain('Aquagym');
        expect(titlesOn('2026-12-16')).not.toContain('Cours de natation');
    });

    it('supprime une seule occurrence ou les suivantes', () => {
        const startOn = (ymd: string) =>
            get(ymd, ymd)
                .items.find((o) => o.eventPublicId === 'DEMOEVTSWIM')!
                .id.slice('DEMOEVTSWIM:'.length);
        routeCalendar(
            'DELETE',
            '/api/calendar-events/DEMOEVTSWIM',
            new URLSearchParams({ rowVersion: '1', scope: 'occurrence', occurrenceStart: startOn('2026-12-09') })
        );
        expect(titlesOn('2026-12-09')).not.toContain('Cours de natation');
        expect(titlesOn('2026-12-16')).toContain('Cours de natation');

        routeCalendar(
            'DELETE',
            '/api/calendar-events/DEMOEVTSWIM',
            new URLSearchParams({ rowVersion: '2', scope: 'following', occurrenceStart: startOn('2026-12-16') })
        );
        expect(titlesOn('2026-12-02')).toContain('Cours de natation');
        expect(titlesOn('2026-12-16')).not.toContain('Cours de natation');
        expect(titlesOn('2026-12-23')).not.toContain('Cours de natation');
    });
});

describe('routeCalendar : séries et exceptions, comme l’API', () => {
    const WEEKLY = 'FREQ=WEEKLY';
    const local = (ymd: string, hour: number, minute = 0) => {
        const [year, month, day] = ymd.split('-').map(Number);
        return new Date(year, month - 1, day, hour, minute).toISOString();
    };
    const key = (iso: string) => `${iso.slice(0, 19)}Z`;
    const on = (ymd: string) =>
        (
            routeCalendar('GET', '/api/calendar/occurrences', new URLSearchParams({ from: ymd, to: ymd }))!
                .body as CalendarOccurrencesResult
        ).items.filter((item) => item.sourceKey == null && item.title.startsWith('Yoga'));
    const patch = (id: string, body: object) =>
        routeCalendar('PATCH', `/api/calendar-events/${id}`, new URLSearchParams(), body)!.body as CalendarEvent;
    let yoga: CalendarEvent;

    beforeEach(() => {
        resetDemoDb();
        // lundi 7 décembre 2026, 18 h, chaque semaine
        yoga = routeCalendar('POST', '/api/calendar-events', new URLSearchParams(), {
            calendarPublicId: null,
            title: 'Yoga',
            description: 'Tapis fourni',
            lieu: 'Studio A',
            isFullDay: false,
            startUtc: local('2026-12-07', 18),
            endUtc: local('2026-12-07', 19),
            recurrenceRule: WEEKLY,
            reminders: []
        })!.body as CalendarEvent;
        patch(yoga.publicId, { rowVersion: 1, scope: 'occurrence', occurrenceStart: key(local('2026-12-14', 18)), title: 'Yoga doux' });
        patch(yoga.publicId, {
            rowVersion: 2,
            scope: 'occurrence',
            occurrenceStart: key(local('2026-12-21', 18)),
            startUtc: local('2026-12-22', 12),
            endUtc: local('2026-12-22', 13),
            lieu: 'Studio B'
        });
    });

    it('K1 : changer l’heure ou le jour de la série garde ses exceptions', () => {
        patch(yoga.publicId, { rowVersion: 3, scope: 'series', startUtc: local('2026-12-08', 19), endUtc: local('2026-12-08', 20) });
        expect(on('2026-12-15')).toMatchObject([{ title: 'Yoga doux', startUtc: local('2026-12-15', 19) }]);
        // déplacée à la main : elle garde son horaire, et n'est pas doublée
        expect(on('2026-12-22')).toMatchObject([{ startUtc: local('2026-12-22', 12), endUtc: local('2026-12-22', 13), isModified: true }]);
        expect(on('2026-12-21')).toEqual([]);
        expect(on('2026-12-29')).toMatchObject([{ title: 'Yoga', startUtc: local('2026-12-29', 19), isModified: false }]);
    });

    it('K1 : couper la série à un autre horaire garde les exceptions suivantes', () => {
        const next = patch(yoga.publicId, {
            rowVersion: 3,
            scope: 'following',
            occurrenceStart: key(local('2026-12-14', 18)),
            startUtc: local('2026-12-14', 9),
            endUtc: local('2026-12-14', 10)
        });
        expect(next.publicId).not.toBe(yoga.publicId);
        expect(on('2026-12-07')).toHaveLength(1);
        expect(on('2026-12-14')).toMatchObject([{ title: 'Yoga doux', startUtc: local('2026-12-14', 9) }]);
        expect(on('2026-12-22')).toMatchObject([{ startUtc: local('2026-12-22', 12) }]);
        expect(on('2026-12-21')).toEqual([]);
    });

    it('K5 : une occurrence coupée ne revient pas quand la série avance dans la journée', () => {
        const cut = key(local('2026-12-28', 18));
        routeCalendar(
            'DELETE',
            `/api/calendar-events/${yoga.publicId}`,
            new URLSearchParams({ rowVersion: '3', scope: 'following', occurrenceStart: cut })
        );
        patch(yoga.publicId, { rowVersion: 4, scope: 'series', startUtc: local('2026-12-07', 8), endUtc: local('2026-12-07', 9) });
        expect(on('2026-12-14')).toHaveLength(1);
        expect(on('2026-12-28')).toEqual([]);
    });

    it('K9 : l’occurrence porte son lieu et sa description, sinon ceux de la série', () => {
        expect(on('2026-12-07')).toMatchObject([{ lieu: 'Studio A', description: 'Tapis fourni' }]);
        expect(on('2026-12-22')).toMatchObject([{ lieu: 'Studio B', description: 'Tapis fourni' }]);
    });

    it('un lieu ou une description vidés pour une occurrence ne reprennent pas ceux de la série', () => {
        const occurrenceStart = key(local('2026-12-14', 18));
        patch(yoga.publicId, { rowVersion: 3, scope: 'occurrence', occurrenceStart, lieu: '', description: ' ' });
        expect(on('2026-12-14')).toMatchObject([{ lieu: '', description: '' }]);
        expect(on('2026-12-28')).toMatchObject([{ lieu: 'Studio A', description: 'Tapis fourni' }]);
    });

    it('une occurrence déplacée se montre à sa nouvelle date, même avancée avant la fenêtre d’origine', () => {
        patch(yoga.publicId, {
            rowVersion: 3,
            scope: 'occurrence',
            occurrenceStart: key(local('2027-02-01', 18)),
            startUtc: local('2026-12-10', 7),
            endUtc: local('2026-12-10', 8)
        });
        const week = routeCalendar('GET', '/api/calendar/occurrences', new URLSearchParams({ from: '2026-12-07', to: '2026-12-20' }))!
            .body as CalendarOccurrencesResult;
        expect(week.items.filter((item) => item.eventPublicId === yoga.publicId).map((item) => item.startUtc)).toEqual([
            local('2026-12-07', 18),
            local('2026-12-10', 7),
            local('2026-12-14', 18)
        ]);
        expect(on('2027-02-01')).toEqual([]);

        // la règle ne donne plus sa date d'origine : elle disparaît
        patch(yoga.publicId, { rowVersion: 4, scope: 'series', recurrenceRule: 'FREQ=WEEKLY;COUNT=4' });
        expect(on('2026-12-10')).toEqual([]);
    });

    it('couper une série garde sa fin', () => {
        const split = (recurrenceRule: string, sent?: string) => {
            const created = routeCalendar('POST', '/api/calendar-events', new URLSearchParams(), {
                calendarPublicId: null,
                title: 'Chorale',
                isFullDay: false,
                startUtc: local('2026-12-07', 20),
                endUtc: local('2026-12-07', 21),
                recurrenceRule,
                reminders: []
            })!.body as CalendarEvent;
            return patch(created.publicId, {
                rowVersion: 1,
                scope: 'following',
                occurrenceStart: key(local('2026-12-21', 20)),
                title: 'Chorale 2',
                recurrenceRule: sent
            }).recurrenceRule;
        };
        expect(split('FREQ=WEEKLY;COUNT=10')).toBe('FREQ=WEEKLY;COUNT=8');
        expect(split('FREQ=WEEKLY;COUNT=10', 'FREQ=WEEKLY;INTERVAL=2;COUNT=10')).toBe('FREQ=WEEKLY;INTERVAL=2;COUNT=8');
        expect(split('FREQ=WEEKLY;COUNT=10', 'FREQ=WEEKLY;COUNT=5')).toBe('FREQ=WEEKLY;COUNT=5');
        expect(split('FREQ=WEEKLY;UNTIL=20270131')).toBe('FREQ=WEEKLY;UNTIL=20270131');
    });

    it('K10 : « cet événement » et « les suivants » exigent une occurrence', () => {
        for (const scope of ['occurrence', 'following']) {
            expect(() => patch(yoga.publicId, { rowVersion: 3, scope, title: 'Yoga 2' })).toThrow(
                'occurrenceStart est obligatoire pour cette portée.'
            );
        }
        expect(on('2026-12-07')).toMatchObject([{ title: 'Yoga' }]);
    });
});

describe('routeCalendar : sources', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('liste, modifie et réinitialise par profil', () => {
        const query = new URLSearchParams();
        const list = routeCalendar('GET', '/api/calendar/sources', query)?.body as { profile: string; items: { key: string }[] };
        expect(list.profile).toBe('equilibre');
        expect(list.items).toHaveLength(7);

        const patched = routeCalendar('PATCH', '/api/calendar/sources/savingsGoal', query, { isEnabled: false })?.body;
        expect(patched).toMatchObject({ isEnabled: false, isCustom: true });

        const filtered = routeCalendar('PATCH', '/api/calendar/sources/recurringExpense', query, { accountIds: ['a1'] })?.body;
        expect(filtered).toMatchObject({ accountIds: ['a1'] });
        const cleared = routeCalendar('PATCH', '/api/calendar/sources/recurringExpense', query, { accountIds: [] })?.body;
        expect(cleared).toMatchObject({ accountIds: null });

        const reset = routeCalendar('PUT', '/api/calendar/sources/profile', query, { profile: 'minimal' })?.body as {
            items: { key: string; isEnabled: boolean }[];
        };
        expect(reset.items.filter((item) => item.isEnabled).map((item) => item.key)).toEqual(['liability']);
        expect(() => routeCalendar('PATCH', '/api/calendar/sources/nope', query, {})).toThrow();
    });

    it('n’affiche que les sources activées, au-dessus de leur montant minimum, et filtre par couche', () => {
        const query = new URLSearchParams({ from: '2026-01-01', to: '2026-12-31' });
        const all = (routeCalendar('GET', '/api/calendar/occurrences', query)!.body as CalendarOccurrencesResult).items;
        const keys = [...new Set(all.map((o) => o.sourceKey).filter((k): k is string => !!k))];
        expect(keys.length).toBeGreaterThan(0);
        const key = keys[0]!;
        const layered = (
            routeCalendar('GET', '/api/calendar/occurrences', new URLSearchParams({ from: '2026-01-01', to: '2026-12-31', layers: key }))!
                .body as CalendarOccurrencesResult
        ).items;
        expect(layered.length).toBeGreaterThan(0);
        expect(layered.every((o) => o.sourceKey === key)).toBe(true);
        routeCalendar('PATCH', `/api/calendar/sources/${key}`, new URLSearchParams(), { isEnabled: false });
        const after = (routeCalendar('GET', '/api/calendar/occurrences', query)!.body as CalendarOccurrencesResult).items;
        expect(after.some((o) => o.sourceKey === key)).toBe(false);
        const shared = routeCalendar('PATCH', `/api/calendar/sources/${key}`, new URLSearchParams(), { shareWithFamily: true })!.body;
        expect(shared).toMatchObject({ shareWithFamily: true });
    });
});

describe('routeCalendar : éléments masqués', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('masque un élément de source, le liste, puis le réaffiche', () => {
        const query = new URLSearchParams();
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
        const to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-28`;
        const target = demoOccurrences(from, to).items.find((o) => o.sourceKey && o.entityPublicId);
        expect(target).toBeDefined();
        const { sourceKey, entityPublicId } = target!;

        const created = routeCalendar('POST', '/api/calendar/exclusions', query, { sourceKey, entityPublicId })?.body;
        expect(created).toMatchObject({ sourceKey, entityPublicId });
        expect(demoOccurrences(from, to).items.some((o) => o.sourceKey === sourceKey && o.entityPublicId === entityPublicId)).toBe(false);
        expect((routeCalendar('GET', '/api/calendar/exclusions', query)?.body as { items: unknown[] }).items).toHaveLength(1);

        routeCalendar('DELETE', `/api/calendar/exclusions/${sourceKey}/${entityPublicId}`, query);
        expect(demoOccurrences(from, to).items.some((o) => o.entityPublicId === entityPublicId)).toBe(true);
        expect(() => routeCalendar('POST', '/api/calendar/exclusions', query, { sourceKey: 'nope', entityPublicId: 'x' })).toThrow();
    });
});

describe('routeCalendar : vue Année', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('jours de l’année triés, échelle cohérente, année invalide refusée', () => {
        const result = routeCalendar('GET', '/api/calendar/year', new URLSearchParams({ year: '2026' }));
        const year = result!.body as CalendarYear;
        expect(year.year).toBe(2026);
        expect(year.currency).toBe('CHF');
        expect(year.days.length).toBeGreaterThan(0);
        expect(year.days.every((d) => d.date.startsWith('2026-') && d.count > 0)).toBe(true);
        expect(year.days.map((d) => d.date)).toEqual(year.days.map((d) => d.date).sort());
        expect(year.maxOutgoing).toBeGreaterThan(0);
        expect(year.maxOutgoing).toBe(Math.max(...year.days.map((d) => d.outgoing)));
        expect(() => routeCalendar('GET', '/api/calendar/year', new URLSearchParams({ year: 'x' }))).toThrow();
    });
});

describe('routeCalendar : flux d’abonnement', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('crée, liste et révoque un flux ; inclut une source', () => {
        const created = routeCalendar('POST', '/api/calendar/feeds', new URLSearchParams(), { name: ' Téléphone ', showAmounts: true });
        expect(created!.status).toBe(201);
        const { feed, feedPath } = created!.body as CreatedCalendarFeed;
        expect(feed).toMatchObject({ name: 'Téléphone', showAmounts: true, revokedAt: null });
        expect(feedPath).toMatch(/^\/api\/calendar\/feed\//);

        const list = () => (routeCalendar('GET', '/api/calendar/feeds', new URLSearchParams())!.body as { items: CalendarFeed[] }).items;
        expect(list().map((f) => f.publicId)).toEqual([feed.publicId]);
        list().push({ ...feed, publicId: 'copie' });
        expect(list()).toHaveLength(1);
        expect(
            routeCalendar('PATCH', `/api/calendar/feeds/${feed.publicId}`, new URLSearchParams(), { futureDays: 90 })!.body
        ).toMatchObject({
            pastDays: 7,
            futureDays: 90
        });
        expect(() => routeCalendar('PATCH', `/api/calendar/feeds/${feed.publicId}`, new URLSearchParams(), { pastDays: 120 })).toThrow();
        expect(routeCalendar('DELETE', `/api/calendar/feeds/${feed.publicId}`, new URLSearchParams())!.status).toBe(204);
        expect(list()[0]!.revokedAt).not.toBeNull();
        expect(() => routeCalendar('DELETE', '/api/calendar/feeds/inconnu', new URLSearchParams())).toThrow();

        const source = routeCalendar('PATCH', '/api/calendar/sources/recurringExpense', new URLSearchParams(), {
            includeInFeed: true
        });
        expect((source!.body as CalendarSourceSetting).includeInFeed).toBe(true);
    });

    it('export et import .ics demandent un compte', () => {
        const q = new URLSearchParams();
        expect(() => routeCalendar('GET', '/api/calendars/DEMO/ics', q)).toThrow('Disponible avec un compte.');
        expect(() => routeCalendar('GET', '/api/calendar-events/E1/ics', q)).toThrow('Disponible avec un compte.');
        expect(() => routeCalendar('POST', '/api/calendars/DEMO/ics/import', q, { ics: 'x' })).toThrow('Disponible avec un compte.');
    });
});
