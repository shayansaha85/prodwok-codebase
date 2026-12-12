import { describe, expect, it } from 'vitest';
import { hitTestStroke } from '@/components/whiteboard/WhiteboardView';
import type { WhiteboardStroke } from '@/types/models';

describe('hitTestStroke', () => {
  it('detects eraser hits along pen segments and misses far away', () => {
    const stroke: WhiteboardStroke = {
      id: 'stk_1',
      tool: 'pen',
      color: '#1e293b',
      size: 4,
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 10 },
      ],
    };

    expect(hitTestStroke(stroke, 60, 14)).toBe(true);
    expect(hitTestStroke(stroke, 60, 80)).toBe(false);
  });

  it('detects hits along rectangle borders cleanly', () => {
    const rect: WhiteboardStroke = {
      id: 'stk_2',
      tool: 'rect',
      color: '#0071E3',
      size: 4,
      points: [
        { x: 20, y: 20 },
        { x: 120, y: 100 },
      ],
    };

    expect(hitTestStroke(rect, 22, 60)).toBe(true);
    expect(hitTestStroke(rect, 70, 60)).toBe(false);
  });
});
