import { useEffect, useState, type FormEvent } from 'react'
import {
  MAX_DESCRIPTION,
  MAX_TITLE,
  createTodo,
  deleteTodo,
  doneLabel,
  dueLabel,
  listTodos,
  sortCurrent,
  sortPast,
  updateTodo,
  type Todo,
  type TodoDraft,
} from '../lib/todos'
import { expiryLabel, isExpiredTodo, msUntilExpiry, visibleTodos } from '../lib/todoExpiry'
import '../todos.css'

type LoadState = 'loading' | 'ready' | 'error'

type FormProps = {
  initial: Todo | null
  onSave: (draft: TodoDraft) => Promise<void>
  onCancel: () => void
}

// Add or edit a task: title, optional due date and optional description
function TodoForm({ initial, onSave, onCancel }: FormProps) {
  let startTitle = ''
  let startDue = ''
  let startDescription = ''
  if (initial) {
    startTitle = initial.title
    startDue = initial.dueDate ?? ''
    startDescription = initial.description
  }
  const [title, setTitle] = useState(startTitle)
  const [dueDate, setDueDate] = useState(startDue)
  const [description, setDescription] = useState(startDescription)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (title.trim() === '' || title.trim().length > MAX_TITLE || description.length > MAX_DESCRIPTION) {
      setError('Give the task a title (up to ' + MAX_TITLE + ' characters).')
      return
    }

    setError('')
    setSaving(true)
    let due: string | null = null
    if (dueDate !== '') {
      due = dueDate
    }
    try {
      await onSave({ title: title.trim(), description: description.trim(), dueDate: due })
    } catch (saveError) {
      setError((saveError as Error).message)
      setSaving(false)
    }
  }

  let heading = 'New task'
  let submitText = 'Add task'
  if (initial) {
    heading = 'Edit task'
    submitText = 'Save'
  }
  if (saving) {
    submitText = 'Saving…'
  }

  return (
    <form className="todo-form" onSubmit={handleSubmit}>
      <h2 className="todo-form-title">{heading}</h2>
      <div className="todo-form-grid">
        <label className="field">
          <span className="field-label">Title</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={MAX_TITLE}
            autoFocus
          />
        </label>
        <label className="field">
          <span className="field-label">Due by (optional)</span>
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label className="field todo-form-wide">
          <span className="field-label">Description (optional)</span>
          <textarea
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={MAX_DESCRIPTION}
            placeholder="Add more about the task"
          />
        </label>
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="todo-form-actions">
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

type ItemProps = {
  todo: Todo
  now: Date
  onMove: () => void
  onEdit: () => void
  onDelete: () => void
}

// One task. Current tasks have an empty circle to mark them done;
// past tasks have a filled one, and clicking it brings them back.
function TodoItem({ todo, now, onMove, onEdit, onDelete }: ItemProps) {
  const [expanded, setExpanded] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const isPast = todo.status === 'PAST'

  let moveLabel = 'Mark "' + todo.title + '" as done'
  let itemClass = 'todo-item'
  let moveText = 'Move to past'
  if (isPast) {
    moveLabel = 'Move "' + todo.title + '" back to current'
    itemClass = 'todo-item todo-item-past'
    moveText = 'Move to current'
  }

  let doneText = doneLabel(todo.completedAt)
  const left = msUntilExpiry(todo, now)
  if (left !== null) {
    doneText = doneText + ' · ' + expiryLabel(left)
  }

  let badge = null
  if (todo.dueDate) {
    const due = dueLabel(todo.dueDate, isPast)
    badge = (
      <span className={'todo-due todo-due-' + due.tone}>{due.text}</span>
    )
  }

  // Long descriptions are cut to a few lines until opened
  const isLong = todo.description.length > 160 || todo.description.split('\n').length > 3
  let descriptionClass = 'todo-description'
  if (isLong && !expanded) {
    descriptionClass = 'todo-description todo-description-clamped'
  }
  let expandText = 'Show more'
  if (expanded) {
    expandText = 'Show less'
  }

  return (
    <li className={itemClass}>
      <button type="button" className="todo-check" onClick={onMove} aria-label={moveLabel} title={moveText}>
        {isPast && (
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <div className="todo-body">
        <div className="todo-title-line">
          <h3 className="todo-title">{todo.title}</h3>
          {badge}
        </div>
        {todo.description !== '' && <p className={descriptionClass}>{todo.description}</p>}
        <div className="todo-actions">
          {isLong && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setExpanded(!expanded)}>
              {expandText}
            </button>
          )}
          {isPast && <span className="todo-done-date">{doneText}</span>}
          <span className="todo-actions-spacer" />
          <button type="button" className="btn btn-ghost btn-small" onClick={onMove}>
            {moveText}
          </button>
          {!isPast && (
            <button type="button" className="btn btn-ghost btn-small" onClick={onEdit}>
              Edit
            </button>
          )}
          {!confirming && (
            <button type="button" className="btn btn-ghost btn-small todo-act-danger" onClick={() => setConfirming(true)}>
              Delete
            </button>
          )}
          {confirming && (
            <span className="todo-confirm">
              Delete?
              <button type="button" className="btn btn-ghost btn-small todo-act-danger" onClick={onDelete}>
                Yes
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => setConfirming(false)}>
                No
              </button>
            </span>
          )}
        </div>
      </div>
    </li>
  )
}

