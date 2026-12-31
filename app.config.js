import 'dotenv/config';

// Revisely Dev (APP_VARIANT=dev; CLAUDE.md "Dev stack"): the second app that installs beside the
// store app. Its own bundle id and package, name, icon, deep-link scheme, App Group and widget
// extension; it runs on the dev Firebase project (EAS `development` environment) and follows develop
// on the `dev` channel. Without APP_VARIANT every value below resolves exactly as the store app's: the
// fingerprint hashes the resolved config, not this file, so production's runtime doesn't move. Keep
// it that way: a dev-only plugin or value goes behind DEV, never into the store app's config.
const DEV = process.env.APP_VARIANT === 'dev';
// The microphone's purpose string (iPhone), the app's own, for expo-audio and the speech module alike (Majd's yes, Dec 15 2026).
const MIC_TEXT =
  "Revisely uses the microphone to record your recitation, follow along and mark your mistakes as you recite, search the Quran by voice and ask Revo by voice. Marking mistakes runs on this iPhone once its model has downloaded; until then, and for some checks, your recitation's audio goes to Revisely's server.";
// The photo library's and the camera's (the account picture, support's screenshots; Majd's yes, Dec 15 2026).
const PHOTOS_TEXT =
  "Revisely uses your photos when you choose a picture for your account or attach a screenshot when contacting support. Only you see your picture.";
const CAMERA_TEXT = "Revisely uses the camera when you take a picture for your account. Only you see it.";
const SPEECH_TEXT =
  "Revisely turns what you say into text when you speak a question to Revo. Nothing is saved unless you send it.";
const BUNDLE_ID = DEV ? "com.revisionbuddy.app.dev" : "com.revisionbuddy.app";
// The store app's package on Google Play: its own since the Play app moved to Revisely LLC's organization account
// (handbook/android.md, "A new Play app"). Play keeps an app in the account it was made in, and one made in a personal
// account keeps the 12-tester, 14-day closed test even after a transfer. One value for the build, the app and
// scripts/play.js: src/lib/storeIds.json, read only for the store app, so Revisely Dev's config and fingerprints don't
// change (it keeps com.revisionbuddy.app.dev). E2E builds (EXPO_PUBLIC_E2E, .maestro/) keep the iOS id, so each
// Maestro flow's one appId drives both platforms.
const ANDROID_PACKAGE =
  DEV || process.env.EXPO_PUBLIC_E2E === "1" ? BUNDLE_ID : require("./src/lib/storeIds.json").playPackage;
const APP_GROUP = DEV ? "group.com.revisionbuddy.app.dev" : "group.com.revisionbuddy.app";
const SCHEME = DEV ? "revisely-dev" : "revisely";
// The Dev icon's ground (assets/dev/, assets/brand/dev/): amber, so it never passes for the store app.
const DEV_ICON_GROUND = "#E8A33D";

