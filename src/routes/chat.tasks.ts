import type { ChatAttachment, ChatSender } from './chat.store.js'

type TaskStatus = 'queued' | 'running' | 'completed' | 'cancelled'

type TaskRecord = {
  id: string
  userId: string
  conversationId: string
  sourceMessageId?: string
  sender: ChatSender
  status: TaskStatus
  timers: NodeJS.Timeout[]
}

type TaskPoster = (input: {
  userId: string
  conversationId: string
  sender: 'admin'
  text: string
  attachments?: ChatAttachment[]
}) => Promise<void>

let postTaskMessage: TaskPoster | null = null
const tasks = new Map<string, TaskRecord>()
const tasksByConversation = new Map<string, Set<string>>()

const makeId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

export function configureChatTaskRunner(poster: TaskPoster) {
  postTaskMessage = poster
}

function rememberTask(task: TaskRecord) {
  tasks.set(task.id, task)
  const bucket = tasksByConversation.get(task.conversationId) ?? new Set<string>()
  bucket.add(task.id)
  tasksByConversation.set(task.conversationId, bucket)
}

function cleanupTask(taskId: string) {
  const task = tasks.get(taskId)
  if (!task) return
  for (const timer of task.timers) {
    clearTimeout(timer)
  }
  tasks.delete(taskId)
  const bucket = tasksByConversation.get(task.conversationId)
  if (!bucket) return
  bucket.delete(taskId)
  if (bucket.size === 0) {
    tasksByConversation.delete(task.conversationId)
  }
}

export function cancelConversationTasks(conversationId: string) {
  const bucket = tasksByConversation.get(conversationId)
  if (!bucket) return
  for (const taskId of bucket) {
    const task = tasks.get(taskId)
    if (!task) continue
    task.status = 'cancelled'
    cleanupTask(taskId)
  }
}

export function enqueueConversationTask(input: {
  userId: string
  conversationId: string
  sender: ChatSender
  sourceMessageId?: string
  attachments?: ChatAttachment[]
}) {
  if (!postTaskMessage) return null

  cancelConversationTasks(input.conversationId)

  const task: TaskRecord = {
    id: makeId('task'),
    userId: input.userId,
    conversationId: input.conversationId,
    sourceMessageId: input.sourceMessageId,
    sender: input.sender,
    status: 'queued',
    timers: [],
  }

  rememberTask(task)

  const attachmentCount = input.attachments?.length ?? 0
  const hasAttachments = attachmentCount > 0
  const sequence = [
    {
      delay: 1200,
      text: hasAttachments
        ? `SmartRank is reviewing ${attachmentCount} uploaded asset${attachmentCount > 1 ? 's' : ''}.`
        : 'SmartRank is reviewing the latest request and gathering context.',
    },
    {
      delay: 3200,
      text: hasAttachments
        ? 'Extracting notes from your files and mapping them into the active strategy.'
        : 'Drafting the next strategy pass and checking campaign direction.',
    },
    {
      delay: 6200,
      text: 'The agent is still running in the background. You can keep chatting while it continues.',
    },
  ]

  for (const step of sequence) {
    const timer = setTimeout(async () => {
      const current = tasks.get(task.id)
      if (!current || current.status === 'cancelled') return
      current.status = 'running'
      await postTaskMessage?.({
        userId: task.userId,
        conversationId: task.conversationId,
        sender: 'admin',
        text: step.text,
      })
      if (step === sequence[sequence.length - 1]) {
        current.status = 'completed'
        cleanupTask(task.id)
      }
    }, step.delay)
    task.timers.push(timer)
  }

  return task.id
}
