import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  CheckCircle2,
  CheckSquare,
  Flame,
  Headphones,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Target,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { computeRemainingMs } from '@/lib/timerEngine';
import {
  getAmbientState,
  setAmbientSound,
  type AmbientSoundKind,
} from '@/lib/ambientAudio';
import {
  addDaysToDateKey,
  cn,
  formatMinutesLabel,
  formatSecondsClock,
  toLocalDateKey,
} from '@/lib/utils';
import type { PomodoroPhase } from '@/types/models';
import { Button } from '@/components/ui/button';
import { Card, Badge } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Focus',
  short_break: 'Short Break',
  long_break: 'Long Break',
};

const TIMER_PRESETS = [
  { label: 'Classic 25/5', focus: 25, shortBreak: 5, longBreak: 15 },
  { label: 'Deep Work 50/10', focus: 50, shortBreak: 10, longBreak: 20 },
  { label: 'Quick Sprint 15/3', focus: 15, shortBreak: 3, longBreak: 10 },
] as const;

const AMBIENT_OPTIONS: Array<{ id: AmbientSoundKind; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'brown_noise', label: 'Brown Noise' },
  { id: 'rain', label: 'Rain' },
  { id: 'soft_static', label: 'Soft Static' },
];

export function PomodoroView() {
  const timer = useAppStore((s) => s.timer);
  const timerSessionNote = useAppStore((s) => s.timerSessionNote);
  const settings = useAppStore((s) => s.settings);
  const tasks = useAppStore((s) => s.tasks);
  const sessions = useAppStore((s) => s.sessions);

  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const resetTimer = useAppStore((s) => s.resetTimer);
  const logPartialAndResetTimer = useAppStore((s) => s.logPartialAndResetTimer);
  const skipTimerPhase = useAppStore((s) => s.skipTimerPhase);
  const setTimerPhase = useAppStore((s) => s.setTimerPhase);
  const setLinkedTask = useAppStore((s) => s.setLinkedTask);
  const setTimerSessionNote = useAppStore((s) => s.setTimerSessionNote);
  const deleteSession = useAppStore((s) => s.deleteSession);
  const updateTask = useAppStore((s) => s.updateTask);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const [remainingMs, setRemainingMs] = useState(() => computeRemainingMs(timer));
  const [zenMode, setZenMode] = useState(false);
  const [zenExpanded, setZenExpanded] = useState(false);
  const [ambientKind, setAmbientKind] = useState<AmbientSoundKind>(() => getAmbientState().kind);
  const [ambientVolume, setAmbientVolume] = useState(() => getAmbientState().volume);

  useEffect(() => {
    setRemainingMs(computeRemainingMs(timer));
    if (timer.status !== 'running') return;
    const id = window.setInterval(() => {
      setRemainingMs(computeRemainingMs(useAppStore.getState().timer));
    }, 250);
    return () => window.clearInterval(id);
  }, [timer]);

  useEffect(() => {
    if (!zenMode) {
      setZenExpanded(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      setZenExpanded(true);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZenMode(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen?.();
        }
      }
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setZenMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [zenMode]);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks]);
  const linkedTask = useMemo(
    () => (timer.linkedTaskId ? tasks.find((t) => t.id === timer.linkedTaskId) ?? null : null),
    [tasks, timer.linkedTaskId],
  );

  const stats = useMemo(() => {
    const todayKey = toLocalDateKey();
    const weekAgoMs = Date.now() - 6 * 86400_000;
    const focusSessions = sessions.filter((s) => s.phase === 'focus');
    const todaySecs = focusSessions
      .filter((s) => toLocalDateKey(new Date(s.startedAt)) === todayKey)
      .reduce((acc, s) => acc + s.actualSeconds, 0);
    const weekSecs = focusSessions
      .filter((s) => new Date(s.startedAt).getTime() >= weekAgoMs)
      .reduce((acc, s) => acc + s.actualSeconds, 0);
    const todayCount = focusSessions.filter(
      (s) => toLocalDateKey(new Date(s.startedAt)) === todayKey,
    ).length;

    const focusDates = new Set(focusSessions.map((s) => toLocalDateKey(new Date(s.startedAt))));
    let streak = 0;
    let cursor = focusDates.has(todayKey) ? todayKey : addDaysToDateKey(todayKey, -1);
    while (focusDates.has(cursor)) {
      streak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    }

    return { todaySecs, weekSecs, todayCount, streak };
  }, [sessions]);

  const dailyGoalMins = Math.max(10, settings.dailyFocusGoalMinutes ?? 100);
  const todayMins = Math.round(stats.todaySecs / 60);
  const goalPct = Math.min(100, Math.round((todayMins / dailyGoalMins) * 100));

  const elapsedSeconds = Math.max(0, Math.floor((timer.totalMs - remainingMs) / 1000));
  const canLogPartial =
    timer.phase === 'focus' && timer.status !== 'idle' && elapsedSeconds >= 60;

  const handleToggleNotifications = async () => {
    if (!settings.notificationsEnabled && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      updateSettings({ notificationsEnabled: perm === 'granted' });
    } else {
      updateSettings({ notificationsEnabled: !settings.notificationsEnabled });
    }
  };

  const handleAmbientChange = (kind: AmbientSoundKind, vol = ambientVolume) => {
    setAmbientKind(kind);
    setAmbientVolume(vol);
    setAmbientSound(kind, vol);
  };

  const toggleZenMode = () => {
    if (!zenMode) {
      setZenMode(true);
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      setZenMode(false);
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
    }
  };

  // Circular SVG ring geometry
  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const progress = timer.totalMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / timer.totalMs)) : 0;
  const dashOffset = circumference * (1 - progress);
  const isRunning = timer.status === 'running';
  const isFocusPhase = timer.phase === 'focus';
  const tipAngle = progress * 2 * Math.PI;
  const tipX = 128 + radius * Math.cos(tipAngle);
  const tipY = 128 + radius * Math.sin(tipAngle);

  const dialTicks = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => {
        const theta = (idx / 24) * 2 * Math.PI;
        const innerR = 114.5;
        const outerR = idx % 2 === 0 ? 119 : 117;
        return {
          idx,
          ratio: idx / 24,
          x1: 128 + innerR * Math.cos(theta),
          y1: 128 + innerR * Math.sin(theta),
          x2: 128 + outerR * Math.cos(theta),
          y2: 128 + outerR * Math.sin(theta),
        };
      }),
    [],
  );

  const renderRingAndControls = (isZen = false) => {
    return (
      <>
        {/* Circular Progress Ring with ambient glow */}
        <div className="relative flex items-center justify-center">
          {/* Ambient breathing aura + expanding ripple when running */}
          {isRunning && (
            <>
              <div
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute inset-4 rounded-full blur-2xl animate-pomodoro-breathe',
                  isFocusPhase ? 'bg-sky-400/25 dark:bg-sky-400/20' : 'bg-emerald-500/22',
                )}
              />
              <div
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute inset-2 rounded-full border animate-pomodoro-ripple',
                  isFocusPhase ? 'border-sky-500/40' : 'border-emerald-500/40',
                )}
              />
            </>
          )}

          <svg
            viewBox="0 0 256 256"
            className={cn(
              'relative z-10 transition-all duration-500',
              isZen ? 'w-[310px] h-[310px] sm:w-[400px] sm:h-[400px]' : 'w-[256px] h-[256px]',
            )}
            aria-hidden="true"
          >
            {/* Subtle inner ring border */}
            <circle
              cx="128"
              cy="128"
              r={100}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              className="text-border/70"
            />

            {/* Rotated progress ring, ticks, and orbital beacon */}
            <g transform="rotate(-90 128 128)">
              {isRunning && (
                <g className="animate-pomodoro-orbit" style={{ transformOrigin: '128px 128px' }}>
                  <circle
                    cx="128"
                    cy="128"
                    r={123}
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeDasharray="2 9"
                    fill="none"
                    className={isFocusPhase ? 'text-sky-500/45' : 'text-emerald-500/45'}
                  />
                  <circle
                    cx={128 + 123}
                    cy="128"
                    r="2.5"
                    fill="currentColor"
                    className={isFocusPhase ? 'text-sky-500' : 'text-emerald-500'}
                  />
                </g>
              )}

              {dialTicks.map((tick) => {
                const passed = progress > 0 && tick.ratio <= progress;
                return (
                  <line
                    key={tick.idx}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke="currentColor"
                    strokeWidth={tick.idx % 2 === 0 ? 1.5 : 1}
                    strokeLinecap="round"
                    className={cn(
                      'transition-colors duration-300',
                      passed
                        ? isFocusPhase
                          ? 'text-sky-500/70'
                          : 'text-emerald-500/70'
                        : 'text-muted-foreground/20',
                    )}
                  />
                );
              })}

              <circle
                cx="128"
                cy="128"
                r={radius}
                stroke="currentColor"
                strokeWidth={isZen ? 7 : 8.5}
                fill="none"
                className="text-secondary"
              />
              <circle
                cx="128"
                cy="128"
                r={radius}
                stroke="currentColor"
                strokeWidth={isZen ? 7 : 8.5}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={
                  isRunning
                    ? {
                        filter: isFocusPhase
                          ? 'drop-shadow(0 0 6px rgba(14, 165, 233, 0.45))'
                          : 'drop-shadow(0 0 6px rgba(16, 185, 129, 0.45))',
                      }
                    : undefined
                }
                className={cn(
                  'transition-[stroke-dashoffset,color] duration-300',
                  isFocusPhase ? 'text-sky-500' : 'text-emerald-500',
                )}
              />

              {isRunning && (
                <g>
                  <circle
                    cx={tipX}
                    cy={tipY}
                    r={isZen ? 7 : 8}
                    fill="currentColor"
                    style={{ transformOrigin: `${tipX}px ${tipY}px` }}
                    className={cn(
                      'animate-pomodoro-tip',
                      isFocusPhase ? 'text-sky-400' : 'text-emerald-400',
                    )}
                  />
                  <circle
                    cx={tipX}
                    cy={tipY}
                    r={isZen ? 3.8 : 4.2}
                    fill="currentColor"
                    className={isFocusPhase ? 'text-sky-100' : 'text-emerald-100'}
                  />
                </g>
              )}
            </g>
          </svg>

          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
            <span
              className={cn(
                'font-sans font-light tracking-[-0.02em] tabular-nums transition-all duration-500 drop-shadow-[0_1px_4px_rgba(255,255,255,0.6)] dark:drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]',
                isZen ? 'text-7xl sm:text-8xl' : 'text-5xl',
                isRunning && 'scale-[1.02]',
              )}
            >
              {formatSecondsClock(Math.ceil(remainingMs / 1000))}
            </span>
            <span className={cn('mt-1 uppercase tracking-widest text-foreground/70 font-medium', isZen ? 'text-xs sm:text-sm' : 'text-xs')}>
              {PHASE_LABELS[timer.phase]} · Cycle{' '}
              {(timer.completedFocusCycles % settings.cyclesBeforeLongBreak) + 1}/
              {settings.cyclesBeforeLongBreak}
            </span>

            {isRunning ? (
              <span
                className={cn(
                  'mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider backdrop-blur-sm',
                  isFocusPhase
                    ? 'bg-sky-500/18 text-sky-700 dark:text-sky-300'
                    : 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300',
                )}
              >
                <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
                  <span
                    className="w-[2px] h-full rounded-full bg-current animate-pomodoro-eq"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="w-[2px] h-full rounded-full bg-current animate-pomodoro-eq"
                    style={{ animationDelay: '220ms' }}
                  />
                  <span
                    className="w-[2px] h-full rounded-full bg-current animate-pomodoro-eq"
                    style={{ animationDelay: '440ms' }}
                  />
                </span>
                <span>{isFocusPhase ? 'Focusing' : 'Recharging'}</span>
              </span>
            ) : timer.status === 'paused' ? (
              <span className="mt-2 inline-flex items-center rounded-full bg-secondary/90 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                Paused
              </span>
            ) : null}
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {timer.status === 'running' ? (
            <Button size="lg" className="rounded-full px-7" onClick={pauseTimer}>
              <Pause className="h-4 w-4" />
              <span>Pause</span>
            </Button>
          ) : (
            <Button size="lg" className="rounded-full px-7" onClick={startTimer}>
              <Play className="h-4 w-4" />
              <span>{timer.status === 'paused' ? 'Resume' : 'Start Focus'}</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            onClick={resetTimer}
            aria-label="Reset timer"
            title="Reset"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={skipTimerPhase}
            aria-label="Skip phase"
            title="Skip phase"
          >
            <SkipForward className="h-4 w-4" />
          </Button>
          {canLogPartial && (
            <Button
              variant="secondary"
              size="sm"
              onClick={logPartialAndResetTimer}
              title="Log elapsed focus time and reset"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Log {Math.floor(elapsedSeconds / 60)}m & Reset</span>
            </Button>
          )}
        </div>
      </>
    );
  };

  const renderLinkedChecklist = () =>
    linkedTask && linkedTask.subtasks.length > 0 ? (
      <div className="w-full max-w-md rounded-xl border border-border bg-secondary/35 p-3 space-y-2 text-left">
        <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
          <CheckSquare className="h-3.5 w-3.5" />
          Checklist ({linkedTask.subtasks.filter((s) => s.completed).length}/
          {linkedTask.subtasks.length})
        </p>
        <div className="space-y-1 max-h-36 overflow-y-auto">
          {linkedTask.subtasks.map((st) => (
            <label
              key={st.id}
              className="flex items-center gap-2 text-xs cursor-pointer py-0.5"
            >
              <input
                type="checkbox"
                checked={st.completed}
                onChange={() =>
                  updateTask(linkedTask.id, {
                    subtasks: linkedTask.subtasks.map((item) =>
                      item.id === st.id ? { ...item, completed: !item.completed } : item,
                    ),
                  })
                }
                className="h-3.5 w-3.5 rounded accent-primary"
              />
              <span className={st.completed ? 'line-through text-muted-foreground' : ''}>
                {st.title}
              </span>
            </label>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pomodoro Timer</h1>
          <p className="text-sm text-muted-foreground">
            Timestamp-synced focus intervals - accurate even in background tabs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={toggleZenMode}>
            <Maximize2 className="h-4 w-4" />
            <span>Zen Mode</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            aria-label="Toggle sound alert"
          >
            {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span>{settings.soundEnabled ? 'Chime On' : 'Chime Off'}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleNotifications}
            aria-label="Toggle browser notifications"
          >
            {settings.notificationsEnabled ? (
              <Bell className="h-4 w-4 text-primary" />
            ) : (
              <BellOff className="h-4 w-4" />
            )}
            <span>{settings.notificationsEnabled ? 'Alerts On' : 'Alerts Off'}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Timer Card */}
        <Card
          className={cn(
            'lg:col-span-2 p-6 sm:p-8 flex flex-col items-center space-y-5 transition-all duration-500',
            isRunning &&
              (isFocusPhase
                ? 'ring-1 ring-sky-500/30 shadow-md'
                : 'ring-1 ring-emerald-500/35 shadow-md'),
          )}
        >
          {/* Interval Presets */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {TIMER_PRESETS.map((preset) => {
              const active =
                settings.focusMinutes === preset.focus &&
                settings.shortBreakMinutes === preset.shortBreak;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    updateSettings({
                      focusMinutes: preset.focus,
                      shortBreakMinutes: preset.shortBreak,
                      longBreakMinutes: preset.longBreak,
                    })
                  }
                  className={cn(
                    'rounded-full border px-3 py-1 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Phase Selector */}
          <div className="inline-flex rounded-full bg-secondary p-1" role="tablist" aria-label="Timer phase">
            {(['focus', 'short_break', 'long_break'] as const).map((phase) => (
              <button
                key={phase}
                type="button"
                role="tab"
                aria-selected={timer.phase === phase}
                onClick={() => setTimerPhase(phase)}
                className={cn(
                  'rounded-full px-4 py-1.5 text-xs font-medium transition-all',
                  timer.phase === phase
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {PHASE_LABELS[phase]}
              </button>
            ))}
          </div>

          {renderRingAndControls(false)}

          {/* Linked Task & Optional Session Reflection */}
          <div className="w-full max-w-md space-y-2.5 pt-1">
            <div className="space-y-1">
              <label htmlFor="pomodoro-task-select" className="text-xs font-medium text-muted-foreground">
                Link Session to Task (logs time spent automatically)
              </label>
              <select
                id="pomodoro-task-select"
                value={timer.linkedTaskId ?? ''}
                onChange={(e) => setLinkedTask(e.target.value || null)}
                className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="">No task linked (free focus)</option>
                {activeTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} {t.timeSpentSeconds > 0 ? `(${formatMinutesLabel(t.timeSpentSeconds)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <Input
              value={timerSessionNote}
              onChange={(e) => setTimerSessionNote(e.target.value)}
              placeholder="Session note (e.g. Finished API integration)…"
              aria-label="Session reflection note"
              className="h-8 text-xs"
            />
          </div>

          {renderLinkedChecklist()}

          {/* Built-in Offline Ambient Soundscapes */}
          <div className="w-full max-w-md rounded-xl border border-border bg-secondary/30 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium flex items-center gap-1.5">
                <Headphones className="h-3.5 w-3.5 text-primary" />
                Ambient Sound
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Vol</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={ambientVolume}
                  aria-label="Ambient sound volume"
                  onChange={(e) => handleAmbientChange(ambientKind, Number(e.target.value))}
                  className="w-20 accent-primary"
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {AMBIENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleAmbientChange(opt.id)}
                  className={cn(
                    'rounded-lg py-1.5 text-[11px] font-medium transition-colors',
                    ambientKind === opt.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background border border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* Right Column: Goal & Stats, Settings, History */}
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Focus Stats & Goal</h2>
              <Badge variant="outline" className="gap-1">
                <Flame className="h-3 w-3 text-orange-500" />
                {stats.streak}d streak
              </Badge>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Target className="h-3.5 w-3.5 text-primary" />
                  Daily goal: {todayMins} / {dailyGoalMins}m
                </span>
                <span className="font-medium tabular-nums">{goalPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-secondary/60 p-3">
                <p className="text-lg font-semibold tabular-nums">{stats.todayCount}</p>
                <p className="text-[11px] text-muted-foreground">Sessions</p>
              </div>
              <div className="rounded-xl bg-secondary/60 p-3">
                <p className="text-lg font-semibold tabular-nums">
                  {formatMinutesLabel(stats.todaySecs)}
                </p>
                <p className="text-[11px] text-muted-foreground">Today</p>
              </div>
              <div className="rounded-xl bg-secondary/60 p-3">
                <p className="text-lg font-semibold tabular-nums">
                  {formatMinutesLabel(stats.weekSecs)}
                </p>
                <p className="text-[11px] text-muted-foreground">Last 7 Days</p>
              </div>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Timer Settings</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">Focus (min)</label>
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={settings.focusMinutes}
                  onChange={(e) => updateSettings({ focusMinutes: Math.max(1, Number(e.target.value) || 25) })}
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Short Break</label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={settings.shortBreakMinutes}
                  onChange={(e) =>
                    updateSettings({ shortBreakMinutes: Math.max(1, Number(e.target.value) || 5) })
                  }
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Long Break</label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={settings.longBreakMinutes}
                  onChange={(e) =>
                    updateSettings({ longBreakMinutes: Math.max(1, Number(e.target.value) || 15) })
                  }
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Cycles / Long Break</label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={settings.cyclesBeforeLongBreak}
                  onChange={(e) =>
                    updateSettings({ cyclesBeforeLongBreak: Math.max(1, Number(e.target.value) || 4) })
                  }
                />
              </div>
              <div className="col-span-2">
                <label className="text-muted-foreground block mb-1">Daily Goal (minutes)</label>
                <Input
                  type="number"
                  min={10}
                  max={600}
                  value={dailyGoalMins}
                  onChange={(e) =>
                    updateSettings({
                      dailyFocusGoalMinutes: Math.max(10, Number(e.target.value) || 100),
                    })
                  }
                />
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-border/60 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-muted-foreground">Auto-start breaks</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.autoStartBreaks)}
                  onChange={(e) => updateSettings({ autoStartBreaks: e.target.checked })}
                  className="h-4 w-4 rounded accent-primary"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-muted-foreground">Auto-start next focus</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.autoStartFocus)}
                  onChange={(e) => updateSettings({ autoStartFocus: e.target.checked })}
                  className="h-4 w-4 rounded accent-primary"
                />
              </label>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Recent Sessions</h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground">Complete a timer cycle to record history.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {sessions.slice(0, 12).map((sess) => (
                  <div
                    key={sess.id}
                    className="flex items-start justify-between gap-2 rounded-xl bg-secondary/40 px-3 py-2 text-xs group"
                  >
                    <div className="min-w-0 space-y-0.5 flex-1">
                      <p className="font-medium truncate">
                        {sess.taskTitle || PHASE_LABELS[sess.phase]}
                      </p>
                      {sess.note && (
                        <p className="text-[11px] text-foreground/80 truncate">{sess.note}</p>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(sess.startedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {!sess.completed && ' · partial'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Badge variant="outline">
                        <CheckCircle2
                          className={cn(
                            'h-3 w-3',
                            sess.completed ? 'text-emerald-500' : 'text-amber-500',
                          )}
                        />
                        {formatMinutesLabel(sess.actualSeconds)}
                      </Badge>
                      <button
                        type="button"
                        aria-label="Delete session"
                        onClick={() => deleteSession(sess.id)}
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 text-muted-foreground hover:text-destructive transition-opacity"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Zen / Distraction-Free Fullscreen Overlay */}
      {zenMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Zen focus mode"
            className={cn(
              'fixed inset-0 z-[100] w-screen h-screen bg-background flex flex-col items-center justify-center p-6 overflow-y-auto transition-opacity duration-300',
              zenExpanded ? 'opacity-100' : 'opacity-0',
            )}
          >
            <div className="absolute top-5 right-5">
              <Button variant="outline" size="sm" onClick={toggleZenMode}>
                <Minimize2 className="h-4 w-4" />
                <span>Exit Zen (Esc)</span>
              </Button>
            </div>

            <div
              className={cn(
                'flex flex-col items-center space-y-6 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                zenExpanded ? 'scale-100 opacity-100' : 'scale-[0.65] opacity-0',
              )}
            >
              {linkedTask && (
                <Badge variant="secondary" className="text-xs px-3 py-1">
                  Focusing on: {linkedTask.title}
                </Badge>
              )}

              {renderRingAndControls(true)}
              {renderLinkedChecklist()}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
