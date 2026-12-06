import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  HABIT_ICONS,
  HABIT_ICON_NAMES,
  createHabit,
  dayKey,
  deleteHabit,
  listHabits,
  recentDays,
  setCheck,
  streakFor,
  updateHabit,
  type Habit,
  type HabitDraft,
} from '../lib/habits'
import { HABIT_ORDER_KEY, applyHabitOrder, moveHabitId, parseSavedHabitOrder } from '../lib/habitOrder'
import HabitDetail from '../components/HabitDetail'
import { CheckIcon, HabitIcon } from '../components/HabitIcons'
import '../habits.css'

// Rows only slide up and down while being dragged
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })

function loadHabitOrder(): string[] {
  try {
    return parseSavedHabitOrder(localStorage.getItem(HABIT_ORDER_KEY))
  } catch {
    return []
  }
}

function saveHabitOrder(order: string[]) {
  try {
    localStorage.setItem(HABIT_ORDER_KEY, JSON.stringify(order))
  } catch {
    // storage is unavailable, so the order just won't be remembered
  }
}

// Other rows glide into place; with reduced motion they jump
function slideTiming() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return { duration: 0, easing: 'linear' }
  }
  return { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
}

// One habit row that can be dragged by its handle only
function SortableRow({ id, className, handleLabel, children }: {
  id: string
  className: string
  handleLabel: string
  children: ReactNode
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    transition: slideTiming(),
  })
  let rowClass = className + ' habit-row-sortable'
  if (isDragging) {
    rowClass = rowClass + ' habit-row-dragging'
  }
  return (
    <li ref={setNodeRef} className={rowClass} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="habit-handle"
        aria-label={handleLabel}
        {...attributes}
        {...listeners}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="5.5" cy="3.5" r="1.1" />
          <circle cx="10.5" cy="3.5" r="1.1" />
          <circle cx="5.5" cy="8" r="1.1" />
          <circle cx="10.5" cy="8" r="1.1" />
          <circle cx="5.5" cy="12.5" r="1.1" />
          <circle cx="10.5" cy="12.5" r="1.1" />
        </svg>
      </button>
      {children}
    </li>
  )
}

type LoadState = 'loading' | 'ready' | 'error'

type FormProps = {
  initial: Habit | null
  onSave: (draft: HabitDraft) => Promise<void>
  onDelete: () => Promise<void>
  onCancel: () => void
}

function HabitForm({ initial, onSave, onDelete, onCancel }: FormProps) {
  let startName = ''
  let startIcon = HABIT_ICONS[0]
  if (initial) {
    startName = initial.name
    startIcon = initial.icon
  }
  const [name, setName] = useState(startName)
  const [icon, setIcon] = useState(startIcon)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)

  let title = 'Add habit'
  let submitText = 'Add habit'
  if (initial) {
    title = 'Edit habit'
    submitText = 'Save changes'
  }
  if (saving) {
    submitText = 'Saving…'
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (name.trim() === '') {
      setError('Give the habit a name.')
      return
    }
    setSaving(true)
    try {
      await onSave({ name, icon })
    } catch (saveError) {
      setError((saveError as Error).message)
      setSaving(false)
    }
  }

  async function handleDelete() {
    setError('')
    try {
      await onDelete()
    } catch (deleteError) {
      setError((deleteError as Error).message)
    }
  }

  return (
    <form className="habit-form" onSubmit={handleSubmit}>
      <h2 className="habit-form-title">{title}</h2>

      <label className="field">
        <span className="field-label">Name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoFocus required />
      </label>

      <div className="field">
        <span className="field-label">Icon</span>
        <div className="icon-picker" role="group" aria-label="Icon">
          {HABIT_ICONS.map((choice) => {
            let label = 'Icon ' + (HABIT_ICONS.indexOf(choice) + 1)
            if (HABIT_ICON_NAMES[choice]) {
              label = HABIT_ICON_NAMES[choice]
            }
            return (
              <button
                key={choice}
                type="button"
                className="icon-choice"
                aria-pressed={icon === choice}
                aria-label={label}
                onClick={() => setIcon(choice)}
              >
                <HabitIcon value={choice} />
              </button>
            )
          })}
        </div>
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="habit-form-actions">
        {initial && !confirming && (
          <button type="button" className="btn btn-ghost btn-danger-text" onClick={() => setConfirming(true)}>
            Delete habit
          </button>
        )}
        {initial && confirming && (
          <span className="habit-confirm">
            Delete it and all its check-ins?
            <button type="button" className="btn btn-danger btn-small" onClick={handleDelete}>
              Yes, delete
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </span>
        )}
        <span className="habit-form-spacer" />
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {submitText}
        </button>
      </div>
    </form>
  )
}

