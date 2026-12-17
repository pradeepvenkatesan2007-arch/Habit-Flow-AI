import React from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, ArrowRight } from 'lucide-react'
import { Card, CardContent, Badge } from '../../components/ui'

export function FeaturePlaceholder({ title, description, icon: Icon = Sparkles, endpointHint }) {
  return (
    <div className="max-w-4xl mx-auto py-8">
      <Card>
        <CardContent className="p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center">
            <Icon className="w-7 h-7" />
          </div>
          <div className="flex justify-center">
            <Badge tone="brand">Module Ready for Feature Integration</Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {description}
          </p>
          {endpointHint && (
            <p className="text-xs font-mono text-slate-400 dark:text-slate-500">
              API Contract: {endpointHint}
            </p>
          )}
          <div className="pt-2 flex justify-center gap-3">
            <Link to="/settings" className="btn-secondary text-xs">
              Settings & Profile
            </Link>
            <Link to="/notifications" className="btn-primary text-xs">
              <span>Notifications</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
