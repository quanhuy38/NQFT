import { describe, expect, it } from 'vitest';
import { ControlLoop } from './ControlLoop';
import type { Transport } from '../transport/Transport';

describe('ControlLoop công bố lệnh đang gửi', () => {
  it('getOutput đổi theo tăng tốc mềm và báo cho subscriber', () => {
    const loop = new ControlLoop({} as Transport);
    let calls = 0;
    loop.subscribe(() => calls++);
    loop.setSoftAccel(200);
    loop.setInput({ y: 100 });
    const first = loop.nextOutput(1000);
    expect(first.y).toBeLessThan(100);
    expect(loop.getOutput()).toBe(first);
    expect(calls).toBe(1);
    loop.resetInput();
    expect(loop.getOutput().y).toBe(0);
    expect(calls).toBe(2);
  });
});
