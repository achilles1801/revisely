// 1.0.5's releases (Majd, Dec 15 2026: "we should release all the stuff i have in my dev now"): every switch 1.0.5 turned
// on reads this, so the store app has them all.
//
// TEMPORARY: removed by the 1.0.5 flows PR before the PR into main. Full E2E gates main, and it must test the screens
// that ship.
//
// Until then an E2E build is the store app before 1.0.5. Its flows were written for those screens, and a flow that tests
// a 1.0.5 screen turns it on with its link (lib/e2e), as the unit tests turn them off with storeAppBefore105 (./testing).
// EXPO_PUBLIC_E2E is inlined as a build is bundled: a store or Dev build has true here, and its bundle has none of this
// (checked with npx expo export --platform ios, Dec 15 2026).
export const IN_105: boolean = process.env.EXPO_PUBLIC_E2E !== '1';
