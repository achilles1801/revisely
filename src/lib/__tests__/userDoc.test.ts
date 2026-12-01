import { ensureOnServer, retryDelayMs, unsureThreeTimes } from '../userDoc';

describe('ensureOnServer', () => {
  const make = (exists: (boolean | Error)[], createFails = false) => {
    const answers = [...exists];
    return {
      existsOnServer: jest.fn(async () => {
        const a = answers.shift() ?? false;
        if (a instanceof Error) throw a;
        return a;
      }),
      create: jest.fn(async () => {
        if (createFails) throw new Error('Missing or insufficient permissions.');
      }),
      onLostRace: jest.fn(),
      onError: jest.fn(),
    };
  };
  const offline = new Error('Failed to get document because the client is offline.');

  it('never acts on the local cache (offline launch: "missing" is only what is cached)', async () => {
    const o = make([]);
    expect(await ensureOnServer({ fromCache: true, ...o })).toBe('wait');
    expect(o.existsOnServer).not.toHaveBeenCalled();
    expect(o.create).not.toHaveBeenCalled();
  });

  it('waits when the server cannot be reached, instead of creating or reporting an error', async () => {
    const o = make([offline]);
    expect(await ensureOnServer({ fromCache: false, ...o })).toBe('wait');
    expect(o.create).not.toHaveBeenCalled();
    expect(o.onError).not.toHaveBeenCalled();
  });

  it('a server error that is not "offline" is a failure, not a silent retry', async () => {
    const o = make([Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })]);
    expect(await ensureOnServer({ fromCache: false, ...o })).toBe('failed');
    expect(o.onError).toHaveBeenCalled();
    expect(o.create).not.toHaveBeenCalled();
  });

  it('does not overwrite data the server has (REACT-NATIVE-6, lost page progress)', async () => {
    const o = make([true]);
    expect(await ensureOnServer({ fromCache: false, ...o })).toBe('exists');
    expect(o.create).not.toHaveBeenCalled();
  });

  it('creates it when the server confirms it is missing', async () => {
    const o = make([false]);
    expect(await ensureOnServer({ fromCache: false, ...o })).toBe('created');
    expect(o.create).toHaveBeenCalledTimes(1);
  });

  it('never creates while the account is being deleted', async () => {
    const o = make([false]);
    expect(await ensureOnServer({ fromCache: false, skip: () => true, ...o })).toBe('skipped');
    expect(o.existsOnServer).not.toHaveBeenCalled();
    let deleting = false;
    const o2 = make([false]);
    o2.existsOnServer.mockImplementation(async () => {
      deleting = true; // deletion started while asking the server
      return false;
    });
    expect(await ensureOnServer({ fromCache: false, skip: () => deleting, ...o2 })).toBe('skipped');
    expect(o2.create).not.toHaveBeenCalled();
  });

  describe('[ACCOUNT-9] Auth is asked whether the account still exists', () => {
    const confirm = (...answers: ('there' | 'gone' | 'unknown' | Error)[]) =>
      jest.fn(async () => {
        const a = answers.shift();
        if (a === undefined) throw new Error('asked once too often');
        if (a instanceof Error) throw a;
        return a;
      });

    it('creates only once it says so twice, and the server still has nothing', async () => {
      const o = { ...make([false, false]), confirm: confirm('there', 'there') };
      expect(await ensureOnServer({ fromCache: false, confirmAgainMs: 1, ...o })).toBe('created');
      expect(o.confirm).toHaveBeenCalledTimes(2);
      expect(o.create).toHaveBeenCalledTimes(1);
    });

    it('creates nothing for an account that was deleted, and reports nothing', async () => {
      for (const answers of [['gone'], ['there', 'gone']] as const) {
        const o = { ...make([false, false]), confirm: confirm(...answers) };
        expect(await ensureOnServer({ fromCache: false, confirmAgainMs: 1, ...o })).toBe('gone');
        expect(o.create).not.toHaveBeenCalled();
        expect(o.onError).not.toHaveBeenCalled();
      }
    });

    it('waits while there is no answer, the first time or the second', async () => {
      for (const answers of [['unknown'], ['there', 'unknown'], [new Error('timed out')]] as const) {
        const o = { ...make([false, false]), confirm: confirm(...answers) };
        expect(await ensureOnServer({ fromCache: false, confirmAgainMs: 1, ...o })).toBe('wait');
        expect(o.create).not.toHaveBeenCalled();
      }
    });

    it('never creates over what came meanwhile, nor when the server stops answering or a deletion starts here', async () => {
      const came = { ...make([false, true]), confirm: confirm('there', 'there') };
      expect(await ensureOnServer({ fromCache: false, confirmAgainMs: 1, ...came })).toBe('exists');
      const silent = { ...make([false, offline]), confirm: confirm('there', 'there') };
      expect(await ensureOnServer({ fromCache: false, confirmAgainMs: 1, ...silent })).toBe('wait');
      let deleting = false;
      const here = { ...make([false, false]), confirm: jest.fn(async () => ((deleting = true), 'there' as const)) };
      expect(await ensureOnServer({ fromCache: false, confirmAgainMs: 1, skip: () => deleting, ...here })).toBe('skipped');
      for (const o of [came, silent, here]) expect(o.create).not.toHaveBeenCalled();
    });

    it('is asked once, and at once, where once is enough (the pages: is the document there?)', async () => {
      const o = { ...make([false]), confirm: confirm('there') };
      expect(await ensureOnServer({ fromCache: false, ...o })).toBe('created');
      expect(o.existsOnServer).toHaveBeenCalledTimes(1);
    });

    it('is not asked when nothing is missing, or only the cache says so', async () => {
      const o = { ...make([true]), confirm: confirm() };
      expect(await ensureOnServer({ fromCache: false, ...o })).toBe('exists');
      expect(await ensureOnServer({ fromCache: true, ...o })).toBe('wait');
      expect(o.confirm).not.toHaveBeenCalled();
    });
  });

  describe('[ACCOUNT-9] with no answer from Auth, the document is made as it was before Auth was asked', () => {
    const asked = async (answers: ('there' | 'gone' | 'unknown' | Error)[]) => {
      const gaveUp: number[] = [];
      const out: string[] = [];
      const left = [...answers];
      const f = unsureThreeTimes(
        async () => {
          const a = left.shift()!;
          if (a instanceof Error) throw a;
          return a;
        },
        () => gaveUp.push(out.length),
      );
      for (let i = 0; i < answers.length; i++) out.push(await f());
      return { out, gaveUp };
    };

    it('the third time in a row, and on, until there is one; and it is told once each time it comes to that', async () => {
      const r = await asked(['unknown', new Error('x'), 'unknown', 'unknown', 'gone', 'unknown', 'unknown', 'unknown']);
      expect(r.out).toEqual(['unknown', 'unknown', 'there', 'there', 'gone', 'unknown', 'unknown', 'there']);
      expect(r.gaveUp).toEqual([2, 7]);
    });

    it('never when it says the account is gone, whatever it said before', async () => {
      const r = await asked(['unknown', 'unknown', 'gone', 'unknown', 'unknown', 'gone']);
      expect(r.out).toEqual(['unknown', 'unknown', 'gone', 'unknown', 'unknown', 'gone']);
      expect(r.gaveUp).toEqual([]);
    });

    it('never when it answers', async () => {
      expect((await asked(['there', 'unknown', 'there', 'unknown', 'unknown', 'there'])).gaveUp).toEqual([]);
    });
  });

  it('losing the race to sign-up is not an error', async () => {
    const o = make([false, true], true);
    expect(await ensureOnServer({ fromCache: false, ...o })).toBe('exists');
    expect(o.onLostRace).toHaveBeenCalled();
    expect(o.onError).not.toHaveBeenCalled();
  });

  it('a real failure is reported', async () => {
    const o = make([false, false], true);
    expect(await ensureOnServer({ fromCache: false, ...o })).toBe('failed');
    expect(o.onError).toHaveBeenCalled();
  });

  it('asks again on a backoff while it waits', () => {
    expect([0, 1, 2, 3, 10].map(retryDelayMs)).toEqual([5_000, 15_000, 30_000, 60_000, 60_000]);
  });
});
