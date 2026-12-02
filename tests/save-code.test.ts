import { describe, expect, it } from 'vitest';
import { decodeSave, encodeSave } from '../src/app/saveCode';
import { createDemoState } from '../src/sim/scenarios';
import { serialize } from '../src/sim/state';

describe('save codes', () => {
  it('round-trips the full state', async () => {
    const s = createDemoState(3);
    const code = await encodeSave(s);
    expect(code.startsWith('RSIM')).toBe(true);
    const back = await decodeSave(code);
    expect(serialize(back)).toBe(serialize(s));
  });

  it('survives line breaks from copying and is compact', async () => {
    const s = createDemoState(3);
    const code = await encodeSave(s);
    expect(code.length).toBeLessThan(serialize(s).length);
    const wrapped = code.replace(/(.{60})/g, '$1\n ');
    expect((await decodeSave(wrapped)).day).toBe(s.day);
  });

  it('rejects garbage with a readable message', async () => {
    await expect(decodeSave('hallo')).rejects.toThrow('kein gültiger');
    await expect(decodeSave('RSIM:' + btoa('{"version":1}'))).rejects.toThrow('beschädigt');
  });
});
