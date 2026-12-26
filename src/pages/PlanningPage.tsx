import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  ListChecks,
  Loader2,
  Plus,
  RotateCw,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import {
  WEEKDAY_SHORT,
  addDaysKey,
  addMonths,
  dayOfMonth,
  daysInMonth,
  formatDuration,
  formatLongDate,
  formatMDY,
  formatMediumDate,
  formatMonthDay,
  formatTime,
  fromDateKey,
  minutesToTime,
  pad2,
  startOfMonth,
  startOfWeekMonday,
  timeToMinutes,
  todayKey,
  weekdayOf,
} from '../lib/date';
import type {
  CalendarEvent,
  CalendarEventKind,
  DayBundle,
  DayResponse,
  PlanningBlock,
  PlanningCategory,
  PlanningTask,
} from '../types';

interface PlanningPageProps {
  day: DayBundle;
  selectedDate: string;
  onDayUpdate: (day: DayBundle) => void;
  onSelectDate: (date: string) => void;
}

export const PLANNING_CATEGORIES: { key: PlanningCategory; label: string }[] = [
  { key: 'deep', label: 'Deep work' },
  { key: 'study', label: 'Study' },
  { key: 'fitness', label: 'Fitness' },
  { key: 'personal', label: 'Personal' },
  { key: 'break', label: 'Break' },
  { key: 'admin', label: 'Admin' },
];

const CATEGORY_LABELS = Object.fromEntries(PLANNING_CATEGORIES.map((category) => [category.key, category.label])) as Record<
  PlanningCategory,
  string
>;
const MONTH_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_START_MIN = 6 * 60;
const WEEK_END_MIN = 23 * 60;
const WK_HOUR_PX = 48;
const SNAP_MIN = 15;

interface BlockDraft {
  id: number | null;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  category: PlanningCategory;
  notes: string;
}

interface EventDraft {
  id: number | null;
  date: string;
  title: string;
  kind: CalendarEventKind;
}

interface DragState {
  date: string;
  startMin: number;
  endMin: number;
}

interface DragRefState {
  date: string;
  pointerId: number;
  anchor: number;
  startY: number;
  moved: boolean;
  pointerType: string;
}

interface BlockPreviewState {
  block: PlanningBlock;
  date: string;
  startMin: number;
  endMin: number;
}

interface BlockDragRefState {
  block: PlanningBlock;
  pointerId: number;
  mode: 'move' | 'resize-top' | 'resize-bottom';
  grabOffset: number;
  startX: number;
  startY: number;
  origStart: number;
  origEnd: number;
  origDate: string;
  moved: boolean;
}

