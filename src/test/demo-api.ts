/**
 * La démo à la place de l'API, pour tester un écran sur de vraies réponses :
 * `vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers)`.
 */
const call =
    (method: string) =>
    async (url: string, body?: unknown, options: { undoId?: string } = {}) =>
        (await import('@/features/demo/handle')).handleDemoRequest(method, url, body, options.undoId);

export const demoFetchHelpers = {
    fetchWrapper: {
        get: call('GET'),
        post: call('POST'),
        postForm: call('POST'),
        put: call('PUT'),
        patch: call('PATCH'),
        delete: call('DELETE')
    }
};
