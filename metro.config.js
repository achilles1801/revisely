const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

// src/data/quranWords.dat (hidden recite mode, word by word) is an asset, not
// bundled JS, so updates that don't change it don't download its 3 MB again.
config.resolver.assetExts.push("dat");

// Firestore's string comparator, made fast for Hermes as the bundle is built
// (metro/firestoreCompare.js). JavaScript only: the native fingerprint stays.
process.env.REVISELY_UPSTREAM_BABEL_TRANSFORMER = config.transformer.babelTransformerPath;
config.transformer.babelTransformerPath = require.resolve("./metro/babelTransformer");

// Probe only: React's profiling renderer, so <Profiler> reports in a release build.
const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  const n = name.endsWith("/implementations/ReactFabric-prod") ? name.replace(/-prod$/, "-profiling") : name;
  return (upstreamResolve || ctx.resolveRequest)(ctx, n, platform);
};

// Probe only: function names kept in the bundle, so the Hermes profile names what ran.
config.transformer.minifierConfig = { ...(config.transformer.minifierConfig || {}), mangle: false, compress: false, keep_fnames: true, keep_classnames: true };

module.exports = config;
