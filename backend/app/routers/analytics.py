from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.ai import ProductivityReport
from app.models.user import User
from app.services.analytics import (
    build_dashboard_summary,
    build_detailed_analytics,
    generate_productivity_report,
)
from app.services.pdf_export import build_analytics_pdf

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Reports"])


class ProductivityReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    report_type: str
    period_start: date
    period_end: date
    metrics_json: Dict[str, Any]
    ai_summary: Optional[str] = None
    created_at: datetime


class ReportGenerateRequest(BaseModel):
    report_type: Literal["weekly", "monthly"] = "weekly"


@router.get("/dashboard")
def get_dashboard_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_dashboard_summary(db, current_user)


@router.get("/detailed")
def get_detailed_analytics(
    range_key: str = Query(default="7d", alias="range"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if range_key not in ("7d", "30d"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query parameter 'range' must be '7d' or '30d'.",
        )
    return build_detailed_analytics(db, current_user, range_key=range_key)


@router.post("/reports/generate", response_model=ProductivityReportOut, status_code=status.HTTP_201_CREATED)
def create_productivity_report(
    report_type: Optional[Literal["weekly", "monthly"]] = Query(default=None),
    payload: Optional[ReportGenerateRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resolved_type = report_type or (payload.report_type if payload else "weekly")
    return generate_productivity_report(db, current_user, report_type=resolved_type)


@router.get("/reports", response_model=List[ProductivityReportOut])
def list_productivity_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(ProductivityReport)
        .filter(ProductivityReport.user_id == current_user.id)
        .order_by(ProductivityReport.created_at.desc())
        .all()
    )


@router.get("/export-pdf")
def export_analytics_pdf(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pdf_bytes = build_analytics_pdf(db, current_user)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="habitflow-report-{date.today().isoformat()}.pdf"'
        },
    )
