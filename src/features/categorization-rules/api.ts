import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type {
    ApplyCategorizationRulesPayload,
    ApplyCategorizationRulesResult,
    CategorizationRule,
    CategorizationRuleList,
    CategorizationRulePayload
} from '@/features/categorization-rules/types';

const BASE = '/api/categorization-rules';

export const categorizationRulesApi = {
    list() {
        return fetchWrapper.get(BASE) as Promise<CategorizationRuleList>;
    },

    create(body: CategorizationRulePayload) {
        return fetchWrapper.post(BASE, body) as Promise<CategorizationRule>;
    },

    update(publicId: string, body: CategorizationRulePayload) {
        return fetchWrapper.put(`${BASE}/${encodeURIComponent(publicId)}`, body) as Promise<CategorizationRule>;
    },

    remove(publicId: string, undoId?: string) {
        return fetchWrapper.delete(`${BASE}/${encodeURIComponent(publicId)}`, undefined, { undoId }) as Promise<void>;
    },

    apply(body: ApplyCategorizationRulesPayload, undoId?: string) {
        return fetchWrapper.post(`${BASE}/apply`, body, { undoId }) as Promise<ApplyCategorizationRulesResult>;
    }
};
