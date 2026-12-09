import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import RangeSliderField from './RangeSliderField';

// Drag interaction tests for the dual-thumb range ruler (req-1109 #22 follow-up: the ruler must be
// draggable, not click-only). jsdom has no PointerEvent constructor, no capture and no layout, so
// pointer events are dispatched as typed MouseEvents (React binds listeners by event type) and
// capture/geometry are stubbed. The workbench preview copy lives in frontend apps/workbench
// (isomorphic mirror).

beforeAll(() => {
  (HTMLElement.prototype as unknown as Record<string, unknown>).setPointerCapture = () => {};
  (HTMLElement.prototype as unknown as Record<string, unknown>).releasePointerCapture = () => {};
});

// 13 ticks -> 12 intervals; a 1200px track makes every tick exactly 100px
const TRACK_RECT = {
  left: 0, top: 0, width: 1200, height: 6, right: 1200, bottom: 6, x: 0, y: 0,
  toJSON: () => ({}),
} as DOMRect;

const pointer = (el: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', clientX: number) =>
  fireEvent(el, new MouseEvent(type, { bubbles: true, clientX }));

function setup(value: { min: number | null; max: number | null }) {
  const onChange = vi.fn();
  const { container } = render(
    <RangeSliderField value={value} onChange={onChange} metricLabel="Qty" unit="pcs" />,
  );
  const track = container.querySelector('.bg-slate-200') as HTMLElement;
  track.getBoundingClientRect = () => TRACK_RECT;
  return { onChange, track };
}

describe('RangeSliderField thumb dragging', () => {
  it('drags the min knob and snaps to the nearest tick', () => {
    const { onChange } = setup({ min: null, max: null });
    const knob = screen.getByLabelText('Qty min');
    pointer(knob, 'pointerdown', 0);
    pointer(knob, 'pointermove', 300); // ratio .25 -> tick 3 -> value 2
    expect(onChange.mock.calls.at(-1)![0]).toEqual({ min: 2, max: null });
    pointer(knob, 'pointerup', 300);
  });

  it('knob exposes a finger-sized invisible touch ring', () => {
    setup({ min: null, max: null });
    expect(screen.getByLabelText('Qty min').className).toContain('before:-inset-3');
  });

  it('track is inset from the screen edges (mobile edge-swipe guard)', () => {
    const { track } = setup({ min: null, max: null });
    expect(track.parentElement!.className).toContain('px-8');
  });

  it('track press grabs the nearer thumb and keeps dragging until pointerup', () => {
    const { onChange, track } = setup({ min: null, max: null });
    pointer(track, 'pointerdown', 600); // tick 6, tie -> min
    expect(onChange.mock.calls.at(-1)![0]).toEqual({ min: 5, max: null });
    onChange.mockClear();
    pointer(track, 'pointermove', 900); // press-and-drag in one motion
    expect(onChange.mock.calls.at(-1)![0]).toEqual({ min: 8, max: null });
    pointer(track, 'pointerup', 900);
    onChange.mockClear();
    pointer(track, 'pointermove', 100);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('overlapping thumbs: pressing the max knob moves max, not min', () => {
    const { onChange } = setup({ min: 3, max: 3 }); // both thumbs on the same tick
    const maxKnob = screen.getByLabelText('Qty max');
    pointer(maxKnob, 'pointerdown', 400);
    pointer(maxKnob, 'pointermove', 500); // tick 5 -> value 4
    expect(onChange.mock.calls.at(-1)![0]).toEqual({ min: 3, max: 4 });
  });
});
