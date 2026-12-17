import React, { useCallback, useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import {
  BarChart3,
  Download,
  Sparkles,
  Flame,
  CheckCircle2,
  Clock,
  TrendingUp,
  TrendingDown,
  FileText,
  Zap,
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
import { analyticsApi, extractApiError } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { extractArray, getCategoryStyle } from '../lib/formatters'

const PIE_COLORS = ['#6C4CF1', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#F97316']

function GradientProgressRing({ value = 0, label, sublabel, gradId, startColor, endColor }) {
  const clamped = Math.min(100, Math.max(0, Number(value) || 0))
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-soft">
      <div className="relative w-20 h-20 shrink-0">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 88 88">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={startColor} />
              <stop offset="100%" stopColor={endColor} />
            </linearGradient>
          </defs>
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            className="text-slate-100 dark:text-slate-800"
          />
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-slate-900 dark:text-white">
          {Math.round(clamped)}%
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-extrabold text-slate-900 dark:text-white">{label}</p>
        {sublabel && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sublabel}</p>}
      </div>
    </div>
  )
}

export function AnalyticsPage() {
  const { isDark } = useTheme()
  const { success, error: toastError } = useToast()

  const [range, setRange] = useState('7d')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detailed, setDetailed] = useState(null)
  const [dashboardSummary, setDashboardSummary] = useState(null)
  const [reports, setReports] = useState([])

  const [generatingReport, setGeneratingReport] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [detRes, dashRes, repRes] = await Promise.all([
        analyticsApi.getDetailed(range),
        analyticsApi.getDashboard().catch(() => null),
        analyticsApi.getReports().catch(() => []),
      ])
      setDetailed(detRes)
      setDashboardSummary(dashRes)
      setReports(extractArray(repRes, ['reports', 'items']))
    } catch (err) {
      setError(extractApiError(err, 'Unable to load analytics data.'))
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  const handleGenerateReport = async (reportType) => {
    setGeneratingReport(true)
    try {
      await analyticsApi.generateReport(reportType)
      success('AI Progress Report generated', `Saved new ${reportType} report.`)
      const repRes = await analyticsApi.getReports()
      setReports(extractArray(repRes, ['reports', 'items']))
    } catch (err) {
      toastError('Report generation failed', extractApiError(err))
    } finally {
      setGeneratingReport(false)
    }
  }

  const handleExportPdf = async () => {
    setExportingPdf(true)
    try {
      await analyticsApi.exportPdf()
      success('PDF exported', 'Your HabitFlow progress report has been downloaded.')
    } catch (err) {
      toastError('PDF export failed', extractApiError(err))
    } finally {
      setExportingPdf(false)
    }
  }

  const summaryMetrics = detailed?.summary_metrics || {}
  const trendData = detailed?.daily_series || []
  const categoryBreakdown = detailed?.category_breakdown || []
  const consistentHabits = detailed?.most_consistent_habits || []
  const needsImprovement = detailed?.needs_improvement_habits || []
  const timeSpent = detailed?.time_spent || {}

  const todayPercent = dashboardSummary?.today_completion_percent ?? summaryMetrics.overall_completion_rate ?? 0
  const overallRate = summaryMetrics.overall_completion_rate ?? 0
  const productivityScore =
    summaryMetrics.productivity_score ?? dashboardSummary?.productivity_score ?? 0
  const longestStreak = dashboardSummary?.longest_streak ?? 0
  const pendingCount = dashboardSummary?.pending_tasks_count ?? 0
  const completedCount = summaryMetrics.total_habit_completions ?? 0
  const focusMinutes = summaryMetrics.total_focus_minutes ?? timeSpent.focus_minutes ?? 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#06B6D4] to-[#3B82F6] text-white flex items-center justify-center shadow-lg shadow-[#06B6D4]/25">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Analytics & Progress Reports
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Consistency trends, category distribution, AI progress summaries, and downloadable PDFs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
            {[
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  range === opt.id
                    ? 'bg-gradient-to-r from-[#06B6D4] to-[#3B82F6] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button variant="secondary" onClick={() => handleGenerateReport('weekly')} loading={generatingReport}>
            <Sparkles className="w-4 h-4 text-[#6C4CF1]" />
            Generate Weekly AI Report
          </Button>
          <Button variant="secondary" onClick={() => handleGenerateReport('monthly')} loading={generatingReport}>
            Monthly Report
          </Button>
          <Button
            onClick={handleExportPdf}
            loading={exportingPdf}
            className="bg-gradient-to-r from-[#06B6D4] to-[#6C4CF1] hover:opacity-95"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAnalytics} />}

      {loading ? (
        <LoadingSpinner label="Analyzing your progress..." />
      ) : (
        <>
          {/* Gradient SVG Progress Rings */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <GradientProgressRing
              value={todayPercent}
              label="Today's Habit Progress"
              sublabel={`${dashboardSummary?.habits_completed_today ?? 0} of ${dashboardSummary?.total_active_habits ?? 0} habits done`}
              gradId="ring-today"
              startColor="#3B82F6"
              endColor="#6C4CF1"
            />
            <GradientProgressRing
              value={overallRate}
              label={`${range === '7d' ? '7-Day' : '30-Day'} Consistency`}
              sublabel={`${completedCount} habit completions logged`}
              gradId="ring-range"
              startColor="#06B6D4"
              endColor="#10B981"
            />
            <GradientProgressRing
              value={productivityScore}
              label="Productivity Score"
              sublabel={`${focusMinutes} min deep focus in range`}
              gradId="ring-prod"
              startColor="#EC4899"
              endColor="#F59E0B"
            />
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card className="rounded-2xl bg-gradient-to-br from-[#ECFDF5] to-white dark:from-emerald-950/25 dark:to-slate-900">
              <CardContent className="pt-5">
                <p className="text-xs font-bold text-[#10B981] uppercase flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Habit Logs
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{completedCount}</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl bg-gradient-to-br from-[#EFF6FF] to-white dark:from-blue-950/25 dark:to-slate-900">
              <CardContent className="pt-5">
                <p className="text-xs font-bold text-[#3B82F6] uppercase flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" /> Tasks Done
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                  {summaryMetrics.total_tasks_completed ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/25 dark:to-slate-900">
              <CardContent className="pt-5">
                <p className="text-xs font-bold text-[#F59E0B] uppercase flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Pending Tasks
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{pendingCount}</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl bg-gradient-to-br from-[#F1EDFF] to-white dark:from-purple-950/25 dark:to-slate-900">
              <CardContent className="pt-5">
                <p className="text-xs font-bold text-[#6C4CF1] uppercase">Focus Minutes</p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{focusMinutes}m</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl bg-gradient-to-br from-[#FDF2F8] to-white dark:from-pink-950/25 dark:to-slate-900 col-span-2 md:col-span-1">
              <CardContent className="pt-5">
                <p className="text-xs font-bold text-[#EC4899] uppercase flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" /> Best Streak
                </p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{longestStreak}d</p>
              </CardContent>
            </Card>
          </div>

          {/* Interactive Recharts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7 rounded-3xl overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-[#EFF6FF]/80 to-cyan-50/70 dark:from-blue-950/25 dark:to-cyan-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <CardTitle>Completion Trend ({range === '7d' ? 'Last 7 Days' : 'Last 30 Days'})</CardTitle>
                  <CardDescription>Daily habit completion rate (%) & focus momentum</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {trendData.length === 0 ? (
                  <EmptyState title="No trend points yet" description="Log habits or activities to chart your trend." />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="analyticsColorfulArea" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.45} />
                            <stop offset="50%" stopColor="#3B82F6" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#6C4CF1" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                        <XAxis
                          dataKey="day_label"
                          tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                        />
                        <YAxis tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }} domain={[0, 100]} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                            borderRadius: '14px',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="completion_rate"
                          name="Completion %"
                          stroke="#06B6D4"
                          strokeWidth={3}
                          fill="url(#analyticsColorfulArea)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Time Distribution Donut Chart */}
            <Card className="lg:col-span-5 rounded-3xl overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-[#F1EDFF]/80 to-[#FDF2F8]/70 dark:from-purple-950/25 dark:to-pink-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <CardTitle>Time Distribution by Category</CardTitle>
                  <CardDescription>Minutes invested across life areas</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {categoryBreakdown.length === 0 ? (
                  <EmptyState
                    title="No category distribution yet"
                    description="Complete activities and habits to see time breakdown."
                  />
                ) : (
                  <div className="h-72 w-full flex flex-col items-center">
                    <ResponsiveContainer width="100%" height="78%">
                      <PieChart>
                        <Pie
                          data={categoryBreakdown}
                          dataKey="minutes"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {categoryBreakdown.map((entry, index) => (
                            <Cell
                              key={entry.category || index}
                              fill={getCategoryStyle(entry.category).hex || PIE_COLORS[index % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                            borderRadius: '12px',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="flex flex-wrap justify-center gap-2 text-[11px]">
                      {categoryBreakdown.slice(0, 5).map((entry, idx) => (
                        <span key={entry.category || idx} className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: getCategoryStyle(entry.category).hex || PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          {entry.category}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Colorful Bar Chart: Category Minutes */}
          {categoryBreakdown.length > 0 && (
            <Card className="rounded-3xl overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-[#ECFDF5]/70 to-[#EFF6FF]/70 dark:from-emerald-950/20 dark:to-blue-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <CardTitle>Category Time & Activity Comparison</CardTitle>
                  <CardDescription>Total minutes per category over the selected range</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryBreakdown} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                      <XAxis
                        dataKey="category"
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
                      <Bar dataKey="minutes" name="Minutes" radius={[8, 8, 0, 0]}>
                        {categoryBreakdown.map((entry, idx) => (
                          <Cell
                            key={entry.category || idx}
                            fill={getCategoryStyle(entry.category).hex || PIE_COLORS[idx % PIE_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Most Consistent vs Needs Improvement */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="rounded-3xl overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-[#ECFDF5] to-teal-50/70 dark:from-emerald-950/25 dark:to-slate-900 border-b border-emerald-100/70 dark:border-slate-800 pb-4">
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[#10B981]" />
                  Most Consistent Habits
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                {consistentHabits.length === 0 ? (
                  <p className="text-sm text-slate-500">Keep completing habits to highlight your top performers.</p>
                ) : (
                  <div className="space-y-2.5">
                    {consistentHabits.map((h, i) => (
                      <div
                        key={h.id || i}
                        className="flex items-center justify-between p-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-[#ECFDF5]/70 dark:bg-emerald-950/20"
                      >
                        <div>
                          <span className="text-sm font-bold text-slate-900 dark:text-white">{h.name}</span>
                          {h.current_streak > 0 && (
                            <span className="ml-2 text-xs text-amber-600 font-semibold">🔥 {h.current_streak}d</span>
                          )}
                        </div>
                        <Badge tone="success">{h.completion_rate ?? 0}%</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-3xl overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-950/25 dark:to-slate-900 border-b border-amber-100/70 dark:border-slate-800 pb-4">
                <CardTitle className="flex items-center gap-2">
                  <TrendingDown className="w-5 h-5 text-[#F59E0B]" />
                  Needs Gentle Attention
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                {needsImprovement.length === 0 ? (
                  <p className="text-sm text-slate-500">No habits falling behind right now — great balance!</p>
                ) : (
                  <div className="space-y-2.5">
                    {needsImprovement.map((h, i) => (
                      <div
                        key={h.id || i}
                        className="flex items-center justify-between p-3 rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/20"
                      >
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{h.name}</span>
                        <Badge tone="warning">{h.completion_rate ?? 0}%</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* AI Progress Reports History */}
          <Card className="rounded-3xl overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-[#F1EDFF]/70 to-[#EFF6FF]/70 dark:from-purple-950/25 dark:to-blue-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#6C4CF1]" />
                  AI Progress Summary History
                </CardTitle>
                <CardDescription>Weekly and monthly summaries generated from your metrics</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {reports.length === 0 ? (
                <EmptyState
                  title="No saved reports yet"
                  description="Click 'Generate Weekly AI Report' above to create your first personalized summary."
                />
              ) : (
                <div className="space-y-3">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-4 rounded-2xl border border-purple-200/70 dark:border-slate-800 bg-gradient-to-r from-[#F1EDFF]/40 to-white dark:from-slate-950/40 dark:to-slate-900 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <Badge tone="purple" className="capitalize">
                            {rep.report_type || 'weekly'}
                          </Badge>
                          <span className="text-xs font-semibold text-slate-500">
                            {String(rep.period_start || '').slice(0, 10)} → {String(rep.period_end || '').slice(0, 10)}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400">
                          {rep.created_at ? new Date(rep.created_at).toLocaleDateString() : ''}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {rep.ai_summary || 'Summary generated.'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
