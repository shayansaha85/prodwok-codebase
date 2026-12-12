import type { PomodoroPhase, UserSettings } from '@/types/models';

export interface TimerRuntimeState {
  phase: PomodoroPhase;
  status: 'idle' | 'running' | 'paused';
  completedFocusCycles: number;
  linkedTaskId: string | null;
  /** Epoch timestamp (ms) when current running countdown finishes */
  endTimeMs: number | null;
  /** Remaining duration (ms) when idle or paused */
  remainingMs: number;
  /** Total planned duration (ms) of current phase */
  totalMs: number;
  /** ISO timestamp when current session started */
  sessionStartedAt: string | null;
}

export function getPhaseDurationMs(phase: PomodoroPhase, settings: Pick<UserSettings, 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'>): number {
  const mins =
    phase === 'focus'
      ? settings.focusMinutes
      : phase === 'short_break'
        ? settings.shortBreakMinutes
        : settings.longBreakMinutes;
  return Math.max(1, mins) * 60 * 1000;
}

export function createInitialTimerState(settings: Pick<UserSettings, 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'>): TimerRuntimeState {
  const totalMs = getPhaseDurationMs('focus', settings);
  return {
    phase: 'focus',
    status: 'idle',
    completedFocusCycles: 0,
    linkedTaskId: null,
    endTimeMs: null,
    remainingMs: totalMs,
    totalMs,
    sessionStartedAt: null,
  };
}

/**
 * Computes exact remaining milliseconds using wall-clock timestamp math so
 * browser background tab throttling cannot cause timer drift.
 */
export function computeRemainingMs(timer: TimerRuntimeState, nowMs: number = Date.now()): number {
  if (timer.status === 'running' && timer.endTimeMs !== null) {
    return Math.max(0, timer.endTimeMs - nowMs);
  }
  return Math.max(0, timer.remainingMs);
}

export function startTimerState(timer: TimerRuntimeState, nowMs: number = Date.now()): TimerRuntimeState {
  const remaining = timer.status === 'idle' ? timer.totalMs : timer.remainingMs;
  const safeRemaining = remaining > 0 ? remaining : timer.totalMs;
  return {
    ...timer,
    status: 'running',
    endTimeMs: nowMs + safeRemaining,
    remainingMs: safeRemaining,
    sessionStartedAt: timer.sessionStartedAt ?? new Date(nowMs).toISOString(),
  };
}

export function pauseTimerState(timer: TimerRuntimeState, nowMs: number = Date.now()): TimerRuntimeState {
  if (timer.status !== 'running') return timer;
  const remainingMs = computeRemainingMs(timer, nowMs);
  return {
    ...timer,
    status: 'paused',
    endTimeMs: null,
    remainingMs,
  };
}

export function getNextPhase(
  currentPhase: PomodoroPhase,
  completedFocusCycles: number,
  cyclesBeforeLongBreak: number,
): { nextPhase: PomodoroPhase; nextCompletedFocusCycles: number } {
  if (currentPhase === 'focus') {
    const nextCount = completedFocusCycles + 1;
    const isLongBreak = nextCount % Math.max(1, cyclesBeforeLongBreak) === 0;
    return {
      nextPhase: isLongBreak ? 'long_break' : 'short_break',
      nextCompletedFocusCycles: nextCount,
    };
  }
  return {
    nextPhase: 'focus',
    nextCompletedFocusCycles: completedFocusCycles,
  };
}
