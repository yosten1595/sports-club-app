/** 登録したあとの「お子さんのアカウントを作りますか？」を出しているか。出すのは app.vue（SCR-02） */
export const useChildGuide = () => useState('child-guide', () => false)
