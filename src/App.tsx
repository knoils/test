import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

type Priority = 'low' | 'medium' | 'high'
type Filter = 'all' | 'active' | 'today' | 'overdue' | 'done'

type Todo = {
  id: string
  title: string
  note: string
  dueAt: string
  priority: Priority
  completed: boolean
  reminded: boolean
  createdAt: string
}

const STORAGE_KEY = 'react-reminder-todos'

const priorityLabel: Record<Priority, string> = {
  low: '低',
  medium: '中',
  high: '高',
}

const filters: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'active', label: '进行中' },
  { key: 'today', label: '今天' },
  { key: 'overdue', label: '已逾期' },
  { key: 'done', label: '已完成' },
]

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const seedTodos: Todo[] = [
  {
    id: 'welcome-plan',
    title: '规划今天最重要的 3 件事',
    note: '把大任务拆成可以马上开始的小步骤。',
    dueAt: nextLocalDateTime(2),
    priority: 'high',
    completed: false,
    reminded: false,
    createdAt: new Date().toISOString(),
  },
]

function nextLocalDateTime(hoursFromNow: number) {
  const date = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000)
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0)
  return toDateTimeInput(date)
}

function toDateTimeInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function loadTodos() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? (JSON.parse(saved) as Todo[]) : seedTodos
  } catch {
    return seedTodos
  }
}

function formatDueTime(value: string) {
  return dateTimeFormatter.format(new Date(value))
}