function clampMinutes(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function snapMinutes(value: number): number {
  return Math.round(value / SNAP_MIN) * SNAP_MIN;
}

function currentMinuteOfDay(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

function compareTasks(a: PlanningTask, b: PlanningTask): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  return a.position - b.position || a.id - b.id;
}

function blockMinutes(block: PlanningBlock): number {
  return timeToMinutes(block.endTime) - timeToMinutes(block.startTime);
}

function selectionFromDrag(anchor: number, raw: number): { start: number; end: number } {
  if (raw >= anchor + SNAP_MIN) {
    const end = Math.min(WEEK_END_MIN, Math.ceil(raw / SNAP_MIN) * SNAP_MIN);
    return { start: anchor, end: Math.max(anchor + SNAP_MIN, end) };
  }
  if (raw < anchor) {
    const start = Math.max(WEEK_START_MIN, Math.floor(raw / SNAP_MIN) * SNAP_MIN);
    const end = Math.min(WEEK_END_MIN, anchor);
    return { start, end: Math.max(start + SNAP_MIN, end) };
  }
  return { start: anchor, end: Math.min(WEEK_END_MIN, anchor + SNAP_MIN) };
}

function WeekTimetable({
  days,
  blocksByDate,
  selectedDate,
  selectedBlockId,
  today,
  onSelectBlock,
  onOpenBlock,
  onCreateBlock,
  onChangeBlock,
  onSelectDate,
}: {
  days: string[];
  blocksByDate: Map<string, PlanningBlock[]>;
  selectedDate: string;
  selectedBlockId: number | null;
  today: string;
  onSelectBlock: (id: number | null) => void;
  onOpenBlock: (block: PlanningBlock) => void;
  onCreateBlock: (date: string, startTime: string, endTime: string) => void;
  onChangeBlock: (block: PlanningBlock, date: string, startMin: number, endMin: number) => void;
  onSelectDate: (date: string) => void;
}) {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragRefState | null>(null);
  const blockDragRef = useRef<BlockDragRefState | null>(null);
  const blockPreviewRef = useRef<BlockPreviewState | null>(null);
  const suppressClickRef = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [blockPreview, setBlockPreview] = useState<BlockPreviewState | null>(null);
  const [nowMin, setNowMin] = useState(() => currentMinuteOfDay());
  const hourLabels = Array.from({ length: 18 }, (_, index) => index + 6);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMin(currentMinuteOfDay()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  function minuteAt(event: ReactPointerEvent<HTMLDivElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const raw = WEEK_START_MIN + ((event.clientY - rect.top) / WK_HOUR_PX) * 60;
    return Math.max(WEEK_START_MIN, Math.min(WEEK_END_MIN, raw));
  }

  function minuteAtClientY(clientY: number): number {
    const rect = bodyRef.current?.getBoundingClientRect();
    if (!rect) return WEEK_START_MIN;
    const raw = WEEK_START_MIN + ((clientY - rect.top) / WK_HOUR_PX) * 60;
    return clampMinutes(raw, WEEK_START_MIN, WEEK_END_MIN);
  }

  function dateAtClientX(clientX: number): string | null {
    const body = bodyRef.current;
    if (!body) return null;
    const columns = body.querySelectorAll<HTMLElement>('.wk-col');
    for (const column of columns) {
      const rect = column.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) return column.dataset.date ?? null;
    }
    return null;
  }

  function setPreview(next: BlockPreviewState | null) {
    blockPreviewRef.current = next;
    setBlockPreview(next);
  }

  function blockDragMode(event: ReactPointerEvent<HTMLButtonElement>): BlockDragRefState['mode'] {
    const handle = (event.target as HTMLElement).closest<HTMLElement>('[data-handle]');
    if (handle?.dataset.handle === 'top') return 'resize-top';
    if (handle?.dataset.handle === 'bottom') return 'resize-bottom';
    return 'move';
  }

  function handleBlockPointerDown(event: ReactPointerEvent<HTMLButtonElement>, block: PlanningBlock) {
    if (event.button !== 0) return;
    event.stopPropagation();
    onSelectBlock(block.id);
    const mode = blockDragMode(event);
    const origStart = timeToMinutes(block.startTime);
    const origEnd = timeToMinutes(block.endTime);
    const raw = minuteAtClientY(event.clientY);
    blockDragRef.current = {
      block,
      pointerId: event.pointerId,
      mode,
      grabOffset: mode === 'move' ? raw - origStart : 0,
      startX: event.clientX,
      startY: event.clientY,
      origStart,
      origEnd,
      origDate: block.date,
      moved: false,
    };
    suppressClickRef.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available in every browser.
    }
    if (event.pointerType === 'mouse') event.preventDefault();
  }

  function handleBlockPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = blockDragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (
      !current.moved &&
      Math.abs(event.clientX - current.startX) < 4 &&
      Math.abs(event.clientY - current.startY) < 4
    ) {
      return;
    }
    current.moved = true;
    const raw = minuteAtClientY(event.clientY);
    const duration = current.origEnd - current.origStart;
    let date = current.origDate;
    let start = current.origStart;
    let end = current.origEnd;
    if (current.mode === 'move') {
      start = clampMinutes(snapMinutes(raw - current.grabOffset), WEEK_START_MIN, WEEK_END_MIN - duration);
      end = start + duration;
      const nextDate = dateAtClientX(event.clientX);
      if (nextDate && days.includes(nextDate)) date = nextDate;
    } else if (current.mode === 'resize-top') {
      start = clampMinutes(snapMinutes(raw), WEEK_START_MIN, current.origEnd - SNAP_MIN);
    } else {
      end = clampMinutes(snapMinutes(raw), current.origStart + SNAP_MIN, WEEK_END_MIN);
    }
    if (date === current.origDate && start === current.origStart && end === current.origEnd) {
      setPreview(null);
      return;
    }
    setPreview({ block: current.block, date, startMin: start, endMin: end });
  }

  function finishBlockDrag(event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const current = blockDragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    blockDragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released.
    }
    const preview = blockPreviewRef.current;
    setPreview(null);
    if (cancelled || !current.moved || !preview) return;
    suppressClickRef.current = true;
    onChangeBlock(current.block, preview.date, preview.startMin, preview.endMin);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>, date: string) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('.wk-block')) return;
    onSelectBlock(null);
    const raw = minuteAt(event);
    const anchor = Math.max(WEEK_START_MIN, Math.min(WEEK_END_MIN - SNAP_MIN, Math.floor(raw / SNAP_MIN) * SNAP_MIN));
    dragRef.current = {
      date,
      pointerId: event.pointerId,
      anchor,
      startY: event.clientY,
      moved: false,
      pointerType: event.pointerType,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available in every browser.
    }
    if (event.pointerType === 'mouse') event.preventDefault();
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.pointerType === 'touch') return;
    if (!current.moved && Math.abs(event.clientY - current.startY) < 5) return;
    current.moved = true;
    const raw = minuteAt(event);
    const selected = selectionFromDrag(current.anchor, raw);
    setDrag({ date: current.date, startMin: selected.start, endMin: selected.end });
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released.
    }
    if (cancelled) return;
    if (!current.moved) {
      const start = Math.min(current.anchor, WEEK_END_MIN - 60);
      onCreateBlock(current.date, minutesToTime(start), minutesToTime(start + 60));
      return;
    }
    if (current.pointerType === 'touch') return;
    const raw = minuteAt(event);
    const selected = selectionFromDrag(current.anchor, raw);
    onCreateBlock(current.date, minutesToTime(selected.start), minutesToTime(selected.end));
  }

  return (
    <div className="wk-grid">
      <div className="wk-head">
        <div className="wk-corner" aria-hidden="true">
          <Clock size={12} />
          <span>Time</span>
        </div>
        {days.map((date) => {
          const isSelected = date === selectedDate;
          const isToday = date === today;
          return (
            <button
              key={date}
              type="button"
              className={`wk-day-head ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`}
              onClick={() => onSelectDate(date)}
              aria-pressed={isSelected}
              title={`Show ${formatLongDate(date)} on Overview`}
            >
              <span className="wk-day-name">{WEEKDAY_SHORT[weekdayOf(date)]}</span>
              <span className="wk-day-num">{dayOfMonth(date)}</span>
              {isToday && <span className="wk-day-today">Today</span>}
            </button>
          );
        })}
      </div>

      <div
        className="wk-body"
        ref={bodyRef}
        style={{ height: `${(WEEK_END_MIN - WEEK_START_MIN) / 60 * WK_HOUR_PX}px` }}
      >
        <div className="wk-times" aria-hidden="true">
          {hourLabels.map((hour) => {
            const offset = (hour - 6) * WK_HOUR_PX;
            const top = hour === 6 ? 8 : hour === 23 ? offset - 8 : offset;
            return (
              <span key={hour} className="wk-time-label" style={{ top: `${top}px` }}>
                {formatTime(`${pad2(hour)}:00`)}
              </span>
            );
          })}
        </div>

        {days.map((date) => {
          const dayBlocks = blocksByDate.get(date) ?? [];
          const isSelected = date === selectedDate;
          const isToday = date === today;
          return (
            <div
              key={date}
              className={`wk-col ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${
                drag?.date === date ? 'is-dragging' : ''
              }`}
              data-date={date}
              title="Click or drag down to add a time block"
              onPointerDown={(event) => handlePointerDown(event, date)}
              onPointerMove={handlePointerMove}
              onPointerUp={(event) => endDrag(event, false)}
              onPointerCancel={(event) => endDrag(event, true)}
            >
              {dayBlocks.map((block) => {
                const start = timeToMinutes(block.startTime);
                const end = timeToMinutes(block.endTime);
                const top = ((start - WEEK_START_MIN) / 60) * WK_HOUR_PX;
                const height = Math.max(22, ((end - start) / 60) * WK_HOUR_PX - 2);
                const isSelected = selectedBlockId === block.id;
                const isDraggingSource = blockPreview?.block.id === block.id;
                return (
                  <button
                    key={block.id}
                    type="button"
                    className={`wk-block ${isSelected ? 'is-selected' : ''} ${
                      isDraggingSource ? 'is-dragging-source' : ''
                    }`}
                    data-cat={block.category}
                    style={{ top: `${top + 1}px`, height: `${height}px` }}
                    aria-pressed={isSelected}
                    onPointerDown={(event) => handleBlockPointerDown(event, block)}
                    onPointerMove={handleBlockPointerMove}
                    onPointerUp={(event) => finishBlockDrag(event, false)}
                    onPointerCancel={(event) => finishBlockDrag(event, true)}
                    onClick={() => {
                      if (suppressClickRef.current) {
                        suppressClickRef.current = false;
                        return;
                      }
                      onSelectBlock(block.id);
                    }}
                    onDoubleClick={() => onOpenBlock(block)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        onOpenBlock(block);
                      }
                    }}
                    title={`${block.title} · ${CATEGORY_LABELS[block.category]} · ${formatTime(block.startTime)} – ${formatTime(
                      block.endTime
                    )}${block.notes ? ` · ${block.notes}` : ''}`}
                  >
                    <span className="wk-resize wk-resize-top" data-handle="top" aria-hidden="true" />
                    <span className="wk-block-title">{block.title}</span>
                    <span className="wk-block-meta">
                      {formatTime(block.startTime)} – {formatTime(block.endTime)}
                    </span>
                    <span className="wk-block-tag">{CATEGORY_LABELS[block.category]}</span>
                    <span className="wk-resize wk-resize-bottom" data-handle="bottom" aria-hidden="true" />
                  </button>
                );
              })}

              {blockPreview?.date === date && (
                <div
                  className="wk-block-preview"
                  data-cat={blockPreview.block.category}
                  aria-hidden="true"
                  style={{
                    top: `${((blockPreview.startMin - WEEK_START_MIN) / 60) * WK_HOUR_PX + 1}px`,
                    height: `${Math.max(22, ((blockPreview.endMin - blockPreview.startMin) / 60) * WK_HOUR_PX - 2)}px`,
                  }}
                >
                  <span className="wk-block-title">{blockPreview.block.title}</span>
                  <span className="wk-block-meta">
                    {formatTime(minutesToTime(blockPreview.startMin))} – {formatTime(minutesToTime(blockPreview.endMin))}
                  </span>
                </div>
              )}

              {drag?.date === date && (
                <div
                  className="wk-drag-ghost"
                  style={{
                    top: `${((drag.startMin - WEEK_START_MIN) / 60) * WK_HOUR_PX + 1}px`,
                    height: `${Math.max(22, ((drag.endMin - drag.startMin) / 60) * WK_HOUR_PX - 2)}px`,
                  }}
                >
                  <span>
                    {formatTime(minutesToTime(drag.startMin))} – {formatTime(minutesToTime(drag.endMin))}
                  </span>
                </div>
              )}

              {isToday && nowMin >= WEEK_START_MIN && nowMin <= WEEK_END_MIN && (
                <div
                  className="wk-now"
                  style={{ top: `${((nowMin - WEEK_START_MIN) / 60) * WK_HOUR_PX}px` }}
                  aria-hidden="true"
                >
                  <span className="wk-now-dot" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaskItem({
  task,
  index,
  showPriority,
  disabled,
  onToggle,
  onDelete,
  onMove,
}: {
  task: PlanningTask;
  index: number;
  showPriority: boolean;
  disabled: boolean;
  onToggle: (task: PlanningTask) => void;
  onDelete: (task: PlanningTask) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  return (
    <li className={`task-row ${task.done ? 'is-done' : ''}`}>
      {showPriority && <span className="task-priority">{index + 1}</span>}
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `Mark ${task.title} as not done` : `Mark ${task.title} as done`}
        className={`habit-check ${task.done ? 'is-checked' : ''}`}
        onClick={() => onToggle(task)}
        disabled={disabled}
      >
        <Check size={12} strokeWidth={3} aria-hidden="true" />
      </button>
      <span className="task-title" title={task.title}>
        {task.title}
      </span>
      {showPriority && (
        <span className="task-move-group">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => onMove(index, -1)}
            disabled={disabled || index === 0}
            aria-label={`Move ${task.title} up`}
            title="Higher priority"
          >
            <ArrowUp size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => onMove(index, 1)}
            disabled={disabled}
            aria-label={`Move ${task.title} down`}
            title="Lower priority"
          >
            <ArrowDown size={13} aria-hidden="true" />
          </button>
        </span>
      )}
      <button
        type="button"
        className="icon-btn icon-btn-sm task-delete"
        onClick={() => onDelete(task)}
        disabled={disabled}
        aria-label={`Delete task ${task.title}`}
        title="Delete task"
      >
        <Trash2 size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

export function PlanningPage({ day, selectedDate, onDayUpdate, onSelectDate }: PlanningPageProps) {
  const { notify } = useToast();
  const today = todayKey();

  const [view, setView] = useState<'week' | 'month'>('week');

  // Week state
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(selectedDate));
  const [weekBlocks, setWeekBlocks] = useState<PlanningBlock[]>([]);
  const [weekLoading, setWeekLoading] = useState(true);
  const [weekError, setWeekError] = useState<string | null>(null);
  const [weekRefresh, setWeekRefresh] = useState(0);
  const [selectedBlockId, setSelectedBlockId] = useState<number | null>(null);
  const [blockDraft, setBlockDraft] = useState<BlockDraft | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  // Month state
  const [monthCursor, setMonthCursor] = useState(() => startOfMonth(selectedDate));
  const [monthEvents, setMonthEvents] = useState<CalendarEvent[]>([]);
  const [monthLoading, setMonthLoading] = useState(false);
  const [monthError, setMonthError] = useState<string | null>(null);
  const [monthRefresh, setMonthRefresh] = useState(0);
  const [eventDraft, setEventDraft] = useState<EventDraft | null>(null);
  const [eventBusy, setEventBusy] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);

  // Tomorrow tasks state
  const tomorrowDate = addDaysKey(selectedDate, 1);
  const [tasks, setTasks] = useState<PlanningTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [taskRefresh, setTaskRefresh] = useState(0);
  const [taskBusy, setTaskBusy] = useState<string | null>(null);
  const [todayDraft, setTodayDraft] = useState('');
  const [tomorrowDraft, setTomorrowDraft] = useState('');

  // Scratchpad notes state (auto-saved per profile).
  const [noteText, setNoteText] = useState('');
  const [noteStatus, setNoteStatus] = useState<'loading' | 'idle' | 'dirty' | 'saving' | 'saved' | 'error'>('loading');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteSavedAt, setNoteSavedAt] = useState<string | null>(null);
  const noteTextRef = useRef('');
  const lastSavedNoteRef = useRef<string | null>(null);
  const noteTimerRef = useRef<number | null>(null);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => addDaysKey(weekStart, index)), [weekStart]);
  const weekEnd = weekDays[6];
  const blocksByDate = useMemo(() => {
    const map = new Map<string, PlanningBlock[]>();
    for (const block of weekBlocks) {
      const list = map.get(block.date) ?? [];
      list.push(block);
      map.set(block.date, list);
    }
    return map;
  }, [weekBlocks]);
  const weekMinutes = useMemo(() => weekBlocks.reduce((total, block) => total + blockMinutes(block), 0), [weekBlocks]);
  const weekRangeLabel = `${formatMonthDay(weekStart)} – ${formatMDY(weekEnd)}`;
  const weekIsCurrent = weekStart === startOfWeekMonday(today);

  const monthMeta = useMemo(() => {
    const offset = (weekdayOf(monthCursor) + 6) % 7;
    const totalDays = daysInMonth(monthCursor);
    const cellCount = Math.ceil((offset + totalDays) / 7) * 7;
    const gridStart = addDaysKey(monthCursor, -offset);
    const days = Array.from({ length: cellCount }, (_, index) => addDaysKey(gridStart, index));
    return { gridStart, gridEnd: days[days.length - 1], days, monthIndex: fromDateKey(monthCursor).getMonth() };
  }, [monthCursor]);
  const monthLabel = useMemo(
    () => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(fromDateKey(monthCursor)),
    [monthCursor]
  );
  const monthIsCurrent = monthCursor === startOfMonth(today);
  const monthEventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of monthEvents) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.kind === b.kind ? a.id - b.id : a.kind === 'deadline' ? -1 : 1));
    }
    return map;
  }, [monthEvents]);

  const todayTasks = useMemo(
    () => tasks.filter((task) => task.date === selectedDate).sort(compareTasks),
    [tasks, selectedDate]
  );
  const tomorrowTasks = useMemo(
    () => tasks.filter((task) => task.date === tomorrowDate).sort(compareTasks),
    [tasks, tomorrowDate]
  );
  const unfinishedToday = todayTasks.filter((task) => !task.done).length;

  // Fetch the displayed week of time blocks.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setWeekLoading(true);
    setWeekError(null);
    api<{ start: string; end: string; blocks: PlanningBlock[] }>(`/api/planning/week?start=${weekStart}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!cancelled) setWeekBlocks(response.blocks);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setWeekError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setWeekLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [weekStart, weekRefresh]);

  // Fetch calendar events for the displayed month grid.
  useEffect(() => {
    if (view !== 'month') return;
    const controller = new AbortController();
    let cancelled = false;
    setMonthLoading(true);
    setMonthError(null);
    api<{ events: CalendarEvent[] }>(`/api/calendar?start=${monthMeta.gridStart}&end=${monthMeta.gridEnd}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!cancelled) setMonthEvents(response.events);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setMonthError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setMonthLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [view, monthMeta.gridStart, monthMeta.gridEnd, monthRefresh]);

  // Fetch today's and tomorrow's task lists.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setTasksLoading(true);
    setTasksError(null);
    api<{ tasks: PlanningTask[] }>(`/api/tasks?from=${selectedDate}&to=${tomorrowDate}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!cancelled) setTasks(response.tasks.slice().sort(compareTasks));
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setTasksError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setTasksLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedDate, tomorrowDate, taskRefresh]);

  // Load this profile's scratchpad once.
  useEffect(() => {
    let cancelled = false;
    api<{ content: string; updatedAt: string | null }>('/api/planning/notes')
      .then((response) => {
        if (cancelled) return;
        noteTextRef.current = response.content;
        lastSavedNoteRef.current = response.content;
        setNoteText(response.content);
        setNoteSavedAt(response.updatedAt);
        setNoteStatus(response.content ? 'saved' : 'idle');
      })
      .catch((error) => {
        if (cancelled) return;
        setNoteError(errorMessage(error));
        setNoteStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    },
    []
  );

  function goWeek(delta: number) {
    const next = addDaysKey(weekStart, delta * 7);
    setWeekBlocks([]);
    setWeekError(null);
    setWeekStart(next);
  }

  function goThisWeek() {
    const start = startOfWeekMonday(today);
    if (start !== weekStart) {
      setWeekBlocks([]);
      setWeekError(null);
      setWeekStart(start);
    }
    if (selectedDate !== today) onSelectDate(today);
  }

  function goMonth(delta: number) {
    const next = addMonths(monthCursor, delta);
    setMonthEvents([]);
    setMonthError(null);
    setMonthCursor(next);
    setEventDraft(null);
  }

  function goThisMonth() {
    const start = startOfMonth(today);
    if (start !== monthCursor) {
      setMonthEvents([]);
      setMonthError(null);
      setMonthCursor(start);
    }
    if (selectedDate !== today) onSelectDate(today);
  }

  /* ------------------------------ Block editor ----------------------------- */

  function openCreateBlock(date: string, startTime = '09:00', endTime = '10:00') {
    setBlockError(null);
    setBlockDraft({ id: null, date, title: '', startTime, endTime, category: 'deep', notes: '' });
  }

  function openEditBlock(block: PlanningBlock) {
    setBlockError(null);
    setBlockDraft({
      id: block.id,
      date: block.date,
      title: block.title,
      startTime: block.startTime,
      endTime: block.endTime,
      category: block.category,
      notes: block.notes,
    });
  }

  function patchBlock(patch: Partial<BlockDraft>) {
    setBlockDraft((current) => (current ? { ...current, ...patch } : current));
    if (blockError) setBlockError(null);
  }

  function handleBlockStartChange(nextStart: string) {
    setBlockDraft((current) => {
      if (!current) return current;
      let nextEnd = current.endTime;
      if (nextStart && nextEnd && timeToMinutes(nextEnd) <= timeToMinutes(nextStart)) {
        nextEnd = minutesToTime(Math.min(WEEK_END_MIN, timeToMinutes(nextStart) + 60));
      }
      return { ...current, startTime: nextStart, endTime: nextEnd };
    });
    if (blockError) setBlockError(null);
  }

  async function handleBlockSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blockDraft || blockBusy) return;
    const title = blockDraft.title.trim();
    if (!title) {
      setBlockError('Give the block a short title.');
      return;
    }
    if (!blockDraft.startTime || !blockDraft.endTime) {
      setBlockError('Set a start and end time.');
      return;
    }
    const start = timeToMinutes(blockDraft.startTime);
    const end = timeToMinutes(blockDraft.endTime);
    if (end <= start) {
      setBlockError('End time must be after start time.');
      return;
    }
    if (start < WEEK_START_MIN || end > WEEK_END_MIN) {
      setBlockError('Keep blocks between 06:00 and 23:00.');
      return;
    }
    setBlockBusy(true);
    setBlockError(null);
    try {
      const payload = {
        date: blockDraft.date,
        title,
        startTime: blockDraft.startTime,
        endTime: blockDraft.endTime,
        category: blockDraft.category,
        notes: blockDraft.notes.trim(),
      };
      const response =
        blockDraft.id === null
          ? await api<DayResponse>('/api/planning', { method: 'POST', body: payload })
          : await api<DayResponse>(`/api/planning/${blockDraft.id}`, { method: 'PUT', body: payload });
      if (response.day.date === day.date) onDayUpdate(response.day);
      setWeekRefresh((value) => value + 1);
      setBlockDraft(null);
      notify(blockDraft.id === null ? 'Time block added.' : 'Time block updated.', 'success');
    } catch (error) {
      setBlockError(errorMessage(error));
    } finally {
      setBlockBusy(false);
    }
  }

  async function handleBlockDelete() {
    if (!blockDraft || blockDraft.id === null || blockBusy) return;
    setBlockBusy(true);
    setBlockError(null);
    try {
      const response = await api<DayResponse>(
        `/api/planning/${blockDraft.id}?date=${encodeURIComponent(blockDraft.date)}`,
        { method: 'DELETE' }
      );
      if (response.day.date === day.date) onDayUpdate(response.day);
      setWeekRefresh((value) => value + 1);
      if (selectedBlockId === blockDraft.id) setSelectedBlockId(null);
      setBlockDraft(null);
      notify('Time block deleted.', 'default');
    } catch (error) {
      setBlockError(errorMessage(error));
    } finally {
      setBlockBusy(false);
    }
  }

  function handleBlockChange(block: PlanningBlock, date: string, startMin: number, endMin: number) {
    const startTime = minutesToTime(startMin);
    const endTime = minutesToTime(endMin);
    if (block.date === date && block.startTime === startTime && block.endTime === endTime) return;
    const previous = weekBlocks;
    const movedFromSelected = block.date === day.date && date !== block.date;
    setWeekBlocks((current) =>
      current.map((entry) => (entry.id === block.id ? { ...entry, date, startTime, endTime } : entry))
    );
    void (async () => {
      try {
        const response = await api<DayResponse>(`/api/planning/${block.id}`, {
          method: 'PUT',
          body: {
            date,
            title: block.title,
            startTime,
            endTime,
            category: block.category,
            notes: block.notes,
          },
        });
        if (response.day.date === day.date) {
          onDayUpdate(response.day);
        } else if (movedFromSelected) {
          const refreshed = await api<DayResponse>(`/api/day/${day.date}`);
          onDayUpdate(refreshed.day);
        }
      } catch (error) {
        setWeekBlocks(previous);
        notify(errorMessage(error), 'error');
      }
    })();
  }

  async function deleteBlockById(block: PlanningBlock) {
    if (blockDraft !== null) return;
    setSelectedBlockId(null);
    setWeekBlocks((current) => current.filter((entry) => entry.id !== block.id));
    try {
      const response = await api<DayResponse>(
        `/api/planning/${block.id}?date=${encodeURIComponent(block.date)}`,
        { method: 'DELETE' }
      );
      if (response.day.date === day.date) onDayUpdate(response.day);
      notify('Time block deleted.', 'default');
    } catch (error) {
      notify(errorMessage(error), 'error');
      setWeekRefresh((value) => value + 1);
    }
  }

  // Backspace or Delete removes the selected time block.
  useEffect(() => {
    if (view !== 'week' || selectedBlockId === null) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') return;
      if (event.defaultPrevented) return;
      if (blockDraft !== null || eventDraft !== null) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
        if ((tag === 'BUTTON' || tag === 'A') && !target.classList.contains('wk-block')) return;
      }
      const block = weekBlocks.find((entry) => entry.id === selectedBlockId);
      if (!block) return;
      event.preventDefault();
      void deleteBlockById(block);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selectedBlockId, weekBlocks, blockDraft, eventDraft, day.date]);

  // Drop the selection when its block leaves the loaded week.
  useEffect(() => {
    if (selectedBlockId !== null && !weekBlocks.some((block) => block.id === selectedBlockId)) {
      setSelectedBlockId(null);
    }
  }, [selectedBlockId, weekBlocks]);

  /* ----------------------------- Event editor ------------------------------ */

  function openCreateEvent(date: string) {
    setEventError(null);
    setEventDraft({ id: null, date, title: '', kind: 'event' });
  }

  function openEditEvent(event: CalendarEvent) {
    setEventError(null);
    setEventDraft({ id: event.id, date: event.date, title: event.title, kind: event.kind });
  }

  function patchEvent(patch: Partial<EventDraft>) {
    setEventDraft((current) => (current ? { ...current, ...patch } : current));
    if (eventError) setEventError(null);
  }

  async function handleEventSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eventDraft || eventBusy) return;
    const title = eventDraft.title.trim();
    if (!title) {
      setEventError('Give the event a short title.');
      return;
    }
    if (!eventDraft.date) {
      setEventError('Choose a date.');
      return;
    }
    setEventBusy(true);
    setEventError(null);
    try {
      const payload = { date: eventDraft.date, title, kind: eventDraft.kind };
      if (eventDraft.id === null) {
        await api<{ event: CalendarEvent }>('/api/calendar', { method: 'POST', body: payload });
      } else {
        await api<{ event: CalendarEvent }>(`/api/calendar/${eventDraft.id}`, { method: 'PUT', body: payload });
      }
      setMonthRefresh((value) => value + 1);
      setEventDraft(null);
      notify(eventDraft.id === null ? 'Added to the calendar.' : 'Calendar entry updated.', 'success');
    } catch (error) {
      setEventError(errorMessage(error));
    } finally {
      setEventBusy(false);
    }
  }

  async function handleEventDelete() {
    if (!eventDraft || eventDraft.id === null || eventBusy) return;
    setEventBusy(true);
    setEventError(null);
    try {
      await api<{ ok: boolean }>(`/api/calendar/${eventDraft.id}`, { method: 'DELETE' });
      setMonthRefresh((value) => value + 1);
      setEventDraft(null);
      notify('Calendar entry deleted.', 'default');
    } catch (error) {
      setEventError(errorMessage(error));
    } finally {
      setEventBusy(false);
    }
  }

  /* ------------------------------ Scratchpad ------------------------------- */

  async function flushNotes() {
    if (noteTimerRef.current !== null) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    const text = noteTextRef.current;
    if (lastSavedNoteRef.current === null || text === lastSavedNoteRef.current) return;
    setNoteStatus('saving');
    setNoteError(null);
    try {
      const response = await api<{ content: string; updatedAt: string }>('/api/planning/notes', {
        method: 'PUT',
        body: { content: text },
      });
      lastSavedNoteRef.current = text;
      setNoteSavedAt(response.updatedAt);
      if (noteTextRef.current === text) {
        setNoteStatus('saved');
      } else {
        // More text arrived while saving: keep the indicator busy and save again.
        setNoteStatus('dirty');
        noteTimerRef.current = window.setTimeout(() => void flushNotes(), 500);
      }
    } catch (error) {
      setNoteError(errorMessage(error));
      setNoteStatus('error');
    }
  }

  function handleNoteChange(value: string) {
    noteTextRef.current = value;
    setNoteText(value);
    if (lastSavedNoteRef.current === null) return;
    if (value === lastSavedNoteRef.current) {
      setNoteStatus('saved');
      return;
    }
    setNoteStatus('dirty');
    setNoteError(null);
    if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => void flushNotes(), 700);
  }

  const noteStatusLabel =
    noteStatus === 'saving' || noteStatus === 'dirty'
      ? 'Saving…'
      : noteStatus === 'saved'
        ? 'Saved'
        : noteStatus === 'error'
          ? 'Not saved'
          : noteStatus === 'loading'
            ? 'Loading…'
            : 'Auto-saves';

  /* -------------------------------- Tasks ---------------------------------- */

  function replaceTasksForDate(date: string, nextForDate: PlanningTask[]) {
    setTasks((current) =>
      [...current.filter((task) => task.date !== date), ...nextForDate].sort(compareTasks)
    );
  }

  async function addTask(date: string, title: string, clearDraft: (value: string) => void, key: string) {
    const clean = title.trim();
    if (!clean || taskBusy !== null) return;
    setTaskBusy(key);
    try {
      const response = await api<{ task: PlanningTask }>('/api/tasks', {
        method: 'POST',
        body: { date, title: clean },
      });
      setTasks((current) => [...current, response.task].sort(compareTasks));
      clearDraft('');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setTaskBusy(null);
    }
  }

  async function toggleTask(task: PlanningTask) {
    if (taskBusy !== null) return;
    setTaskBusy(`toggle-${task.id}`);
    try {
      const response = await api<{ task: PlanningTask }>(`/api/tasks/${task.id}`, {
        method: 'PUT',
        body: { done: !task.done },
      });
      setTasks((current) => current.map((entry) => (entry.id === task.id ? response.task : entry)).sort(compareTasks));
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setTaskBusy(null);
    }
  }

  async function deleteTask(task: PlanningTask) {
    if (taskBusy !== null) return;
    setTaskBusy(`delete-${task.id}`);
    try {
      await api<{ ok: boolean }>(`/api/tasks/${task.id}`, { method: 'DELETE' });
      setTasks((current) => current.filter((entry) => entry.id !== task.id));
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setTaskBusy(null);
    }
  }

  async function moveTomorrowTask(index: number, direction: -1 | 1) {
    if (taskBusy !== null) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= tomorrowTasks.length) return;
    const ordered = [...tomorrowTasks];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(targetIndex, 0, moved);
    const optimistic = ordered.map((task, position) => ({ ...task, position }));
    replaceTasksForDate(tomorrowDate, optimistic);
    setTaskBusy(`move-${moved.id}`);
    try {
      const response = await api<{ date: string; tasks: PlanningTask[] }>('/api/tasks/reorder', {
        method: 'PUT',
        body: { date: tomorrowDate, ids: ordered.map((task) => task.id) },
      });
      replaceTasksForDate(tomorrowDate, response.tasks);
    } catch (error) {
      notify(errorMessage(error), 'error');
      setTaskRefresh((value) => value + 1);
    } finally {
      setTaskBusy(null);
    }
  }

  async function carryForward() {
    if (taskBusy !== null || unfinishedToday === 0) return;
    setTaskBusy('carry');
    try {
      const response = await api<{ added: number; skipped: number; tasks: PlanningTask[] }>('/api/tasks/carry', {
        method: 'POST',
        body: { fromDate: selectedDate, toDate: tomorrowDate },
      });
      setTasks(response.tasks.slice().sort(compareTasks));
      if (response.added > 0) {
        notify(
          `${response.added} unfinished ${response.added === 1 ? 'task' : 'tasks'} carried to tomorrow.`,
          'success'
        );
      } else {
        notify('Those unfinished tasks are already on tomorrow’s list.', 'default');
      }
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setTaskBusy(null);
    }
  }

  const tomorrowForEvent = selectedDate.slice(0, 7) === monthCursor.slice(0, 7) ? selectedDate : monthCursor;

  return (
    <div className="page planning-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{formatMediumDate(selectedDate)}</p>
          <h1 className="page-title">Plan your week.</h1>
          <p className="page-subtitle">
            Block your hours on a weekly grid, keep events and deadlines on the month, and set tomorrow&apos;s top
            tasks.
          </p>
        </div>
        <div className="planner-head-right">
          <div className="segmented planner-view-toggle" role="group" aria-label="Calendar view">
            <button
              type="button"
              className={view === 'week' ? 'is-active' : ''}
              aria-pressed={view === 'week'}
              onClick={() => setView('week')}
            >
              <CalendarRange size={14} aria-hidden="true" />
              Week
            </button>
            <button
              type="button"
              className={view === 'month' ? 'is-active' : ''}
              aria-pressed={view === 'month'}
              onClick={() => {
                setView('month');
                setSelectedBlockId(null);
              }}
            >
              <CalendarDays size={14} aria-hidden="true" />
              Month
            </button>
          </div>
          <div className="page-stats">
            <div className="page-stat">
              <span className="page-stat-value">{weekBlocks.length}</span>
              <span className="page-stat-label">blocks this week</span>
            </div>
            <div className="page-stat">
              <span className="page-stat-value">{formatDuration(weekMinutes)}</span>
              <span className="page-stat-label">planned</span>
            </div>
            <div className="page-stat">
              <span className="page-stat-value">{tomorrowTasks.length}</span>
              <span className="page-stat-label">tomorrow tasks</span>
            </div>
          </div>
        </div>
      </div>

      <section className="card planner-card" aria-labelledby="planner-title">
        {view === 'week' ? (
          <>
            <div className="planner-toolbar">
              <div className="planner-toolbar-title">
                <h2 id="planner-title" className="card-title">
                  Weekly timetable
                </h2>
                <p className="card-sub">
                  Click or drag down a day to add a block. Blocks on {formatMediumDate(selectedDate)} sync to Overview.
                </p>
              </div>
              <div className="planner-nav">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => goWeek(-1)}
                  aria-label="Previous week"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  Previous week
                </button>
                <span className="planner-range">
                  {weekRangeLabel}
                  {weekLoading && weekBlocks.length > 0 && (
                    <Loader2 size={12} className="spin" aria-hidden="true" />
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => goWeek(1)}
                  aria-label="Next week"
                >
                  Next week
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
                {!weekIsCurrent && (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={goThisWeek}>
                    This week
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => openCreateBlock(selectedDate)}
                >
                  <Plus size={14} aria-hidden="true" />
                  Add block
                </button>
              </div>
            </div>

            <div className="wk-legend" aria-label="Block categories">
              {PLANNING_CATEGORIES.map((category) => (
                <span key={category.key} className="wk-legend-item" data-cat={category.key}>
                  <span className="wk-legend-dot" aria-hidden="true" />
                  {category.label}
                </span>
              ))}
            </div>

            {weekError ? (
              <div className="planner-state is-error" role="alert">
                <p>{weekError}</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setWeekRefresh((value) => value + 1)}
                >
                  <RotateCw size={14} aria-hidden="true" />
                  Try again
                </button>
              </div>
            ) : weekLoading && weekBlocks.length === 0 ? (
              <div className="planner-state" role="status">
                <Loader2 size={18} className="spin" aria-hidden="true" />
                <span>Loading week…</span>
              </div>
            ) : (
              <>
                <div className="wk-scroll">
                  <div className="wk-inner">
                    <WeekTimetable
                      days={weekDays}
                      blocksByDate={blocksByDate}
                      selectedDate={selectedDate}
                      selectedBlockId={selectedBlockId}
                      today={today}
                      onSelectBlock={setSelectedBlockId}
                      onOpenBlock={openEditBlock}
                      onCreateBlock={openCreateBlock}
                      onChangeBlock={handleBlockChange}
                      onSelectDate={onSelectDate}
                    />
                  </div>
                </div>
                <p className="planner-hint">
                  Click a block to select it. Drag it to move, drag its top or bottom edge to resize, or press Delete to
                  remove it. Double-click to edit. Drag down an empty column to add a block.
                </p>
              </>
            )}
          </>
        ) : (
          <>
            <div className="planner-toolbar">
              <div className="planner-toolbar-title">
                <h2 id="planner-title" className="card-title">
                  Month calendar
                </h2>
                <p className="card-sub">Events and deadlines show as titles inside each day. Click any day to add one.</p>
              </div>
              <div className="planner-nav">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => goMonth(-1)}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  Previous month
                </button>
                <span className="planner-range">
                  {monthLabel}
                  {monthLoading && (
                    <Loader2 size={12} className="spin" aria-hidden="true" />
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => goMonth(1)}
                  aria-label="Next month"
                >
                  Next month
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
                {!monthIsCurrent && (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={goThisMonth}>
                    This month
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => openCreateEvent(tomorrowForEvent)}
                >
                  <Plus size={14} aria-hidden="true" />
                  Add event
                </button>
              </div>
            </div>

            <div className="month-legend" aria-label="Calendar entry types">
              <span className="month-legend-item is-event">
                <span className="month-legend-dot" aria-hidden="true" />
                Event
              </span>
              <span className="month-legend-item is-deadline">
                <Flag size={11} aria-hidden="true" />
                Deadline
              </span>
            </div>

            {monthError && (
              <div className="planner-inline-error" role="alert">
                <span>{monthError}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setMonthRefresh((value) => value + 1)}
                >
                  <RotateCw size={14} aria-hidden="true" />
                  Try again
                </button>
              </div>
            )}

            <div className="month-scroll">
              <div className="month-grid">
                {MONTH_WEEKDAYS.map((label) => (
                  <div key={label} className="month-weekday">
                    {label}
                  </div>
                ))}
                {monthMeta.days.map((date) => {
                  const cellDate = fromDateKey(date);
                  const inMonth =
                    cellDate.getMonth() === monthMeta.monthIndex && cellDate.getFullYear() === fromDateKey(monthCursor).getFullYear();
                  const dayEvents = monthEventsByDate.get(date) ?? [];
                  const isSelected = date === selectedDate;
                  const isTodayCell = date === today;
                  return (
                    <div
                      key={date}
                      className={`month-cell ${inMonth ? '' : 'is-outside'} ${isSelected ? 'is-selected' : ''} ${
                        isTodayCell ? 'is-today' : ''
                      }`}
                      data-date={date}
                      onClick={() => openCreateEvent(date)}
                    >
                      <div className="month-cell-head">
                        <span className="month-daynum">{dayOfMonth(date)}</span>
                        {isTodayCell && <span className="month-today-tag">Today</span>}
                        <button
                          type="button"
                          className="month-add-btn"
                          aria-label={`Add event on ${formatMonthDay(date)}`}
                          title="Add event or deadline"
                          onClick={(event) => {
                            event.stopPropagation();
                            openCreateEvent(date);
                          }}
                        >
                          <Plus size={13} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="month-events">
                        {dayEvents.map((calendarEvent) => (
                          <button
                            key={calendarEvent.id}
                            type="button"
                            className={`month-event is-${calendarEvent.kind}`}
                            title={`${calendarEvent.title} · ${calendarEvent.kind === 'deadline' ? 'Deadline' : 'Event'}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              openEditEvent(calendarEvent);
                            }}
                          >
                            {calendarEvent.kind === 'deadline' && <Flag size={10} aria-hidden="true" />}
                            <span className="month-event-title">{calendarEvent.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="planner-hint">Titles stay visible in the day boxes. Click a title to edit it or change its type.</p>
          </>
        )}
      </section>

      <section className="card scratchpad-card" aria-labelledby="scratchpad-title">
        <div className="card-head">
          <div className="card-title-wrap">
            <span className="card-icon" aria-hidden="true">
              <StickyNote size={17} />
            </span>
            <div>
              <h2 id="scratchpad-title" className="card-title">
                Scratchpad
              </h2>
              <p className="card-sub">Quick notes, brain-dumps and reminders. Every change saves to your profile.</p>
            </div>
          </div>
          <span className="scratchpad-status" data-state={noteStatus} role="status" aria-live="polite">
            {noteStatus === 'saving' || noteStatus === 'dirty' || noteStatus === 'loading' ? (
              <Loader2 size={12} className="spin" aria-hidden="true" />
            ) : noteStatus === 'saved' ? (
              <Check size={12} aria-hidden="true" />
            ) : null}
            {noteStatusLabel}
            {noteStatus === 'saved' && noteSavedAt ? (
              <span className="scratchpad-time">
                {new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(noteSavedAt))}
              </span>
            ) : null}
          </span>
        </div>
        {noteStatus === 'loading' ? (
          <div className="scratchpad-loading" role="status">
            <Loader2 size={15} className="spin" aria-hidden="true" />
            Loading your notes…
          </div>
        ) : (
          <textarea
            className="scratchpad-input"
            value={noteText}
            onChange={(event) => handleNoteChange(event.target.value)}
            onBlur={() => void flushNotes()}
            placeholder="Brain-dump here… ideas, reminders, anything you want to remember."
            aria-label="Scratchpad notes"
            maxLength={20000}
            rows={6}
          />
        )}
        {noteStatus === 'error' && noteError && (
          <div className="scratchpad-error" role="alert">
            <span>{noteError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void flushNotes()}>
              <RotateCw size={13} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}
      </section>

      <section className="card tomorrow-card" aria-labelledby="tomorrow-title">
        <div className="card-head">
          <div className="card-title-wrap">
            <span className="card-icon" aria-hidden="true">
              <ListChecks size={17} />
            </span>
            <div>
              <h2 id="tomorrow-title" className="card-title">
                Tomorrow plan
              </h2>
              <p className="card-sub">
                Top tasks for {formatLongDate(tomorrowDate)}. Put the most important one first.
              </p>
            </div>
          </div>
          {tomorrowTasks.length > 0 && (
            <span className="count-pill">
              {tomorrowTasks.length} {tomorrowTasks.length === 1 ? 'task' : 'tasks'}
            </span>
          )}
        </div>

        {tasksError && (
          <div className="planner-inline-error" role="alert">
            <span>{tasksError}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setTaskRefresh((value) => value + 1)}
            >
              <RotateCw size={14} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        <div className="tomorrow-grid">
          <div className="task-panel">
            <div className="task-panel-head">
              <div>
                <h3 className="task-panel-title">Today</h3>
                <p className="task-panel-date">{formatMediumDate(selectedDate)}</p>
              </div>
              <span className="task-count">
                {todayTasks.filter((task) => task.done).length}/{todayTasks.length} done
              </span>
            </div>
            <form
              className="task-add-form"
              onSubmit={(event) => {
                event.preventDefault();
                void addTask(selectedDate, todayDraft, setTodayDraft, 'add-today');
              }}
              noValidate
            >
              <label className="task-add-field">
                <Plus size={14} aria-hidden="true" />
                <input
                  type="text"
                  value={todayDraft}
                  onChange={(event) => setTodayDraft(event.target.value)}
                  placeholder="Add a task for today"
                  aria-label="New task for today"
                  maxLength={100}
                  disabled={taskBusy === 'add-today'}
                />
              </label>
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={taskBusy !== null || !todayDraft.trim()}
              >
                Add
              </button>
            </form>
            {tasksLoading ? (
              <p className="task-empty">
                <Loader2 size={14} className="spin" aria-hidden="true" /> Loading tasks…
              </p>
            ) : todayTasks.length === 0 ? (
              <p className="task-empty">No tasks for today yet.</p>
            ) : (
              <ul className="task-list">
                {todayTasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    index={0}
                    showPriority={false}
                    disabled={taskBusy !== null}
                    onToggle={(entry) => void toggleTask(entry)}
                    onDelete={(entry) => void deleteTask(entry)}
                    onMove={() => undefined}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="task-panel task-panel-tomorrow">
            <div className="task-panel-head">
              <div>
                <h3 className="task-panel-title">Tomorrow</h3>
                <p className="task-panel-date">{formatLongDate(tomorrowDate)}</p>
              </div>
              <span className="task-count">
                {tomorrowTasks.length} {tomorrowTasks.length === 1 ? 'priority' : 'priorities'}
              </span>
            </div>
            <form
              className="task-add-form"
              onSubmit={(event) => {
                event.preventDefault();
                void addTask(tomorrowDate, tomorrowDraft, setTomorrowDraft, 'add-tomorrow');
              }}
              noValidate
            >
              <label className="task-add-field">
                <Plus size={14} aria-hidden="true" />
                <input
                  type="text"
                  value={tomorrowDraft}
                  onChange={(event) => setTomorrowDraft(event.target.value)}
                  placeholder="Add a top task for tomorrow"
                  aria-label="New task for tomorrow"
                  maxLength={100}
                  disabled={taskBusy === 'add-tomorrow'}
                />
              </label>
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={taskBusy !== null || !tomorrowDraft.trim()}
              >
                Add
              </button>
            </form>
            {tasksLoading ? (
              <p className="task-empty">
                <Loader2 size={14} className="spin" aria-hidden="true" /> Loading tasks…
              </p>
            ) : tomorrowTasks.length === 0 ? (
              <p className="task-empty">No top tasks yet. Add one or two things that would make tomorrow feel good.</p>
            ) : (
              <ol className="task-list task-list-priority">
                {tomorrowTasks.map((task, index) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    index={index}
                    showPriority
                    disabled={taskBusy !== null}
                    onToggle={(entry) => void toggleTask(entry)}
                    onDelete={(entry) => void deleteTask(entry)}
                    onMove={(fromIndex, direction) => void moveTomorrowTask(fromIndex, direction)}
                  />
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="tomorrow-foot">
          <p className="tomorrow-foot-text">
            {unfinishedToday > 0
              ? `${unfinishedToday} unfinished ${unfinishedToday === 1 ? 'task' : 'tasks'} on today’s list. Carry them forward without retyping.`
              : 'No unfinished tasks on today’s list. Tick off today’s work or add tomorrow’s top tasks.'}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void carryForward()}
            disabled={taskBusy !== null || unfinishedToday === 0 || tasksLoading}
          >
            {taskBusy === 'carry' ? (
              <Loader2 size={14} className="spin" aria-hidden="true" />
            ) : (
              <ArrowRight size={14} aria-hidden="true" />
            )}
            Carry unfinished forward
          </button>
        </div>
      </section>

      <Modal
        open={blockDraft !== null}
        title={blockDraft?.id !== null && blockDraft !== null ? 'Edit time block' : 'Add time block'}
        description={
          blockDraft
            ? `${formatLongDate(blockDraft.date)} · blocks can run from 06:00 to 23:00.`
            : undefined
        }
        onClose={() => {
          if (!blockBusy) setBlockDraft(null);
        }}
        size="md"
      >
        {blockDraft && (
          <form className="form-stack block-form" onSubmit={handleBlockSubmit} noValidate>
            <label className="field">
              <span className="field-label">Title</span>
              <span className="input-wrap">
                <input
                  type="text"
                  value={blockDraft.title}
                  onChange={(event) => patchBlock({ title: event.target.value })}
                  placeholder="e.g. Deep work on project brief"
                  maxLength={80}
                  disabled={blockBusy}
                  autoFocus
                />
              </span>
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Starts</span>
                <span className="input-wrap">
                  <input
                    type="time"
                    value={blockDraft.startTime}
                    min="06:00"
                    max="22:45"
                    step={900}
                    onChange={(event) => handleBlockStartChange(event.target.value)}
                    disabled={blockBusy}
                  />
                </span>
              </label>
              <label className="field">
                <span className="field-label">Ends</span>
                <span className="input-wrap">
                  <input
                    type="time"
                    value={blockDraft.endTime}
                    min="06:15"
                    max="23:00"
                    step={900}
                    onChange={(event) => patchBlock({ endTime: event.target.value })}
                    disabled={blockBusy}
                  />
                </span>
              </label>
            </div>
            <div className="field">
              <span className="field-label">Category</span>
              <div className="category-grid" role="group" aria-label="Block category">
                {PLANNING_CATEGORIES.map((category) => (
                  <button
                    key={category.key}
                    type="button"
                    className={`category-chip ${blockDraft.category === category.key ? 'is-active' : ''}`}
                    data-cat={category.key}
                    aria-pressed={blockDraft.category === category.key}
                    onClick={() => patchBlock({ category: category.key })}
                    disabled={blockBusy}
                  >
                    <span className="category-dot" aria-hidden="true" />
                    {category.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span className="field-label">
                Notes <span className="field-optional">optional</span>
              </span>
              <span className="input-wrap input-wrap-textarea">
                <textarea
                  value={blockDraft.notes}
                  onChange={(event) => patchBlock({ notes: event.target.value })}
                  placeholder="A small reminder or outcome for this block…"
                  rows={2}
                  maxLength={300}
                  disabled={blockBusy}
                />
              </span>
            </label>
            {blockError && (
              <div className="form-error" role="alert">
                {blockError}
              </div>
            )}
            <div className="modal-actions">
              <div>
                {blockDraft.id !== null && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-danger-text"
                    onClick={() => void handleBlockDelete()}
                    disabled={blockBusy}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>
                )}
              </div>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setBlockDraft(null)}
                  disabled={blockBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={blockBusy}>
                  {blockBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  {blockDraft.id === null ? 'Add block' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={eventDraft !== null}
        title={eventDraft?.id !== null && eventDraft !== null ? 'Edit calendar entry' : 'Add to calendar'}
        description="Events and deadlines appear as titles inside the day boxes."
        onClose={() => {
          if (!eventBusy) setEventDraft(null);
        }}
      >
        {eventDraft && (
          <form className="form-stack" onSubmit={handleEventSubmit} noValidate>
            <label className="field">
              <span className="field-label">Title</span>
              <span className="input-wrap">
                <input
                  type="text"
                  value={eventDraft.title}
                  onChange={(event) => patchEvent({ title: event.target.value })}
                  placeholder="e.g. Essay due, Dentist, Project review"
                  maxLength={100}
                  disabled={eventBusy}
                  autoFocus
                />
              </span>
            </label>
            <label className="field">
              <span className="field-label">Date</span>
              <span className="input-wrap">
                <input
                  type="date"
                  value={eventDraft.date}
                  onChange={(event) => patchEvent({ date: event.target.value })}
                  disabled={eventBusy}
                />
              </span>
            </label>
            <div className="field">
              <span className="field-label">Type</span>
              <div className="segmented" role="group" aria-label="Entry type">
                <button
                  type="button"
                  className={eventDraft.kind === 'event' ? 'is-active' : ''}
                  aria-pressed={eventDraft.kind === 'event'}
                  onClick={() => patchEvent({ kind: 'event' })}
                  disabled={eventBusy}
                >
                  Event
                </button>
                <button
                  type="button"
                  className={eventDraft.kind === 'deadline' ? 'is-active' : ''}
                  aria-pressed={eventDraft.kind === 'deadline'}
                  onClick={() => patchEvent({ kind: 'deadline' })}
                  disabled={eventBusy}
                >
                  Deadline
                </button>
              </div>
            </div>
            {eventError && (
              <div className="form-error" role="alert">
                {eventError}
              </div>
            )}
            <div className="modal-actions">
              <div>
                {eventDraft.id !== null && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-danger-text"
                    onClick={() => void handleEventDelete()}
                    disabled={eventBusy}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>
                )}
              </div>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEventDraft(null)}
                  disabled={eventBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={eventBusy}>
                  {eventBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  {eventDraft.id === null ? 'Add entry' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
