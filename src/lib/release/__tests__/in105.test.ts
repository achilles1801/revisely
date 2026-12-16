// 1.0.5's switches: on in the store app and Revisely Dev; an E2E build keeps the store app before 1.0.5, where a flow's
// link turns a 1.0.5 screen on (lib/release/in105).

describe('IN_105', () => {
  const was = process.env.EXPO_PUBLIC_E2E;
  beforeEach(() => jest.resetModules());
  afterEach(() => {
    if (was === undefined) delete process.env.EXPO_PUBLIC_E2E;
    else process.env.EXPO_PUBLIC_E2E = was;
  });

  it('turns every 1.0.5 switch on outside an E2E build', () => {
    delete process.env.EXPO_PUBLIC_E2E;
    expect((require('../in105') as typeof import('../in105')).IN_105).toBe(true);
    expect((require('../activityOneTab') as typeof import('../activityOneTab')).ACTIVITY_ONE_TAB_RELEASED).toBe(true);
    expect((require('../onDeviceRecite') as typeof import('../onDeviceRecite')).ON_DEVICE_RECITE_RELEASED).toBe(true);
    expect((require('../modelLicense') as typeof import('../modelLicense')).MODEL_LICENSE_RELEASED).toBe(true);
    expect(Object.values((require('../devFeatures') as typeof import('../devFeatures')).DEV_AREAS_RELEASED)).not.toContain(false);
  });

  it('keeps them off in an E2E build, for its flows written before 1.0.5', () => {
    process.env.EXPO_PUBLIC_E2E = '1';
    expect((require('../in105') as typeof import('../in105')).IN_105).toBe(false);
    expect((require('../activityOneTab') as typeof import('../activityOneTab')).ACTIVITY_ONE_TAB_RELEASED).toBe(false);
    expect((require('../mistakeDetection') as typeof import('../mistakeDetection')).STRICT_RELEASED).toBe(false);
    expect((require('../onDeviceRecite') as typeof import('../onDeviceRecite')).ON_DEVICE_RECITE_RELEASED).toBe(false);
    expect((require('../modelLicense') as typeof import('../modelLicense')).MODEL_LICENSE_RELEASED).toBe(false);
    expect(Object.values((require('../devFeatures') as typeof import('../devFeatures')).DEV_AREAS_RELEASED)).not.toContain(true);
  });
});
