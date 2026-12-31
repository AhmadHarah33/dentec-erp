/** No request, so no cookies: the language falls back to the default. */
export const cookies = async () => ({ get: () => undefined });
export const headers = async () => new Headers();
