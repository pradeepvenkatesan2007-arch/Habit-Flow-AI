import React, { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Sparkles,
  Send,
  CheckCircle2,
  XCircle,
  Plus,
  CalendarPlus,
  Lightbulb,
  ListChecks,
  Bot,
  User as UserIcon,
  Clock,
} from 'lucide-react'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from '../components/ui'
import { aiApi, habitsApi, extractApiError } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { toLocalDateString, extractArray, getCategoryStyle } from '../lib/formatters'

const QUICK_PROMPTS = [
  {
    text: 'I have an exam tomorrow and need 2 extra hours of study time today.',
    tone: 'from-[#3B82F6] to-[#6C4CF1]',
    surface: 'bg-[#EFF6FF] dark:bg-blue-950/35 border-blue-200/80 dark:border-blue-800/50 text-blue-800 dark:text-blue-200',
  },
  {
    text: 'Optimize my morning and evening routine for better energy.',
    tone: 'from-[#10B981] to-[#14B8A6]',
    surface: 'bg-[#ECFDF5] dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200',
  },
  {
    text: 'I missed a habit today. How should I adjust without losing momentum?',
    tone: 'from-[#F59E0B] to-[#EC4899]',
    surface: 'bg-amber-50 dark:bg-amber-950/35 border-amber-200/80 dark:border-amber-800/50 text-amber-800 dark:text-amber-200',
  },
  {
    text: 'Analyze my pending tasks and suggest focus blocks.',
    tone: 'from-[#6C4CF1] to-[#EC4899]',
    surface: 'bg-[#F1EDFF] dark:bg-purple-950/35 border-purple-200/80 dark:border-purple-800/50 text-purple-800 dark:text-purple-200',
  },
]

