// The suite's own: what a wait that runs out says of the emulators (harness/emulatorState), so that a stall can be named.
import { emulatorState, groupThreads, sayEmulatorState, type Run } from '../harness/emulatorState';
import { SLOW_CALL_MS, watched } from '../harness/functions';

const dump = `2026-12-01 00:44:30
Full thread dump OpenJDK 64-Bit Server VM (21.0.5+11 mixed mode):

"grpc-default-executor-1" #31 daemon prio=5 os_prio=0 waiting for monitor entry
   java.lang.Thread.State: BLOCKED (on object monitor)
	at com.google.Store.write(Store.java:10)
	- waiting to lock <0x00000000c0011111> (a java.lang.Object)
	at com.google.Api.commit(Api.java:20)

"grpc-default-executor-2" #32 daemon prio=5 os_prio=0 waiting for monitor entry
   java.lang.Thread.State: BLOCKED (on object monitor)
	at com.google.Store.write(Store.java:10)
	- waiting to lock <0x00000000c0022222> (a java.lang.Object)
	at com.google.Api.commit(Api.java:20)

"pool-1" #9 prio=5 waiting on condition
   java.lang.Thread.State: WAITING (parking)
	at jdk.internal.misc.Unsafe.park(Native Method)

"grpc-default-executor-3" #33 daemon prio=5 os_prio=0 runnable
   java.lang.Thread.State: RUNNABLE
	at com.google.Store.scan(Store.java:99)
`;

it('threads doing the same are one, what is held up and running first', () => {
  const said = groupThreads(dump);
  expect(said.split('\n')[0]).toBe('  2 threads (grpc-default-executor-1): BLOCKED');
  expect(said.indexOf('Store.scan')).toBeGreaterThan(said.indexOf('Store.write'));
  expect(said.indexOf('Unsafe.park')).toBeGreaterThan(said.indexOf('Store.scan'));
  expect(said).toContain('no deadlock found by Java');
  expect(groupThreads(`${dump}\nFound one Java-level deadlock:\n=====`)).toContain('Found one Java-level deadlock');
  // However many there are, the log stays readable.
  const many = Array.from({ length: 300 }, (_, i) => `"t${i}" #${i}\n   java.lang.Thread.State: RUNNABLE\n\tat a.B.c${i}(B.java:1)\n`).join('\n');
  expect(groupThreads(many).split('\n').length).toBeLessThan(100);
  expect(groupThreads(many)).toContain('and 260 more groups');
});

it('the emulators this suite runs on: each is said to answer, and the Firestore one’s memory and threads are read', () => {
  const said = emulatorState();
  expect(said).toMatch(/Firestore emulator: answers \(200 in \d/);
  expect(said).toMatch(/Auth emulator: answers \(200 in \d/);
  expect(said).toMatch(/its memory: .*used \d+K/);
  expect(said).toMatch(/\d+ threads? \(.*\): (RUNNABLE|BLOCKED|WAITING|TIMED_WAITING)/);
});

it('emulators that don’t answer, Java that doesn’t, a process that isn’t there: it says so, and nothing fails', () => {
  const nothing: Run = () => null;
  expect(emulatorState(nothing)).toContain('Firestore emulator: no answer in 5 s');
  expect(emulatorState(nothing)).toContain('process was not found');
  const stopped: Run = (command) => (command === 'pgrep' ? '4242\n' : null);
  expect(emulatorState(stopped)).toContain('its memory: Java did not answer in 10 s');
  expect(emulatorState(stopped)).toContain('its threads: Java did not answer in 15 s');
});

it('twice at most in a file, and never the reason a test fails', () => {
  const g = globalThis as { __emulatorStateSaid?: number };
  const before = g.__emulatorStateSaid;
  g.__emulatorStateSaid = 0;
  const said: string[] = [];
  for (let i = 0; i < 4; i++) sayEmulatorState(`wait ${i}`, (text) => said.push(text));
  expect(said).toHaveLength(2);
  expect(said[0]).toContain('Waited in vain for wait 0');
  g.__emulatorStateSaid = 0;
  expect(() =>
    sayEmulatorState('x', () => {
      throw new Error('the log is closed');
    }),
  ).not.toThrow();
  g.__emulatorStateSaid = before;
});

it('a function call still unanswered after its time has the emulators said while it waits; one that answers says nothing', async () => {
  // A deletion hung for its 60 s while the Firestore emulator answered nobody (Dec 1 and Dec 7 2026), and the app's own error
  // came first: no wait ran out to say why.
  expect(SLOW_CALL_MS).toBeLessThan(30_000);
  const said: string[] = [];
  const say = (what: string) => said.push(what);
  let answer!: (v: string) => void;
  const hung = watched('deleteUserAccount’s answer', new Promise<string>((r) => (answer = r)), 40, say);
  await new Promise((r) => setTimeout(r, 80));
  expect(said).toEqual(['deleteUserAccount’s answer']);
  answer('late');
  await expect(hung).resolves.toBe('late');

  said.length = 0;
  await expect(watched('revoAsk’s answer', Promise.resolve('at once'), 40, say)).resolves.toBe('at once');
  await expect(watched('a refusal', Promise.reject(new Error('refused')), 40, say)).rejects.toThrow('refused');
  await new Promise((r) => setTimeout(r, 80));
  expect(said).toEqual([]);
});
