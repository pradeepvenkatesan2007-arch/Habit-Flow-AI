from typing import List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import utcnow
from app.models.ai import AIRecommendation
from app.models.user import User
from app.schemas.ai import (
    AIChatRequest,
    AIChatResponse,
    AIRecommendationOut,
    ApproveRecommendationRequest,
)
from app.services.ai_assistant import (
    approve_recommendation,
    generate_weekly_improvement_plan,
    run_ai_chat,
    suggest_personalized_habits,
)

router = APIRouter(prefix="/api/ai", tags=["AI Personal Assistant"])


@router.post("/chat", response_model=AIChatResponse)
def ai_chat(
    payload: AIChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = run_ai_chat(db, current_user, payload.message, payload.target_date)
    return AIChatResponse(
        reply=result["reply"],
        recommendation=(
            AIRecommendationOut.model_validate(result["recommendation"])
            if result["recommendation"] is not None
            else None
        ),
        recommendations=[AIRecommendationOut.model_validate(r) for r in result["recommendations"]],
        proposed_changes=result["proposed_changes"],
        context_summary=result["context_summary"],
    )


@router.get("/recommendations", response_model=List[AIRecommendationOut])
def list_recommendations(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(AIRecommendation).filter(AIRecommendation.user_id == current_user.id)
    if status_filter:
        q = q.filter(AIRecommendation.status == status_filter)
    return q.order_by(AIRecommendation.created_at.desc()).all()


@router.post("/recommendations/{rec_id}/approve")
def approve_ai_recommendation(
    rec_id: str,
    payload: Optional[ApproveRecommendationRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(AIRecommendation)
        .filter(AIRecommendation.id == rec_id, AIRecommendation.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="AI recommendation not found.",
        )
    if rec.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Recommendation is already {rec.status}.",
        )

    allow_overlap = payload.allow_overlap if payload else False
    conflicts, applied = approve_recommendation(db, current_user, rec, allow_overlap=allow_overlap)
    if conflicts is not None:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={
                "detail": "Applying this recommendation conflicts with an existing schedule activity.",
                "conflicts": conflicts,
            },
        )

    return {
        "recommendation": AIRecommendationOut.model_validate(rec),
        "applied_changes": applied,
    }


@router.post("/recommendations/{rec_id}/reject", response_model=AIRecommendationOut)
def reject_ai_recommendation(
    rec_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(AIRecommendation)
        .filter(AIRecommendation.id == rec_id, AIRecommendation.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="AI recommendation not found.",
        )
    if rec.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Recommendation is already {rec.status}.",
        )

    rec.status = "rejected"
    rec.resolved_at = utcnow()
    db.commit()
    db.refresh(rec)
    return rec


@router.post("/suggest-habits")
def ai_suggest_habits(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = suggest_personalized_habits(db, current_user)
    return {
        "suggestions": res["suggestions"],
        "recommendation": (
            AIRecommendationOut.model_validate(res["recommendation"])
            if res["recommendation"] is not None
            else None
        ),
    }


@router.post("/weekly-plan")
def ai_weekly_plan(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = generate_weekly_improvement_plan(db, current_user)
    return {
        "plan": res["plan"],
        "recommendation": AIRecommendationOut.model_validate(res["recommendation"]),
    }
