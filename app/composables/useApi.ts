/** ログインの要る API から、画面に出すものを読む。useFetch と同じ使い方で、api と同じようにログイン画面に移す */
export const useApi = createUseFetch({ onResponseError: leaveIfSignedOut })
