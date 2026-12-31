// The scenario suite runs Firestore's Node build (jest.config.js). This transformer gives it the same limbo wrapper
// the app's bundle gives the React Native build (metro/firestoreLimbo.js, BEHAVIOUR.md SYNC-10), so every scenario
// runs against the wrapped scan, and none can run without it: a build the plugin doesn't find its class in stops here.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const babel = require('@babel/core');
const { firestoreLimboPlugin } = require('../../../metro/firestoreLimbo');

const own = crypto
  .createHash('sha1')
  .update(fs.readFileSync(require.resolve('../../../metro/firestoreLimbo')))
  .update(fs.readFileSync(__filename))
  .digest('hex');

module.exports = {
  process(src, filename) {
    const out = babel.transformSync(src, {
      filename,
      babelrc: false,
      configFile: false,
      sourceType: 'script',
      compact: false,
      plugins: [firestoreLimboPlugin],
    });
    if (out.metadata.firestoreLimboWrapped !== 1) {
      throw new Error(`metro/firestoreLimbo.js found ${out.metadata.firestoreLimboWrapped || 0} limbo scans in ${filename}, not 1`);
    }
    return { code: out.code };
  },
  getCacheKey(src) {
    return crypto.createHash('sha1').update(own).update(src).digest('hex');
  },
};
