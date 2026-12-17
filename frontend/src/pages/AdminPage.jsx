import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import {
  ShieldCheck,
  Users,
  Activity,
  Sparkles,
  Tag,
  Bug,
  Megaphone,
  Plus,
  Trash2,
  Edit3,
  Lock,
} from 'lucide-react'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  Textarea,
  Select,
  Toggle,
  Badge,
  Modal,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from '../components/ui'
import { adminApi, extractApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { priorityTone, getCategoryStyle } from '../lib/formatters'

const BAR_COLORS = ['#6C4CF1', '#3B82F6', '#EC4899', '#06B6D4', '#10B981', '#F59E0B']

const EMPTY_CATEGORY = {
  name: '',
  slug: '',
  icon: 'sparkles',
  color: '#6C4CF1',
  description: '',
}

const EMPTY_ANNOUNCEMENT = {
  title: '',
  message: '',
  level: 'info',
  is_active: true,
  expires_at: '',
}

export function AdminPage() {
  const { user } = useAuth()
  const { isDark } = useTheme()
  const { success, error: toastError } = useToast()

  const [activeTab, setActiveTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [stats, setStats] = useState(null)
  const [categories, setCategories] = useState([])
  const [issues, setIssues] = useState([])
  const [announcements, setAnnouncements] = useState([])

  const [catModalOpen, setCatModalOpen] = useState(false)
  const [editingCat, setEditingCat] = useState(null)
  const [catForm, setCatForm] = useState(EMPTY_CATEGORY)
  const [savingCat, setSavingCat] = useState(false)

  const [issueModalOpen, setIssueModalOpen] = useState(false)
  const [editingIssue, setEditingIssue] = useState(null)
  const [issueForm, setIssueForm] = useState({ status: 'open', severity: 'medium', admin_notes: '' })
  const [savingIssue, setSavingIssue] = useState(false)
  const [issueStatusFilter, setIssueStatusFilter] = useState('all')

  const [annModalOpen, setAnnModalOpen] = useState(false)
  const [annForm, setAnnForm] = useState(EMPTY_ANNOUNCEMENT)
  const [savingAnn, setSavingAnn] = useState(false)

  const loadAdminData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [statsRes, catsRes, issuesRes, annRes] = await Promise.all([
        adminApi.getStats(),
        adminApi.listCategories(),
        adminApi.listIssues(),
        adminApi.listAnnouncements(),
      ])
      setStats(statsRes)
      setCategories(Array.isArray(catsRes) ? catsRes : [])
      setIssues(Array.isArray(issuesRes) ? issuesRes : [])
      setAnnouncements(Array.isArray(annRes) ? annRes : [])
    } catch (err) {
      setError(extractApiError(err, 'Failed to load Admin Console data.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminData()
    } else {
      setLoading(false)
    }
  }, [user?.role, loadAdminData])

  const aiFeatureChartData = useMemo(() => {
    const byFeature = stats?.ai_usage?.by_feature || {}
    return Object.entries(byFeature).map(([feature, calls]) => ({
      feature: feature.replace(/_/g, ' '),
      calls,
    }))
  }, [stats])

  const filteredIssues = useMemo(() => {
    if (issueStatusFilter === 'all') return issues
    return issues.filter((i) => i.status === issueStatusFilter)
  }, [issues, issueStatusFilter])

  const openCreateCat = () => {
    setEditingCat(null)
    setCatForm(EMPTY_CATEGORY)
    setCatModalOpen(true)
  }

  const openEditCat = (cat) => {
    setEditingCat(cat)
    setCatForm({
      name: cat.name || '',
      slug: cat.slug || '',
      icon: cat.icon || 'sparkles',
      color: cat.color || '#6C4CF1',
      description: cat.description || '',
    })
    setCatModalOpen(true)
  }

  const handleSaveCategory = async (e) => {
    e.preventDefault()
    if (!catForm.name.trim()) return
    setSavingCat(true)
    try {
      if (editingCat) {
        await adminApi.updateCategory(editingCat.id, {
          name: catForm.name.trim(),
          icon: catForm.icon,
          color: catForm.color,
          description: catForm.description || null,
        })
        success('Category updated', catForm.name)
      } else {
        await adminApi.createCategory({
          name: catForm.name.trim(),
          slug: catForm.slug.trim() || undefined,
          icon: catForm.icon,
          color: catForm.color,
          description: catForm.description || null,
        })
        success('Category created', catForm.name)
      }
      setCatModalOpen(false)
      await loadAdminData()
    } catch (err) {
      toastError('Category save failed', extractApiError(err))
    } finally {
      setSavingCat(false)
    }
  }

  const handleDeleteCategory = async (cat) => {
    try {
      await adminApi.deleteCategory(cat.id)
      success('Category deleted', cat.name)
      await loadAdminData()
    } catch (err) {
      toastError('Delete failed', extractApiError(err))
    }
  }

  const openTriageIssue = (issue) => {
    setEditingIssue(issue)
    setIssueForm({
      status: issue.status || 'open',
      severity: issue.severity || 'medium',
      admin_notes: issue.admin_notes || '',
    })
    setIssueModalOpen(true)
  }

  const handleSaveIssue = async (e) => {
    e.preventDefault()
    if (!editingIssue) return
    setSavingIssue(true)
    try {
      await adminApi.updateIssue(editingIssue.id, issueForm)
      success('Issue updated', `${editingIssue.title} → ${issueForm.status}`)
      setIssueModalOpen(false)
      await loadAdminData()
    } catch (err) {
      toastError('Issue update failed', extractApiError(err))
    } finally {
      setSavingIssue(false)
    }
  }

  const handleCreateAnnouncement = async (e) => {
    e.preventDefault()
    if (!annForm.title.trim() || !annForm.message.trim()) return
    setSavingAnn(true)
    try {
      await adminApi.createAnnouncement({
        title: annForm.title.trim(),
        message: annForm.message.trim(),
        level: annForm.level,
        is_active: annForm.is_active,
        expires_at: annForm.expires_at ? new Date(annForm.expires_at).toISOString() : null,
      })
      success('Announcement published', annForm.title)
      setAnnModalOpen(false)
      setAnnForm(EMPTY_ANNOUNCEMENT)
      await loadAdminData()
    } catch (err) {
      toastError('Failed to publish announcement', extractApiError(err))
    } finally {
      setSavingAnn(false)
    }
  }

  const handleDeleteAnnouncement = async (ann) => {
    try {
      await adminApi.deleteAnnouncement(ann.id)
      success('Announcement removed', ann.title)
      await loadAdminData()
    } catch (err) {
      toastError('Delete failed', extractApiError(err))
    }
  }

  if (user?.role !== 'admin') {
    return (
      <EmptyState
        icon={Lock}
        title="Admin Access Required"
        description="This console is restricted to platform administrators."
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#6C4CF1] to-[#EC4899] text-white flex items-center justify-center shadow-lg shadow-[#6C4CF1]/25">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Admin Platform Console
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Platform health, AI telemetry, habit categories, reported issues, and global announcements.
            </p>
          </div>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
          {[
            { id: 'overview', label: 'Overview & AI', icon: Activity },
            { id: 'categories', label: 'Categories', icon: Tag },
            { id: 'issues', label: `Issues (${issues.filter((i) => i.status === 'open').length})`, icon: Bug },
            { id: 'announcements', label: 'Announcements', icon: Megaphone },
          ].map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === t.id
                    ? 'bg-gradient-to-r from-[#6C4CF1] to-[#EC4899] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Explicit Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#6C4CF1]/25 dark:border-purple-800/60 bg-gradient-to-r from-[#F1EDFF] to-[#FDF2F8] dark:from-purple-950/35 dark:to-pink-950/25 p-4 text-xs sm:text-sm text-purple-900 dark:text-purple-200">
        <Lock className="w-5 h-5 shrink-0 mt-0.5 text-[#6C4CF1] dark:text-purple-400" />
        <div>
          <strong className="font-bold">Privacy-Preserving Telemetry: </strong>
          {stats?.privacy_notice ||
            'Aggregated telemetry only; private user schedules, habit notes, and personal reflection journals are strictly excluded from admin views.'}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAdminData} />}

      {loading ? (
        <LoadingSpinner label="Loading admin telemetry..." />
      ) : (
        <>
          {/* TAB 1: OVERVIEW & AI USAGE */}
          {activeTab === 'overview' && stats && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-white dark:from-blue-950/25 dark:to-slate-900 border-[#3B82F6]/25">
                  <CardContent className="pt-5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#3B82F6] uppercase">
                      <span>Users</span>
                      <Users className="w-4 h-4" />
                    </div>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                      {stats.total_users}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {stats.active_users} active · {stats.onboarded_users} onboarded
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-3xl bg-gradient-to-br from-[#ECFDF5] to-white dark:from-emerald-950/25 dark:to-slate-900 border-[#10B981]/25">
                  <CardContent className="pt-5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#10B981] uppercase">
                      <span>System Health</span>
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <Badge tone={stats.system_health === 'healthy' ? 'success' : 'danger'}>
                        {stats.system_health}
                      </Badge>
                      <Badge tone="neutral">DB: {stats.database_status}</Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      {stats.open_issues_count} open issues · {stats.active_announcements_count} announcements
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-3xl bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/25 dark:to-slate-900 border-[#F59E0B]/25">
                  <CardContent className="pt-5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#F59E0B] uppercase">
                      <span>Engagement</span>
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                      {stats.total_habit_completions}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {stats.total_habits_created} habits · {stats.total_tasks_created} tasks
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-3xl bg-gradient-to-br from-[#F1EDFF] to-[#FDF2F8] dark:from-purple-950/30 dark:to-slate-900 border-[#6C4CF1]/25">
                  <CardContent className="pt-5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#6C4CF1] uppercase">
                      <span>AI Calls & Tokens</span>
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                      {stats.ai_usage?.total_calls ?? 0}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {stats.ai_usage?.total_tokens ?? 0} tokens · {stats.ai_usage?.avg_latency_ms ?? 0}ms avg
                    </p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-8 rounded-3xl overflow-hidden">
                  <CardHeader className="bg-gradient-to-r from-[#F1EDFF] to-[#EFF6FF] dark:from-purple-950/25 dark:to-blue-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div>
                      <CardTitle>AI Usage by Feature</CardTitle>
                      <CardDescription>Aggregated invocation counts across platform AI endpoints</CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4">
                    {aiFeatureChartData.length === 0 ? (
                      <EmptyState
                        title="No AI usage logs yet"
                        description="AI schedule generation, assistant chats, and weekly reports will appear here."
                      />
                    ) : (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={aiFeatureChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                            <XAxis
                              dataKey="feature"
                              tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                            />
                            <YAxis tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                                borderColor: isDark ? '#334155' : '#e2e8f0',
                                borderRadius: '12px',
                                fontSize: '12px',
                              }}
                            />
                            <Bar dataKey="calls" radius={[8, 8, 0, 0]}>
                              {aiFeatureChartData.map((_, idx) => (
                                <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="lg:col-span-4 rounded-3xl overflow-hidden">
                  <CardHeader className="bg-gradient-to-r from-[#FDF2F8] to-[#F1EDFF] dark:from-pink-950/25 dark:to-purple-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <CardTitle>AI Provider Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">Successful Calls</span>
                      <span className="font-extrabold text-[#10B981]">
                        {stats.ai_usage?.successful_calls ?? 0} / {stats.ai_usage?.total_calls ?? 0}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      {Object.entries(stats.ai_usage?.by_provider || {}).length === 0 ? (
                        <p className="text-xs text-slate-500">No provider telemetry recorded yet.</p>
                      ) : (
                        Object.entries(stats.ai_usage.by_provider).map(([provider, count]) => (
                          <div key={provider} className="flex items-center justify-between text-xs">
                            <Badge tone="purple">{provider}</Badge>
                            <span className="font-bold text-slate-700 dark:text-slate-300">{count} calls</span>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* TAB 2: CATEGORIES CRUD */}
          {activeTab === 'categories' && (
            <Card className="rounded-3xl">
              <CardHeader>
                <div>
                  <CardTitle>Habit Categories ({categories.length})</CardTitle>
                  <CardDescription>Manage global life categories available to all users</CardDescription>
                </div>
                <Button onClick={openCreateCat} className="bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6]">
                  <Plus className="w-4 h-4" /> Add Category
                </Button>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {categories.map((cat) => {
                    const style = getCategoryStyle(cat.name)
                    return (
                      <div
                        key={cat.id}
                        className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${style.surface}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color || style.hex }}
                            />
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {cat.name}
                            </h4>
                            {cat.is_default && <Badge tone="neutral">Default</Badge>}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {cat.description || cat.slug}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditCat(cat)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#6C4CF1] hover:bg-white/70 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* TAB 3: REPORTED ISSUES */}
          {activeTab === 'issues' && (
            <Card className="rounded-3xl">
              <CardHeader>
                <div>
                  <CardTitle>Reported Issues ({filteredIssues.length})</CardTitle>
                  <CardDescription>Triage bug reports and user feedback without accessing private data</CardDescription>
                </div>
                <select
                  value={issueStatusFilter}
                  onChange={(e) => setIssueStatusFilter(e.target.value)}
                  className="saas-input py-1.5 text-xs w-auto"
                >
                  <option value="all">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </CardHeader>
              <CardContent>
                {filteredIssues.length === 0 ? (
                  <EmptyState
                    icon={Bug}
                    title="No issues in this filter"
                    description="User-reported issues submitted from Settings will appear here for triage."
                  />
                ) : (
                  <div className="space-y-3">
                    {filteredIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {issue.title}
                            </h4>
                            <Badge tone={priorityTone(issue.severity)}>{issue.severity}</Badge>
                            <Badge
                              tone={
                                issue.status === 'resolved' || issue.status === 'closed'
                                  ? 'success'
                                  : issue.status === 'in_progress'
                                  ? 'brand'
                                  : 'warning'
                              }
                            >
                              {issue.status}
                            </Badge>
                            <Badge tone="neutral">{issue.category}</Badge>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{issue.description}</p>
                          {issue.admin_notes && (
                            <p className="text-xs text-[#6C4CF1] dark:text-purple-400 font-semibold">
                              Admin Note: {issue.admin_notes}
                            </p>
                          )}
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => openTriageIssue(issue)}>
                          Triage / Update
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 4: ANNOUNCEMENTS */}
          {activeTab === 'announcements' && (
            <Card className="rounded-3xl">
              <CardHeader>
                <div>
                  <CardTitle>Platform Announcements ({announcements.length})</CardTitle>
                  <CardDescription>Broadcast system notices shown in the app header banner</CardDescription>
                </div>
                <Button onClick={() => setAnnModalOpen(true)} className="bg-gradient-to-r from-[#EC4899] to-[#6C4CF1]">
                  <Plus className="w-4 h-4" /> New Announcement
                </Button>
              </CardHeader>
              <CardContent>
                {announcements.length === 0 ? (
                  <EmptyState
                    icon={Megaphone}
                    title="No platform announcements"
                    description="Create an announcement to notify active users about new features or maintenance."
                    actionLabel="Publish Announcement"
                    onAction={() => setAnnModalOpen(true)}
                  />
                ) : (
                  <div className="space-y-3">
                    {announcements.map((ann) => (
                      <div
                        key={ann.id}
                        className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">{ann.title}</h4>
                            <Badge tone={ann.level === 'warning' ? 'warning' : ann.level === 'success' ? 'success' : 'brand'}>
                              {ann.level}
                            </Badge>
                            <Badge tone={ann.is_active ? 'success' : 'neutral'}>
                              {ann.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{ann.message}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnouncement(ann)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Delete announcement"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? 'Edit Category' : 'Add Habit Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <Input
            label="Category Name"
            value={catForm.name}
            onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          {!editingCat && (
            <Input
              label="Slug (optional)"
              value={catForm.slug}
              onChange={(e) => setCatForm((f) => ({ ...f, slug: e.target.value }))}
              placeholder="auto-generated if empty"
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Icon Name"
              value={catForm.icon}
              onChange={(e) => setCatForm((f) => ({ ...f, icon: e.target.value }))}
            />
            <Input
              label="Hex Color"
              type="color"
              value={catForm.color}
              onChange={(e) => setCatForm((f) => ({ ...f, color: e.target.value }))}
            />
          </div>
          <Textarea
            label="Description"
            value={catForm.description}
            onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingCat}>
              Save Category
            </Button>
          </div>
        </form>
      </Modal>

      {/* Issue Triage Modal */}
      <Modal
        open={issueModalOpen}
        onClose={() => setIssueModalOpen(false)}
        title="Triage Issue"
        description={editingIssue?.title}
      >
        <form onSubmit={handleSaveIssue} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Status"
              value={issueForm.status}
              onChange={(e) => setIssueForm((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </Select>
            <Select
              label="Severity"
              value={issueForm.severity}
              onChange={(e) => setIssueForm((f) => ({ ...f, severity: e.target.value }))}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
          </div>
          <Textarea
            label="Admin Resolution Notes"
            value={issueForm.admin_notes}
            onChange={(e) => setIssueForm((f) => ({ ...f, admin_notes: e.target.value }))}
            rows={3}
            placeholder="Internal notes or fix status..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setIssueModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingIssue}>
              Update Issue
            </Button>
          </div>
        </form>
      </Modal>

      {/* Announcement Modal */}
      <Modal
        open={annModalOpen}
        onClose={() => setAnnModalOpen(false)}
        title="Publish Platform Announcement"
      >
        <form onSubmit={handleCreateAnnouncement} className="space-y-4">
          <Input
            label="Title"
            value={annForm.title}
            onChange={(e) => setAnnForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g., Weekly AI Reports Now Live"
            required
          />
          <Textarea
            label="Message"
            value={annForm.message}
            onChange={(e) => setAnnForm((f) => ({ ...f, message: e.target.value }))}
            rows={3}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Level"
              value={annForm.level}
              onChange={(e) => setAnnForm((f) => ({ ...f, level: e.target.value }))}
            >
              <option value="info">Info</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
            </Select>
            <Input
              label="Expires At (optional)"
              type="datetime-local"
              value={annForm.expires_at}
              onChange={(e) => setAnnForm((f) => ({ ...f, expires_at: e.target.value }))}
            />
          </div>
          <Toggle
            checked={annForm.is_active}
            onChange={(val) => setAnnForm((f) => ({ ...f, is_active: val }))}
            label="Active Immediately"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAnnModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingAnn}>
              Publish
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