export default {
  expo: {
    name: DEV ? "Revisely Dev" : "Revisely",
    slug: "revision-buddy",
    owner: "achilles1802",
    scheme: SCHEME,
    version: "1.0.5",
    // A hash of the native side (see fingerprint.config.js). An update reaches only
    // binaries with the same one, so JS that needs new native code never lands on a
    // build that lacks it.
    runtimeVersion: { policy: "fingerprint" },
    updates: {
      url: "https://u.expo.dev/32c71b6d-0a13-454c-916d-11d27f168fa8"
    },
    orientation: "portrait",
    // The gradient cursive R on black (Oct 27 2026; sources in assets/brand/). Opaque
    // 1024 with no alpha, as the App Store requires. The splash is the
    // expo-splash-screen plugin below.
    icon: DEV ? "./assets/dev/icon.png" : "./assets/icon.png",
    // Revisely Dev follows the phone's light or dark setting (Majd, Nov 25 2026: "system setting dark/light mode"):
    // Settings → Appearance then offers System (ThemeContext's systemAppearanceAvailable). The store app stays "light"
    // until its own native release, so its fingerprints don't move.
    userInterfaceStyle: DEV ? "automatic" : "light",
    newArchEnabled: true,
    ios: {
      supportsTablet: false,
      bundleIdentifier: BUNDLE_ID,
      // The team that signs the app and the widget extension (as in eas.json).
      appleTeamId: "CH8N5V9MA6",
      // A fixed path: EAS copies its GOOGLE_SERVICES_INFO_PLIST file here before
      // install (eas-build-pre-install), so the path, and with it the fingerprint,
      // is the same on every machine.
      googleServicesFile: "./GoogleService-Info.plist",
      // Shared with the widget extension (targets/widget): the app writes what the
      // widgets show here (src/lib/widgets).
      entitlements: {
        "com.apple.security.application-groups": [APP_GROUP],
        // Prayer notifications at a prayer's time break through Focus and the
        // notification summary (interruptionLevel in lib/prayer/sync). A capability
        // on the App ID: EAS signing needs `eas credentials:configure-build` once.
        "com.apple.developer.usernotifications.time-sensitive": true,
      },
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        // The languages the app has (src/i18n/language.ts, SHIPPED): iOS then offers Arabic in Settings → Revisely →
        // Language, and an Arabic phone gets the permission prompts in Arabic (locales below).
        CFBundleLocalizations: ["en", "ar"],
        // Recitation goes on with the app in the background or the phone
        // locked, with Now Playing on the lock screen (lib/recitation).
        UIBackgroundModes: ["audio"],
        // The account picture (modules/expo-image-picker) and support's screenshots. Apple also requires it whenever the
        // binary has photo library symbols (Sentry attachments, Google Sign-In link them).
        NSPhotoLibraryUsageDescription: PHOTOS_TEXT,
        NSPhotoLibraryAddUsageDescription:
          "Allow Revisely to save images to your photo library.",
        // Setting this makes Expo ignore `scheme` above, so revisely:// is listed
        // here too: the widgets' links (src/lib/widgets/links.ts) open the app with it.
        CFBundleURLTypes: [
          {
            CFBundleURLSchemes: [
              process.env.GOOGLE_REVERSED_CLIENT_ID
            ]
          },
          {
            CFBundleURLSchemes: [SCHEME]
          }
        ]
      }
    },
    // Android's notifications (reminders, prayer times, the timer): a white R that Android
    // tints, and Indigo for the app's name in them. Without it Android drew the launcher icon
    // as a blank white shape. Read by expo-notifications' plugin (Android only).
    notification: {
      icon: "./assets/notification-icon.png",
      color: "#624BD5"
    },
    // The permission prompts in Arabic (iOS: ar.lproj/InfoPlist.strings). Required, so the text is part of the config
    // and the fingerprint: a path alone would leave a wording change out of it, and no new build would carry it.
    locales: {
      ar: require("./locales/ar.json")
    },
    android: {
      package: ANDROID_PACKAGE,
      // Expo adds these by default. The app never draws over other apps (only the dev menu
      // did) and stores files in its own folders (no storage permission since Android 10);
      // Play lists every permission on the store page.
      blockedPermissions: [
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        // Prayer times, the Qibla and Fajr ask for Accuracy.Balanced: coarse location is enough, and Play asks for a
        // declaration for precise location (Dec 15 2026).
        "android.permission.ACCESS_FINE_LOCATION"
      ],
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
      adaptiveIcon: {
        foregroundImage: DEV ? "./assets/dev/adaptive-icon.png" : "./assets/adaptive-icon.png",
        monochromeImage: "./assets/adaptive-icon-monochrome.png",
        backgroundColor: DEV ? DEV_ICON_GROUND : "#000000"
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false
    },
    web: {
      favicon: "./assets/favicon.png"
    },
    plugins: [
      // expo-build-properties MUST be first — it sets static linking that the
      // RNFirebase plugins (below) require to compile against React-Core.
      [
        "expo-build-properties",
        {
          ios: {
            useFrameworks: "static",
            // BOTH RNFB pods need force-static. This is the exact config that
            // worked in the previously successful preview build. The earlier
            // theory of "RNFBAppCheck must be modular because Swift bridging
            // header imports it" turned out to be wrong in our setup —
            // dropping it broke things.
            forceStaticLinking: ["RNFBApp", "RNFBAppCheck"]
          }
        }
      ],
      // NOTE: Removed `./plugins/with-modular-headers`. Expo's autolinking
      // already excludes RNFBApp/RNFBAppCheck from frameworks via the
      // `[Expo] Disabling USE_FRAMEWORKS for modules ...` step in the build,
      // which is what the previously-successful build relied on. Adding our
      // own `post_install` block conflicted with Expo's (CocoaPods only
      // allows one), causing "Specifying multiple post_install hooks is
      // unsupported" failures.
      "@react-native-firebase/app",
      "@react-native-firebase/app-check",
      // Native Google Sign-In SDK (replaces expo-auth-session/providers/google,
      // which is broken on Android since Google deprecated custom URI schemes
      // for new Android OAuth clients in late 2023). The plugin reads the
      // REVERSED_CLIENT_ID from GoogleService-Info.plist for iOS URL scheme
      // setup, and the Android client info from google-services.json — no
      // plugin options needed.
      "@react-native-google-signin/google-signin",
      // Sentry: no organization/project here — the wizard's configured form did
      // extra Podfile work that interacts badly with RNFirebase + static
      // frameworks; org and project come from SENTRY_ORG/SENTRY_PROJECT in the
      // build (ios-build.yml). experimental_android only touches the Android
      // project: the Sentry Android Gradle Plugin uploads the R8/ProGuard
      // mapping and NDK symbols (with sources) when SENTRY_AUTH_TOKEN is set,
      // for the Android launch. iOS is configured exactly as with the bare form.
      [
        "@sentry/react-native",
        {
          experimental_android: {
            enableAndroidGradlePlugin: true,
            autoUploadProguardMapping: true,
            uploadNativeSymbols: true,
            includeNativeSources: true,
          },
        },
      ],
      "expo-font",
      // Android dialogs', cursor's and selection handles' colour (ink, not Material's teal).
      "./plugins/withAndroidTheme",
      // Android Auto Backup leaves out the offline mushaf, the Arabic text and the
      // translations (they download again; with them the app passes the 25 MB quota).
      "./plugins/withAndroidBackupRules",
      // Recite on the phone (modules/recite-engine, both apps since 1.0.5): ONNX Runtime's pod, pinned in the module.
      "./plugins/withReciteEngine",
      // The languages declared to Android 13+ (Settings → Apps → Revisely → Language).
      "./plugins/withAndroidLocales",
      "expo-web-browser",
      // The launch screen: the R, 200 pt wide, on black (in light and dark mode
      // alike). imageWidth needs this plugin: the top-level `splash` key shows the
      // image full screen. No `dark` variant: it would set UIUserInterfaceStyle to
      // Automatic, overriding userInterfaceStyle "light" above.
      [
        "expo-splash-screen",
        {
          image: "./assets/splash-icon.png",
          imageWidth: 200,
          resizeMode: "contain",
          backgroundColor: "#000000",
        },
      ],
      // Verse recitation, and the microphone: recordings, Recite's following along and
      // marking mistakes (checked on Revisely's server, nothing kept), and searching the
      // Quran by voice (on-device Whisper). Apple's upload check requires the purpose
      // string, since the pod ships recording APIs. 1.0.5's wording waits for Majd's OK.
      [
        "expo-audio",
        {
          microphonePermission: MIC_TEXT,
          recordAudioAndroid: false,
        },
      ],
      // Adds the com.apple.developer.applesignin entitlement during prebuild.
      // REQUIRED: ios/ is gitignored, so EAS regenerates the native project from
      // this plugins list on every build. Without this entry the Sign in with
      // Apple button ships with no entitlement and fails at runtime — an
      // automatic App Review rejection (Guideline 4.8).
      "expo-apple-authentication",
      // The Home and Lock Screen widgets: links targets/widget into the generated
      // Xcode project and registers it with EAS for signing (bundle id
      // com.revisionbuddy.app.widget, same App Group).
      "@bacons/apple-targets",
      [
        "expo-location",
        {
          // Prayer times and the Qibla (worked out on the phone; docs/privacy), and Fajr
          // for the revision day (saved to the account, as that setting says).
          locationAlwaysAndWhenInUsePermission: "Revisely uses your location to work out prayer times, the Qibla direction and the Fajr time that starts your revision day. Only the Fajr setting saves it to your account; it is never shared or used for tracking.",
          locationWhenInUsePermission: "Revisely uses your location to work out prayer times, the Qibla direction and the Fajr time that starts your revision day. Only the Fajr setting saves it to your account; it is never shared or used for tracking."
        }
      ],
      [
        // Revo's mic (REVO-42): the speech module's own plugin, iPhone's speech recognition text and Android's
        // RECORD_AUDIO and recognizer queries. The microphone's text stays the app's own.
        "./modules/expo-speech-recognition/app.plugin.js",
        {
          microphonePermission: MIC_TEXT,
          speechRecognitionPermission: SPEECH_TEXT
        }
      ],
      [
        // The account picture (ACCOUNT-8, Settings → Account): choose a photo or take one. Images only, never video.
        "./modules/expo-image-picker/app.plugin.js",
        {
          photosPermission: PHOTOS_TEXT,
          cameraPermission: CAMERA_TEXT
        }
      ],
      // Revisely Dev only: its widget reads its own App Group and opens revisely-dev:// links, and Firebase Test Lab's
      // game loop opens its on-device bench.
      ...(DEV ? ["./plugins/withDevVariant", "./plugins/withTestLoop"] : [])
    ],
    extra: {
      firebase: {
        apiKey: process.env.FIREBASE_API_KEY,
        authDomain: process.env.FIREBASE_AUTH_DOMAIN,
        projectId: process.env.FIREBASE_PROJECT_ID,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.FIREBASE_APP_ID,
        measurementId: process.env.FIREBASE_MEASUREMENT_ID,
      },
      googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
      googleAndroidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID,
      googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID,
      // Sentry crash reporting. Empty DSN → Sentry stays off (fine for dev).
      // Set SENTRY_DSN in EAS env vars + .env when you're ready to capture errors.
      sentryDsn: process.env.SENTRY_DSN,
      // lib/variant: "dev" in Revisely Dev. apiBase: the API (worker/) it calls, dev.revisely.app
      // there (API_BASE in the EAS development environment); unset, revisely.app.
      variant: DEV ? "dev" : "store",
      apiBase: process.env.API_BASE,
      eas: {
        projectId: "32c71b6d-0a13-454c-916d-11d27f168fa8"
      }
    }
  }
};