export function AssistantPage() {
  const { success, error: toastError, info } = useToast()

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am your HabitFlow AI Personal Coach. Ask me to adjust your schedule, handle unexpected priorities like exams or deadlines, suggest new habits, or build a weekly improvement plan. Any schedule change I propose will always wait for your approval first.',
    },
  ])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  const [recommendations, setRecommendations] = useState([])
  const [suggestedHabits, setSuggestedHabits] = useState([])
  const [weeklyPlan, setWeeklyPlan] = useState(null)

  const [loadingRecs, setLoadingRecs] = useState(true)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [loadingPlan, setLoadingPlan] = useState(false)
  const [actionLoadingId, setActionLoadingId] = useState(null)
  const [addedHabitNames, setAddedHabitNames] = useState({})
  const [error, setError] = useState('')

  const loadRecommendations = useCallback(async () => {
    setLoadingRecs(true)
    try {
      const res = await aiApi.getRecommendations()
      setRecommendations(extractArray(res, ['recommendations', 'items']))
    } catch (err) {
      setError(extractApiError(err, 'Unable to load AI recommendations.'))
    } finally {
      setLoadingRecs(false)
    }
  }, [])

  useEffect(() => {
    loadRecommendations()
  }, [loadRecommendations])

  const sendMessage = async (textToSend) => {
    const text = (textToSend ?? input).trim()
    if (!text || sending) return
    setError('')
    setInput('')
    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: text }
    setMessages((prev) => [...prev, userMsg])
    setSending(true)

    try {
      const res = await aiApi.chat({ message: text, date: toLocalDateString() })
      const replyText = res?.reply || res?.message || 'Here is my recommendation based on your workspace.'
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: replyText,
        proposed_changes: res?.proposed_changes,
        recommendations: res?.recommendations,
      }
      setMessages((prev) => [...prev, assistantMsg])
      await loadRecommendations()
    } catch (err) {
      const errMsg = extractApiError(err, 'AI Coach failed to respond.')
      setError(errMsg)
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', content: `Sorry, I ran into an error: ${errMsg}` },
      ])
    } finally {
      setSending(false)
    }
  }

  const handleApprove = async (rec) => {
    setActionLoadingId(rec.id)
    try {
      await aiApi.approveRecommendation(rec.id)
      success('Changes applied!', `"${rec.title}" has been applied to your workspace.`)
      await loadRecommendations()
    } catch (err) {
      toastError('Could not apply recommendation', extractApiError(err))
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleReject = async (rec) => {
    setActionLoadingId(rec.id)
    try {
      await aiApi.rejectRecommendation(rec.id)
      info('Recommendation dismissed', `"${rec.title}" was rejected without modifying your schedule.`)
      await loadRecommendations()
    } catch (err) {
      toastError('Reject failed', extractApiError(err))
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleSuggestHabits = async () => {
    setLoadingSuggestions(true)
    try {
      const res = await aiApi.suggestHabits()
      const list = extractArray(res, ['suggestions', 'habits', 'items'])
      setSuggestedHabits(list)
      if (list.length === 0) info('No new habit suggestions right now')
      await loadRecommendations()
    } catch (err) {
      toastError('Failed to suggest habits', extractApiError(err))
    } finally {
      setLoadingSuggestions(false)
    }
  }

  const handleAddSuggestedHabit = async (sug) => {
    const name = sug.name || sug.title
    try {
      await habitsApi.create({
        name,
        description: sug.description || sug.reason || '',
        category_id: sug.category_id || null,
        frequency_type: sug.frequency_type || 'daily',
        preferred_time: sug.preferred_time || '08:00',
        duration_minutes: sug.duration_minutes || 20,
        reminder_enabled: true,
        reminder_time: sug.preferred_time || '08:00',
      })
      setAddedHabitNames((prev) => ({ ...prev, [name]: true }))
      success('Habit added!', `${name} is now in your daily habit tracker.`)
    } catch (err) {
      toastError('Could not add habit', extractApiError(err))
    }
  }

  const handleGenerateWeeklyPlan = async () => {
    setLoadingPlan(true)
    try {
      const res = await aiApi.generateWeeklyPlan()
      setWeeklyPlan(res)
      success('Weekly improvement plan ready')
      await loadRecommendations()
    } catch (err) {
      toastError('Failed to generate weekly plan', extractApiError(err))
    } finally {
      setLoadingPlan(false)
    }
  }

  const pendingRecs = recommendations.filter((r) => r.status === 'pending')
  const resolvedRecs = recommendations.filter((r) => r.status !== 'pending')
  const planObj = weeklyPlan?.plan || weeklyPlan

  return (
    <div className="space-y-6">
      {/* Purple-to-Pink Gradient Hero */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#6C4CF1] via-[#9333EA] to-[#EC4899] text-white p-6 sm:p-8 shadow-xl shadow-[#6C4CF1]/25"
      >
        <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">AI Personal Coach</h1>
              <p className="text-sm text-pink-100 mt-1 max-w-xl">
                Context-aware scheduling guidance, approval-first recommendations, habit ideas, and weekly improvement plans.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              onClick={handleSuggestHabits}
              loading={loadingSuggestions}
              className="bg-white/15 hover:bg-white/25 text-white border-white/25 backdrop-blur-md"
            >
              <Lightbulb className="w-4 h-4 text-amber-300" />
              Suggest Habits
            </Button>
            <Button
              onClick={handleGenerateWeeklyPlan}
              loading={loadingPlan}
              className="bg-white text-[#6C4CF1] hover:bg-purple-50 shadow-md"
            >
              <ListChecks className="w-4 h-4" />
              Weekly Improvement Plan
            </Button>
          </div>
        </div>
      </motion.div>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Conversational Chat Panel */}
        <Card className="lg:col-span-7 rounded-3xl overflow-hidden flex flex-col min-h-[560px]">
          <CardHeader className="bg-gradient-to-r from-[#F1EDFF]/80 to-[#FDF2F8]/80 dark:from-purple-950/30 dark:to-pink-950/20 border-b border-purple-100/70 dark:border-slate-800 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#EC4899] text-white flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </span>
                Coach Conversation
              </CardTitle>
              <CardDescription className="mt-1">
                Grounded in your real schedule, free slots, habits, tasks, and goals
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col justify-between gap-4 pt-4">
            {/* Colorful Suggested Prompt Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q.text}
                  type="button"
                  onClick={() => sendMessage(q.text)}
                  disabled={sending}
                  className={`text-xs font-semibold px-3 py-2 rounded-2xl border transition-all text-left hover:shadow-sm ${q.surface}`}
                >
                  {q.text}
                </button>
              ))}
            </div>

            {/* Message Feed */}
            <div className="flex-1 max-h-[380px] overflow-y-auto space-y-3 pr-1">
              {messages.map((msg) => {
                const isUser = msg.role === 'user'
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#EC4899] text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                        isUser
                          ? 'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] text-white rounded-tr-sm shadow-sm shadow-[#6C4CF1]/20'
                          : 'bg-gradient-to-br from-[#F1EDFF]/80 via-white to-[#FDF2F8]/80 dark:from-purple-950/35 dark:to-slate-900 border border-purple-200/70 dark:border-purple-800/40 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>
                    {isUser && (
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#06B6D4] text-white flex items-center justify-center shrink-0 shadow-sm">
                        <UserIcon className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                )
              })}
              {sending && (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6C4CF1] dark:text-purple-300 px-2">
                  <span className="flex gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#6C4CF1] animate-bounce" />
                    <span className="w-2 h-2 rounded-full bg-[#9333EA] animate-bounce [animation-delay:150ms]" />
                    <span className="w-2 h-2 rounded-full bg-[#EC4899] animate-bounce [animation-delay:300ms]" />
                  </span>
                  Analyzing your real schedule & goals...
                </div>
              )}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendMessage()
              }}
              className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask your AI Coach (e.g., I have an exam tomorrow)..."
                className="saas-input flex-1"
              />
              <Button
                type="submit"
                loading={sending}
                disabled={!input.trim()}
                className="bg-gradient-to-r from-[#6C4CF1] to-[#EC4899]"
              >
                <Send className="w-4 h-4" />
                Send
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right Column: Approval Cards + Suggested Habits + Weekly Plan */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="rounded-3xl overflow-hidden border-[#6C4CF1]/25 dark:border-purple-800/50">
            <CardHeader className="bg-gradient-to-r from-[#F1EDFF] to-[#EFF6FF] dark:from-purple-950/35 dark:to-blue-950/25 border-b border-purple-100/70 dark:border-slate-800 pb-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarPlus className="w-5 h-5 text-[#6C4CF1]" />
                  Proposed Changes
                </CardTitle>
                <CardDescription>
                  Nothing changes in your schedule until you click Approve & Apply
                </CardDescription>
              </div>
              {pendingRecs.length > 0 && <Badge tone="purple">{pendingRecs.length} pending</Badge>}
            </CardHeader>
            <CardContent className="pt-4">
              {loadingRecs ? (
                <LoadingSpinner size="sm" label="Checking recommendations..." />
              ) : pendingRecs.length === 0 ? (
                <EmptyState
                  title="No pending proposals"
                  description="Ask the coach to adjust your schedule (e.g., 'I have an exam tomorrow') to generate an approval card."
                />
              ) : (
                <div className="space-y-3">
                  {pendingRecs.map((rec) => {
                    const changes = rec.proposed_changes_json || rec.proposed_changes || {}
                    const changeItems = Array.isArray(changes)
                      ? changes
                      : Array.isArray(changes.actions)
                      ? changes.actions
                      : Array.isArray(changes.activities)
                      ? changes.activities
                      : Array.isArray(changes.changes)
                      ? changes.changes
                      : changes.title
                      ? [changes]
                      : []
                    const targetDate = changes.target_date

                    return (
                      <div
                        key={rec.id}
                        className="rounded-2xl border border-[#6C4CF1]/30 dark:border-purple-800/60 bg-gradient-to-br from-[#F1EDFF]/80 via-white to-[#FDF2F8]/60 dark:from-purple-950/30 dark:to-slate-900 p-4 space-y-3 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Badge tone="purple">{(rec.rec_type || 'adjustment').replace('_', ' ')}</Badge>
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1.5">
                              {rec.title}
                            </h4>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {rec.content}
                        </p>

                        {changeItems.length > 0 && (
                          <div className="rounded-xl bg-white/90 dark:bg-slate-900/90 border border-purple-200/70 dark:border-slate-800 p-2.5 space-y-1.5">
                            {changeItems.map((ch, idx) => (
                              <div key={idx} className="text-xs flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                  {ch.title || ch.name || ch.action || 'Proposed block'}
                                </span>
                                {(ch.start_time || ch.date || targetDate) && (
                                  <span className="text-[#3B82F6] dark:text-blue-400 font-semibold inline-flex items-center gap-1 shrink-0">
                                    <Clock className="w-3 h-3" />
                                    {ch.date || targetDate ? `${ch.date || targetDate} ` : ''}
                                    {ch.start_time || ''}
                                    {ch.end_time ? `–${ch.end_time}` : ''}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="success"
                            className="flex-1 bg-gradient-to-r from-[#10B981] to-[#14B8A6]"
                            loading={actionLoadingId === rec.id}
                            onClick={() => handleApprove(rec)}
                          >
                            <CheckCircle2 className="w-4 h-4" /> Approve & Apply
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={actionLoadingId === rec.id}
                            onClick={() => handleReject(rec)}
                          >
                            <XCircle className="w-4 h-4" /> Reject
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {resolvedRecs.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Recent Decisions
                  </p>
                  {resolvedRecs.slice(0, 3).map((rec) => (
                    <div key={rec.id} className="flex items-center justify-between text-xs py-1">
                      <span className="truncate text-slate-600 dark:text-slate-300">{rec.title}</span>
                      <Badge tone={rec.status === 'approved' ? 'success' : 'neutral'}>{rec.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* AI Habit Suggestions */}
          {suggestedHabits.length > 0 && (
            <Card className="rounded-3xl overflow-hidden border-[#F59E0B]/30">
              <CardHeader className="bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-950/25 dark:to-slate-900 border-b border-amber-100/70 dark:border-slate-800 pb-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Lightbulb className="w-5 h-5 text-[#F59E0B]" />
                    Suggested Habits
                  </CardTitle>
                  <CardDescription>1-click add to your daily habit list</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 pt-4">
                {suggestedHabits.map((sug, i) => {
                  const name = sug.name || sug.title
                  const added = addedHabitNames[name]
                  const catStyle = getCategoryStyle(sug.category_slug || '')
                  return (
                    <div
                      key={name || i}
                      className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 ${catStyle.surface}`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">{name}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {sug.description || sug.reason}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={added ? 'success' : 'secondary'}
                        disabled={added}
                        onClick={() => handleAddSuggestedHabit(sug)}
                      >
                        {added ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        {added ? 'Added' : 'Add'}
                      </Button>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          )}

          {/* Weekly Improvement Plan */}
          {planObj && (
            <Card className="rounded-3xl overflow-hidden border-[#10B981]/30">
              <CardHeader className="bg-gradient-to-r from-[#ECFDF5] to-cyan-50 dark:from-emerald-950/25 dark:to-cyan-950/20 border-b border-emerald-100/70 dark:border-slate-800 pb-4">
                <CardTitle className="flex items-center gap-2">
                  <ListChecks className="w-5 h-5 text-[#10B981]" />
                  Weekly Improvement Plan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-sm text-slate-700 dark:text-slate-300">
                {(planObj.summary || planObj.content) && (
                  <p className="whitespace-pre-line leading-relaxed text-xs sm:text-sm">
                    {planObj.summary || planObj.content}
                  </p>
                )}
                {Array.isArray(planObj.focus_areas) && planObj.focus_areas.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                      Key Focus Areas
                    </p>
                    {planObj.focus_areas.map((fa, idx) => (
                      <div
                        key={idx}
                        className="text-xs p-2.5 rounded-xl bg-[#ECFDF5]/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40"
                      >
                        • {fa}
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(planObj.daily_themes || planObj.days) && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B82F6]">
                      7-Day Blueprint
                    </p>
                    {(planObj.daily_themes || planObj.days).map((item, idx) => (
                      <div
                        key={idx}
                        className="text-xs p-2.5 rounded-xl bg-[#EFF6FF]/70 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40"
                      >
                        <strong>{item.day || item.title || `Day ${idx + 1}`}:</strong>{' '}
                        {item.focus || item.action || item.summary || ''}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
