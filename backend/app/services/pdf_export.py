from io import BytesIO
from typing import Any, Dict

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.models.ai import ProductivityReport
from app.models.user import User, UserProfile
from app.models.wellness import Goal
from app.services.analytics import build_dashboard_summary, build_detailed_analytics


def build_analytics_pdf(db: Session, user: User) -> bytes:
    """Render a structured HabitFlow AI productivity & habit progress PDF via ReportLab."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    dashboard = build_dashboard_summary(db, user)
    detailed = build_detailed_analytics(db, user, range_key="7d")
    goals = db.query(Goal).filter(Goal.user_id == user.id).order_by(Goal.created_at.desc()).limit(6).all()
    latest_report = (
        db.query(ProductivityReport)
        .filter(ProductivityReport.user_id == user.id)
        .order_by(ProductivityReport.created_at.desc())
        .first()
    )

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title="HabitFlow AI Progress Report",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "HabitFlowTitle",
        parent=styles["Heading1"],
        fontSize=20,
        textColor=colors.HexColor("#4f46e5"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "HabitFlowSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#475569"),
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "HabitFlowSection",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#1e293b"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = styles["Normal"]

    display_name = profile.full_name if profile and profile.full_name else user.email
    occupation = profile.occupation if profile and profile.occupation else "HabitFlow Member"

    story = [
        Paragraph("HabitFlow AI — Productivity & Habit Progress Report", title_style),
        Paragraph(
            f"Member: <b>{display_name}</b> ({occupation}) &nbsp;|&nbsp; "
            f"Period: {detailed['period_start']} to {detailed['period_end']}",
            subtitle_style,
        ),
    ]

    # Key Metrics Table
    summary_m: Dict[str, Any] = detailed["summary_metrics"]
    kpi_data = [
        ["Metric", "Value", "Metric", "Value"],
        [
            "Productivity Score",
            f"{dashboard['productivity_score']} / 100",
            "Current / Longest Streak",
            f"{dashboard['current_streak']}d / {dashboard['longest_streak']}d",
        ],
        [
            "Level & XP",
            f"Level {dashboard['level']} ({dashboard['xp_points']} XP)",
            "Today Habit Rate",
            f"{dashboard['today_completion_percent']}% ({dashboard['habits_completed_today']}/{dashboard['total_active_habits']})",
        ],
        [
            "7-Day Completions",
            str(summary_m["total_habit_completions"]),
            "7-Day Tasks & Focus",
            f"{summary_m['total_tasks_completed']} tasks / {summary_m['total_focus_minutes']}m focus",
        ],
    ]
    kpi_table = Table(kpi_data, colWidths=[1.7 * inch, 1.8 * inch, 1.8 * inch, 1.8 * inch])
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4f46e5")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#f8fafc")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(kpi_table)
    story.append(Spacer(1, 10))

    # AI Summary
    if latest_report and latest_report.ai_summary:
        story.append(Paragraph("AI Progress Summary", section_style))
        story.append(Paragraph(latest_report.ai_summary, body_style))

    # Habit Consistency Table
    consistent = detailed["most_consistent_habits"]
    story.append(Paragraph("Habit Performance (Last 7 Days)", section_style))
    if consistent:
        h_rows = [["Habit", "Category", "Completions", "Rate", "Streak"]]
        for h in consistent:
            h_rows.append(
                [
                    h["name"][:32],
                    h["category"][:22],
                    str(h["completions_in_range"]),
                    f"{h['completion_rate']}%",
                    f"{h['current_streak']}d",
                ]
            )
        h_table = Table(h_rows, colWidths=[2.2 * inch, 1.8 * inch, 1.0 * inch, 1.0 * inch, 1.1 * inch])
        h_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(h_table)
    else:
        story.append(Paragraph("No active habits tracked during this window yet.", body_style))

    # Goals Progress
    story.append(Paragraph("Active & Recent Goals", section_style))
    if goals:
        g_rows = [["Goal", "Term", "Status", "Progress"]]
        for g in goals:
            g_rows.append([g.title[:40], g.term.replace("_", " "), g.status, f"{g.progress_percent}%"])
        g_table = Table(g_rows, colWidths=[3.3 * inch, 1.3 * inch, 1.2 * inch, 1.3 * inch])
        g_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#334155")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(g_table)
    else:
        story.append(Paragraph("No goals created yet. Add short-term or long-term goals in Wellness.", body_style))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
