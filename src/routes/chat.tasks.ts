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
  pulseIndex: number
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

const AGENT_STATE_PREFIX = '[[state]] '
const toAgentState = (text: string) => `${AGENT_STATE_PREFIX}${text}`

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
    pulseIndex: 0,
  }

  rememberTask(task)

  const attachmentCount = input.attachments?.length ?? 0
  const hasAttachments = attachmentCount > 0
  const sequence = [
    {
      delay: 1200,
      text: hasAttachments ? toAgentState('Reading request...') : toAgentState('Reading request...'),
    },
    {
      delay: 3200,
      text: hasAttachments ? toAgentState('Extracting signals...') : toAgentState('Finding outcome...'),
    },
    {
      delay: 5200,
      text: toAgentState('Compacting context...'),
    },
    {
      delay: 7600,
      text: toAgentState('Finding leverage...'),
    },
    {
      delay: 9800,
      text: toAgentState('Structuring response...'),
    },
  ]
  const pulseSequence = [
    toAgentState('Preparing answer...'),
    toAgentState('Compacting context...'),
    toAgentState('Finding leverage...'),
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
        const pulseTimer = setInterval(async () => {
          const liveTask = tasks.get(task.id)
          if (!liveTask || liveTask.status === 'cancelled') return
          liveTask.status = 'running'
          const pulseText = pulseSequence[liveTask.pulseIndex % pulseSequence.length]
          liveTask.pulseIndex += 1
          await postTaskMessage?.({
            userId: task.userId,
            conversationId: task.conversationId,
            sender: 'admin',
            text: pulseText,
          })
        }, 12000)
        current.timers.push(pulseTimer)
      }
    }, step.delay)
    task.timers.push(timer)
  }

  return task.id
}