function isSameDay(left: Date, right: Date) {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

function getStatus(todo: Todo) {
  if (todo.completed) return 'done'
  const dueTime = new Date(todo.dueAt).getTime()
  return dueTime < Date.now() ? 'overdue' : 'active'
}

function App() {
  const [todos, setTodos] = useState<Todo[]>(loadTodos)
  const [filter, setFilter] = useState<Filter>('all')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [dueAt, setDueAt] = useState(nextLocalDateTime(1))
  const [priority, setPriority] = useState<Priority>('medium')
  const [notificationEnabled, setNotificationEnabled] = useState(() =>
    typeof Notification === 'undefined' ? false : Notification.permission === 'granted',
  )

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now()
      setTodos((currentTodos) =>
        currentTodos.map((todo) => {
          const shouldRemind = !todo.completed && !todo.reminded && new Date(todo.dueAt).getTime() <= now

          if (!shouldRemind) return todo

          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('待办提醒', {
              body: `${todo.title} 到时间了`,
              tag: todo.id,
            })
          }

          return { ...todo, reminded: true }
        }),
      )
    }, 10_000)

    return () => window.clearInterval(timer)
  }, [])

  const stats = useMemo(() => {
    const active = todos.filter((todo) => !todo.completed).length
    const overdue = todos.filter((todo) => getStatus(todo) === 'overdue').length
    const done = todos.filter((todo) => todo.completed).length
    return { active, overdue, done, total: todos.length }
  }, [todos])

  const visibleTodos = useMemo(() => {
    const now = new Date()

    return todos
      .filter((todo) => {
        const status = getStatus(todo)
        const dueDate = new Date(todo.dueAt)

        if (filter === 'all') return true
        if (filter === 'active') return status === 'active'
        if (filter === 'today') return !todo.completed && isSameDay(dueDate, now)
        if (filter === 'overdue') return status === 'overdue'
        return status === 'done'
      })
      .sort((a, b) => Number(a.completed) - Number(b.completed) || new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
  }, [filter, todos])

  async function requestNotification() {
    if (typeof Notification === 'undefined') return
    const permission = await Notification.requestPermission()
    setNotificationEnabled(permission === 'granted')
  }

  function addTodo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanTitle = title.trim()

    if (!cleanTitle) return

    setTodos((currentTodos) => [
      {
        id: crypto.randomUUID(),
        title: cleanTitle,
        note: note.trim(),
        dueAt,
        priority,
        completed: false,
        reminded: false,
        createdAt: new Date().toISOString(),
      },
      ...currentTodos,
    ])

    setTitle('')
    setNote('')
    setDueAt(nextLocalDateTime(1))
    setPriority('medium')
  }

  function toggleTodo(id: string) {
    setTodos((currentTodos) =>
      currentTodos.map((todo) => (todo.id === id ? { ...todo, completed: !todo.completed } : todo)),
    )
  }

  function snoozeTodo(id: string) {
    setTodos((currentTodos) =>
      currentTodos.map((todo) => {
        if (todo.id !== id) return todo
        return {
          ...todo,
          dueAt: toDateTimeInput(new Date(Date.now() + 10 * 60 * 1000)),
          reminded: false,
          completed: false,
        }
      }),
    )
  }

  function deleteTodo(id: string) {
    setTodos((currentTodos) => currentTodos.filter((todo) => todo.id !== id))
  }

  return (
    <main className="app-shell">
      <section className="hero-panel" aria-labelledby="page-title">
        <div>
          <p className="eyebrow">React Reminder Desk</p>
          <h1 id="page-title">让待办事项准时叫醒你</h1>
          <p className="hero-copy">记录任务、设置时间、开启浏览器通知。页面会自动保存数据，并在到期时弹出提醒。</p>
        </div>

        <div className="hero-card" aria-label="任务概览">
          <span>今日节奏</span>
          <strong>{stats.active}</strong>
          <small>个待办正在推进</small>
        </div>
      </section>

      <section className="control-grid">
        <form className="todo-form" onSubmit={addTodo}>
          <div className="form-header">
            <p className="eyebrow">新建提醒</p>
            <button className="ghost-button" type="button" onClick={requestNotification} disabled={notificationEnabled}>
              {notificationEnabled ? '通知已开启' : '开启浏览器通知'}
            </button>
          </div>

          <label>
            事项名称
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：下午 3 点交周报" />
          </label>

          <label>
            备注
            <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="补充地点、材料或下一步动作" />
          </label>

          <div className="form-row">
            <label>
              提醒时间
              <input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} required />
            </label>

            <label>
              优先级
              <select value={priority} onChange={(event) => setPriority(event.target.value as Priority)}>
                <option value="low">低</option>
                <option value="medium">中</option>
                <option value="high">高</option>
              </select>
            </label>
          </div>

          <button className="primary-button" type="submit">添加提醒</button>
        </form>

        <aside className="stats-panel" aria-label="待办统计">
          <div>
            <span>总事项</span>
            <strong>{stats.total}</strong>
          </div>
          <div>
            <span>已逾期</span>
            <strong>{stats.overdue}</strong>
          </div>
          <div>
            <span>已完成</span>
            <strong>{stats.done}</strong>
          </div>
        </aside>
      </section>

      <section className="list-panel" aria-label="待办列表">
        <div className="toolbar">
          <div>
            <p className="eyebrow">任务列表</p>
            <h2>下一步该做什么？</h2>
          </div>
          <div className="filters" role="tablist" aria-label="筛选待办事项">
            {filters.map((item) => (
              <button
                aria-selected={filter === item.key}
                className={filter === item.key ? 'active' : ''}
                key={item.key}
                onClick={() => setFilter(item.key)}
                role="tab"
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {visibleTodos.length > 0 ? (
          <div className="todo-list">
            {visibleTodos.map((todo) => {
              const status = getStatus(todo)

              return (
                <article className={`todo-card ${status} priority-${todo.priority}`} key={todo.id}>
                  <button
                    aria-label={todo.completed ? '标记为未完成' : '标记为已完成'}
                    className="check-button"
                    onClick={() => toggleTodo(todo.id)}
                    type="button"
                  >
                    {todo.completed ? '✓' : ''}
                  </button>

                  <div className="todo-content">
                    <div className="todo-topline">
                      <h3>{todo.title}</h3>
                      <span>{priorityLabel[todo.priority]}优先级</span>
                    </div>
                    {todo.note && <p>{todo.note}</p>}
                    <div className="meta-row">
                      <time dateTime={todo.dueAt}>{formatDueTime(todo.dueAt)}</time>
                      <span>{status === 'overdue' ? '已逾期' : status === 'done' ? '已完成' : '待提醒'}</span>
                    </div>
                  </div>

                  <div className="card-actions">
                    <button type="button" onClick={() => snoozeTodo(todo.id)}>稍后 10 分钟</button>
                    <button type="button" onClick={() => deleteTodo(todo.id)}>删除</button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="empty-state">
            <strong>这里暂时没有事项</strong>
            <p>切换筛选或添加一个新的提醒，让今天更有掌控感。</p>
          </div>
        )}
      </section>
    </main>
  )
}

export default App