export default function Todos() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Todo | null>(null)
  const [actionError, setActionError] = useState('')
  const [now, setNow] = useState(() => new Date())

  function load() {
    listTodos()
      .then((rows) => {
        setNow(new Date())
        setTodos(rows)
        setLoadState('ready')
      })
      .catch(() => setLoadState('error'))
  }

  useEffect(() => {
    load()
  }, [])

  // Keeps `now` fresh: wakes at the soonest expiry (at most a minute away, so the
  // "clears in" hints stay current), drops cleared tasks from view, then reloads so the
  // server deletes them too. Also re-checks when the tab becomes visible again.
  useEffect(() => {
    if (loadState !== 'ready') {
      return
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = new Date()

    function tick() {
      clearTimeout(timer)
      const at = new Date()
      setNow(at)
      if (todos.some((todo) => isExpiredTodo(todo, at) && !isExpiredTodo(todo, last))) {
        // Only asks the server to clear them; the list on screen already hides them, and
        // replacing it here could undo a move or delete made while this was loading
        listTodos().catch(() => {})
      }
      last = at
      let delay = 60 * 1000
      for (const todo of todos) {
        const left = msUntilExpiry(todo, at)
        if (left !== null && left > 0 && left < delay) {
          delay = left
        }
      }
      timer = setTimeout(tick, delay)
    }

    function onVisible() {
      if (document.visibilityState === 'visible') {
        tick()
      }
    }

    tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [todos, loadState])

  function replaceTodo(saved: Todo) {
    setTodos((rows) => rows.map((row) => {
      if (row.id === saved.id) {
        return saved
      }
      return row
    }))
  }

  function openNew() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(todo: Todo) {
    setEditing(todo)
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditing(null)
  }

  async function handleSave(draft: TodoDraft) {
    if (editing) {
      replaceTodo(await updateTodo(editing.id, draft))
    } else {
      const saved = await createTodo(draft)
      setTodos((rows) => [...rows, saved])
    }
    closeForm()
  }

  // Moves a task between the lists straight away, then saves; puts it back if saving fails
  async function moveTodo(todo: Todo) {
    setActionError('')
    let status: 'CURRENT' | 'PAST' = 'PAST'
    let completedAt: string | null = new Date().toISOString()
    if (todo.status === 'PAST') {
      status = 'CURRENT'
      completedAt = null
    }
    setNow(new Date())
    replaceTodo({ ...todo, status, completedAt })
    try {
      replaceTodo(await updateTodo(todo.id, { status }))
    } catch (error) {
      replaceTodo(todo)
      setActionError('Could not move that task: ' + (error as Error).message)
      // The server may have just cleared it (clocks can differ a little), so resync
      if ((error as Error).message === 'Task not found') {
        load()
      }
    }
  }

  async function removeTodo(todo: Todo) {
    setActionError('')
    setTodos((rows) => rows.filter((row) => row.id !== todo.id))
    try {
      await deleteTodo(todo.id)
    } catch (error) {
      setTodos((rows) => [...rows, todo])
      setActionError('Could not delete that task: ' + (error as Error).message)
      if ((error as Error).message === 'Task not found') {
        load()
      }
    }
  }

  if (loadState === 'loading') {
    return <p className="auth-loading">Loading your tasks…</p>
  }

  if (loadState === 'error') {
    return (
      <div className="todos">
        <div className="empty">
          <h1 className="empty-title">Couldn't load your tasks</h1>
          <p className="empty-text">Check your connection and try again.</p>
          <button type="button" className="btn btn-secondary" onClick={() => {
            setLoadState('loading')
            load()
          }}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  const shown = visibleTodos(todos, now)
  const current = sortCurrent(shown.filter((todo) => todo.status === 'CURRENT'))
  const past = sortPast(shown.filter((todo) => todo.status === 'PAST'))

  let subtitle = current.length + ' open · ' + past.length + ' done'
  if (shown.length === 0) {
    subtitle = 'No tasks yet'
  }

  function renderList(rows: Todo[]) {
    return (
      <ul className="todo-list">
        {rows.map((todo) => (
          <TodoItem
            key={todo.id}
            todo={todo}
            now={now}
            onMove={() => moveTodo(todo)}
            onEdit={() => openEdit(todo)}
            onDelete={() => removeTodo(todo)}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="todos">
      <header className="page-header">
        <div>
          <h1 className="page-title">To-Do</h1>
          <p className="page-meta">{subtitle}</p>
        </div>
        {!formOpen && (
          <div className="page-actions">
            <button type="button" className="btn btn-primary" onClick={openNew}>
              Add task
            </button>
          </div>
        )}
      </header>

      {formOpen && <TodoForm key={editing?.id ?? 'new'} initial={editing} onSave={handleSave} onCancel={closeForm} />}

      {actionError && <p className="auth-error" role="alert">{actionError}</p>}

      <div className="todo-columns">
        <section className="todo-column" aria-labelledby="todo-current-heading">
          <h2 className="todo-column-title" id="todo-current-heading">
            Current <span className="todo-count">{current.length}</span>
          </h2>
          {current.length === 0 && (
            <div className="empty todo-empty">
              <p className="empty-title">Nothing to do right now</p>
              <p className="empty-text">Add a task, or bring one back from Past.</p>
              {!formOpen && (
                <button type="button" className="btn btn-secondary" onClick={openNew}>
                  Add task
                </button>
              )}
            </div>
          )}
          {current.length > 0 && renderList(current)}
        </section>

        <section className="todo-column" aria-labelledby="todo-past-heading">
          <h2 className="todo-column-title" id="todo-past-heading">
            Past <span className="todo-count">{past.length}</span>
          </h2>
          {past.length === 0 && (
            <div className="empty todo-empty">
              <p className="empty-title">Nothing finished yet</p>
              <p className="empty-text">Tick a circle and the task moves here.</p>
            </div>
          )}
          {past.length > 0 && renderList(past)}
        </section>
      </div>
    </div>
  )
}
