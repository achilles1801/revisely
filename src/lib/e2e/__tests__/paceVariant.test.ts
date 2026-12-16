// The E2E build's link for Pace's versions (src/lib/e2e/paceVariant.ts, ACT-66): it picks a version, and from then Pace has its own page
// as in Revisely Dev (paceOwnPage), so each version can be photographed. Never outside an E2E build.

jest.mock('../../../navigation/navigationRef', () => ({ navigationRef: { isReady: () => false, navigate: jest.fn() } }));

describe('e2e/pace-variant', () => {
  let log: jest.SpyInstance;
  const was = process.env.EXPO_PUBLIC_E2E;
  beforeEach(() => {
    jest.resetModules();
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    process.env.EXPO_PUBLIC_E2E = was;
  });

  it('picks a version, and Pace has its own page once a link has, in an E2E build', () => {
    process.env.EXPO_PUBLIC_E2E = '1';
    const link = require('../paceVariant') as typeof import('../paceVariant');
    const release = require('../../release/paceVariant') as typeof import('../../release/paceVariant');
    // Pace's own page is the store app's from 1.0.5 (devFeatures picks); off, as these links were made for.
    (require('../../release/devFeatures') as typeof import('../../release/devFeatures')).setDevAreaReleasedForTests('picks', false);
    expect(release.paceOwnPage()).toBe(false);
    expect(link.handlePaceVariantLink('revisely://e2e/home-ring?on=1')).toBe(false);
    expect(release.paceOwnPage()).toBe(false);
    expect(link.handlePaceVariantLink('revisely://e2e/pace-variant?id=answer&open=1')).toBe(true);
    expect(link.e2ePaceVariant()).toBe('answer');
    expect(release.paceOwnPage()).toBe(true);
  });

  it('never outside an E2E build or Revisely Dev', () => {
    delete process.env.EXPO_PUBLIC_E2E;
    const link = require('../paceVariant') as typeof import('../paceVariant');
    const release = require('../../release/paceVariant') as typeof import('../../release/paceVariant');
    // Pace's own page is the store app's from 1.0.5 (devFeatures picks); off, as these links were made for.
    (require('../../release/devFeatures') as typeof import('../../release/devFeatures')).setDevAreaReleasedForTests('picks', false);
    link.handlePaceVariantLink('revisely://e2e/pace-variant?id=answer&open=1');
    expect(release.paceOwnPage()).toBe(false);
  });

  it('from 1.0.5 the store app has Pace’s own page, with no link', () => {
    delete process.env.EXPO_PUBLIC_E2E;
    const release = require('../../release/paceVariant') as typeof import('../../release/paceVariant');
    expect(release.paceOwnPage()).toBe(true);
  });
});
