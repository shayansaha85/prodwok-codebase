import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeRemainingMs,
  createInitialTimerState,
  getNextPhase,
  pauseTimerState,
  startTimerState,
} from '@/lib/timerEngine';
import { useAppStore } from '@/store/useAppStore';
import { createStarterSnapshot } from '@/storage/dexieRepository';

const settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
};

describe('Pomodoro timestamp timerEngine', () => {
  it('stays accurate using wall-clock timestamps when backgrounded', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialTimerState(settings);
    const running = startTimerState(initial, t0);

    // Simulate background tab waking up 10 minutes later
    const t1 = t0 + 10 * 60 * 1000;
    expect(computeRemainingMs(running, t1)).toBe(15 * 60 * 1000);

    const paused = pauseTimerState(running, t1);
    expect(paused.status).toBe('paused');
    expect(paused.remainingMs).toBe(15 * 60 * 1000);

    // Resuming preserves remaining duration
    const t2 = t1 + 60_000;
    const resumed = startTimerState(paused, t2);
    expect(computeRemainingMs(resumed, t2 + 5 * 60 * 1000)).toBe(10 * 60 * 1000);
  });

  it('transitions to long break after configured focus cycles', () => {
    expect(getNextPhase('focus', 0, 4)).toEqual({
      nextPhase: 'short_break',
      nextCompletedFocusCycles: 1,
    });
    expect(getNextPhase('focus', 3, 4)).toEqual({
      nextPhase: 'long_break',
      nextCompletedFocusCycles: 4,
    });
    expect(getNextPhase('long_break', 4, 4)).toEqual({
      nextPhase: 'focus',
      nextCompletedFocusCycles: 4,
    });
  });
});

describe('Pomodoro store enhancements', () => {
  beforeEach(async () => {
    await useAppStore.getState().importSnapshot(createStarterSnapshot('Timer Test'));
  });

  it('logs partial focus time with reflection note on reset when >= 60s elapsed', () => {
    const store = useAppStore.getState();
    const task = store.addTask({ title: 'Write specs' });
    store.setLinkedTask(task.id);
    store.setTimerSessionNote('Drafted API schema');

    // Simulate a running timer that already elapsed 3 minutes
    useAppStore.setState((s) => ({
      timer: {
        ...s.timer,
        status: 'running',
        totalMs: 25 * 60 * 1000,
        endTimeMs: Date.now() + 22 * 60 * 1000,
        sessionStartedAt: new Date(Date.now() - 180_000).toISOString(),
      },
    }));

    store.logPartialAndResetTimer();

    const updatedState = useAppStore.getState();
    const partialSess = updatedState.sessions[0];
    expect(partialSess.completed).toBe(false);
    expect(partialSess.actualSeconds).toBeGreaterThanOrEqual(179);
    expect(partialSess.note).toBe('Drafted API schema');

    const updatedTask = updatedState.tasks.find((t) => t.id === task.id)!;
    expect(updatedTask.timeSpentSeconds).toBeGreaterThanOrEqual(179);
    expect(updatedState.timer.status).toBe('idle');
    expect(updatedState.timerSessionNote).toBe('');
  });

  it('auto-starts short break when autoStartBreaks is enabled', () => {
    const store = useAppStore.getState();
    store.updateSettings({ autoStartBreaks: true });

    // Simulate expired focus timer
    useAppStore.setState((s) => ({
      timer: {
        ...s.timer,
        phase: 'focus',
        status: 'running',
        totalMs: 25 * 60 * 1000,
        endTimeMs: Date.now() - 1000,
        sessionStartedAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
      },
    }));

    store.tickTimer();

    const nextTimer = useAppStore.getState().timer;
    expect(nextTimer.phase).toBe('short_break');
    expect(nextTimer.status).toBe('running');
  });
});
