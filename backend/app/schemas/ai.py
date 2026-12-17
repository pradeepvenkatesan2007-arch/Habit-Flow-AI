from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class AIChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    target_date: date = Field(
        default_factory=date.today,
        validation_alias=AliasChoices("date", "target_date"),
    )


class AIRecommendationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    rec_type: str
    title: str
    content: str
    proposed_changes_json: Dict[str, Any]
    status: str
    created_at: datetime
    resolved_at: Optional[datetime] = None


class ApproveRecommendationRequest(BaseModel):
    allow_overlap: bool = False


class AIChatResponse(BaseModel):
    reply: str
    recommendation: Optional[AIRecommendationOut] = None
    recommendations: List[AIRecommendationOut] = Field(default_factory=list)
    proposed_changes: Optional[Dict[str, Any]] = None
    context_summary: Dict[str, Any] = Field(default_factory=dict)
