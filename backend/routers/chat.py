from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ai_agents.assistant import answer_aquacity_question
from backend.schemas import ChatRequest
from database.session import get_db

router = APIRouter(prefix="/api/chat", tags=["AquaCity AI Assistant"])


@router.post("", response_model=dict)
def chat_with_aquacity(payload: ChatRequest, db: Session = Depends(get_db)):
    return answer_aquacity_question(db, payload.question)