export default function Habits() {
  const [habits, setHabits] = useState<Habit[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Habit | null>(null)
  const [actionError, setActionError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [savedOrder, setSavedOrder] = useState(loadHabitOrder)
  const [reordering, setReordering] = useState(false)

  const sensors = useSensors(
    // Small distance so a press on the handle that doesn't move is not a drag
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // Keyboard: focus a handle, Space or Enter to pick up, arrows to move, Space or Enter to drop, Escape to cancel
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  async function load() {
    try {
      setHabits(await listHabits())
      setLoadState('ready')
    } catch {
      setLoadState('error')
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data once when the page opens
    load()
  }, [])

  function retry() {
    setLoadState('loading')
    load()
  }

  function replaceHabit(updated: Habit) {
    setHabits((rows) => rows.map((row) => {
      if (row.id === updated.id) {
        return updated
      }
      return row
    }))
  }

  function openNew() {
    setEditing(null)
    setFormOpen(true)
    setActionError('')
  }

  function openEdit(habit: Habit) {
    setEditing(habit)
    setFormOpen(true)
    setActionError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeForm() {
    setFormOpen(false)
    setEditing(null)
  }

  async function handleSave(draft: HabitDraft) {
    if (editing) {
      replaceHabit(await updateHabit(editing.id, draft))
    } else {
      const saved = await createHabit(draft)
      setHabits((rows) => [...rows, saved])
    }
    closeForm()
  }

  async function handleDelete() {
    if (!editing) {
      return
    }
    await deleteHabit(editing.id)
    const removedId = editing.id
    setHabits((rows) => rows.filter((row) => row.id !== removedId))
    closeForm()
  }

  // Updates the screen straight away, then saves; puts it back if saving fails
  async function toggleDay(habit: Habit, day: string) {
    setActionError('')
    const done = !habit.checks.includes(day)
    let checks = habit.checks.filter((item) => item !== day)
    if (done) {
      checks = [...habit.checks, day].sort()
    }
    replaceHabit({ ...habit, checks })
    try {
      await setCheck(habit.id, day, done)
    } catch (error) {
      replaceHabit(habit)
      setActionError('Could not save that day: ' + (error as Error).message)
    }
  }

  const orderedHabits = applyHabitOrder(habits, savedOrder)

  function habitName(id: unknown) {
    const found = habits.find((habit) => habit.id === id)
    if (found) {
      return found.name
    }
    return 'Habit'
  }

  function position(id: unknown) {
    return 'position ' + (orderedHabits.findIndex((habit) => habit.id === id) + 1) + ' of ' + orderedHabits.length
  }

  const announcements: Announcements = {
    onDragStart({ active }) {
      return 'Picked up ' + habitName(active.id) + '. ' + habitName(active.id) + ' is now ' + position(active.id) + '.'
    },
    onDragOver({ active, over }) {
      // Picking up also reports "over itself": skip that so "Picked up..." is not replaced
      if (over && over.id !== active.id) {
        return habitName(active.id) + ' is now ' + position(over.id) + '.'
      }
    },
    onDragEnd({ active, over }) {
      if (over) {
        return 'Dropped ' + habitName(active.id) + ' in ' + position(over.id) + '.'
      }
      return 'Dropped ' + habitName(active.id) + '. It stays where it was.'
    },
    onDragCancel({ active }) {
      return 'Cancelled. ' + habitName(active.id) + ' is back in ' + position(active.id) + '.'
    },
  }

  let listClass = 'habit-rows'
  if (reordering) {
    listClass = 'habit-rows habit-rows-reordering'
  }

  function handleDragEnd(event: DragEndEvent) {
    setReordering(false)
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }
    const next = moveHabitId(orderedHabits.map((habit) => habit.id), String(active.id), String(over.id))
    setSavedOrder(next)
    saveHabitOrder(next)
  }

  if (loadState === 'loading') {
    return <p className="auth-loading">Loading your habits…</p>
  }

  if (loadState === 'error') {
    return (
      <div className="habits empty">
        <p className="empty-text">Couldn't load your habits. Check your connection and try again.</p>
        <button type="button" className="btn btn-secondary" onClick={retry}>
          Try again
        </button>
      </div>
    )
  }

  const days = recentDays(7)
  const todayKey = dayKey(new Date())
  const doneToday = habits.filter((habit) => habit.checks.includes(todayKey)).length
  let habitsMeta = habits.length + ' habits'
  if (habits.length === 1) {
    habitsMeta = '1 habit'
  }
  habitsMeta = habitsMeta + ' · ' + doneToday + ' done today'

  // The habit shown in the side panel: the one clicked, or the first one
  let selected: Habit | null = null
  for (const habit of habits) {
    if (habit.id === selectedId) {
      selected = habit
    }
  }
  if (!selected && orderedHabits.length > 0) {
    selected = orderedHabits[0]
  }

  return (
    <div className="habits">
      <header className="page-header">
        <div>
          <h1 className="page-title">Habits</h1>
          <p className="page-meta">{habitsMeta}</p>
        </div>
        {!formOpen && (
          <div className="page-actions">
            <button type="button" className="btn btn-primary" onClick={openNew}>
              Add habit
            </button>
          </div>
        )}
      </header>

      {formOpen && (
        <HabitForm
          key={editing?.id ?? 'new'}
          initial={editing}
          onSave={handleSave}
          onDelete={handleDelete}
          onCancel={closeForm}
        />
      )}

      {actionError && <p className="auth-error" role="alert">{actionError}</p>}

      {habits.length === 0 && !formOpen && (
        <div className="empty">
          <p className="empty-title">No habits yet</p>
          <p className="empty-text">Add one you want to do every day, then tap a circle to log it.</p>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            Add habit
          </button>
        </div>
      )}

      {habits.length > 0 && selected && (
        <div className="habit-layout">
          <div className="habit-list">
            <div className="habit-days-header" aria-hidden="true">
              {days.map((day) => {
                let className = 'day-label'
                if (day.isToday) {
                  className = 'day-label day-label-today'
                }
                return (
                  <span key={day.key} className={className}>
                    <span>{day.letter}</span>
                    <span className="day-number">{day.number}</span>
                  </span>
                )
              })}
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[verticalOnly]}
              onDragStart={() => setReordering(true)}
              onDragEnd={handleDragEnd}
              onDragCancel={() => setReordering(false)}
              accessibility={{
                announcements,
                screenReaderInstructions: {
                  draggable: 'To move this habit, press Space or Enter, use the arrow keys, then press Space or Enter again to drop it. Press Escape to cancel.',
                },
              }}
            >
            <SortableContext items={orderedHabits.map((habit) => habit.id)} strategy={verticalListSortingStrategy}>
            <ul className={listClass}>
              {orderedHabits.map((habit) => {
                const streak = streakFor(habit.checks)
                let streakClass = 'habit-meta-item'
                if (streak === 0) {
                  streakClass = 'habit-meta-item habit-meta-dull'
                }

                let rowClass = 'habit-row'
                if (selected && habit.id === selected.id) {
                  rowClass = 'habit-row habit-row-selected'
                }

                return (
                  <SortableRow key={habit.id} id={habit.id} className={rowClass} handleLabel={'Reorder ' + habit.name}>
                    <button
                      type="button"
                      className="habit-select"
                      onClick={() => setSelectedId(habit.id)}
                      aria-label={'Show details for ' + habit.name}
                    >
                      <span className="habit-icon" aria-hidden="true"><HabitIcon value={habit.icon} /></span>
                    </button>

                    <div className="habit-info">
                      <button type="button" className="habit-name" onClick={() => setSelectedId(habit.id)}>
                        {habit.name}
                      </button>
                      <p className="habit-meta">
                        <span className="habit-meta-item">
                          <span className="mono">{habit.checks.length}</span> total
                        </span>
                        <span className={streakClass}>
                          <span className="mono">{streak}</span> day streak
                        </span>
                      </p>
                    </div>

                    <div className="habit-days">
                      {days.map((day) => {
                        const done = habit.checks.includes(day.key)
                        let className = 'day-dot'
                        if (done) {
                          className = 'day-dot day-dot-done'
                        }
                        if (day.isToday) {
                          className = className + ' day-dot-today'
                        }
                        return (
                          <button
                            key={day.key}
                            type="button"
                            className={className}
                            aria-pressed={done}
                            aria-label={habit.name + ' on ' + day.key}
                            onClick={() => toggleDay(habit, day.key)}
                          >
                            {done && <CheckIcon />}
                          </button>
                        )
                      })}
                    </div>

                    <button
                      type="button"
                      className="btn btn-icon habit-edit"
                      onClick={() => openEdit(habit)}
                      aria-label={'Edit ' + habit.name}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M10.5 2.8l2.7 2.7-7.6 7.6H2.9v-2.7z" />
                      </svg>
                    </button>
                  </SortableRow>
                )
              })}
            </ul>
            </SortableContext>
            </DndContext>
          </div>

          <HabitDetail key={selected.id} habit={selected} habits={habits} />
        </div>
      )}
    </div>
  )
}
