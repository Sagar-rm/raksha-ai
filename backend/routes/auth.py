"""Authentication routes: register, login, current user."""
import time
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

from database import get_db
from dependencies import require_user
from models.user import User
from models.audit_log import AuditLog
from utils.security import hash_password, verify_password, create_access_token

router = APIRouter(tags=["Auth"])

# In-memory rate-limit store for login attempts (simple, production should use Redis)
_login_attempts = {}


class UserRegister(BaseModel):
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    name: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=6, max_length=128)
    role: Optional[str] = "citizen"


class UserLogin(BaseModel):
    phone: Optional[str] = None
    email: Optional[str] = None
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserOut(BaseModel):
    id: int
    phone: Optional[str] = None
    email: Optional[str] = None
    name: Optional[str] = None
    role: str
    is_active: bool
    language: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


def _get_user_by_credentials(db: Session, phone: Optional[str], email: Optional[str]):
    if phone:
        return db.query(User).filter(User.phone == phone).first()
    if email:
        return db.query(User).filter(User.email == email).first()
    return None


def _audit(db: Session, user: Optional[User], action: str, entity_type: str, entity_id: str, details: str, ip: str):
    db.add(AuditLog(
        user_id=user.id if user else None,
        user_role=user.role if user else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        ip_address=ip,
    ))
    db.commit()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(data: UserRegister, db: Session = Depends(get_db)):
    """Register a new citizen/responder account."""
    if not data.phone and not data.email:
        raise HTTPException(status_code=400, detail="Phone or email is required")
    if data.role == "admin":
        raise HTTPException(
            status_code=400,
            detail="Admin accounts cannot be created through public registration.",
        )
    if data.role not in ("citizen", "responder"):
        data.role = "citizen"
    if data.phone and db.query(User).filter(User.phone == data.phone).first():
        raise HTTPException(status_code=409, detail="Phone already registered")
    if data.email and db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
        phone=data.phone,
        email=data.email,
        name=data.name,
        password_hash=hash_password(data.password),
        role=data.role,
        # Responders require admin approval before they can log in or access
        # responder-only endpoints. Citizens are active and approved immediately.
        is_active=(data.role != "responder"),
        is_approved=(data.role != "responder"),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    _audit(db, user, "user_register", "user", str(user.id), f"role={data.role}", "client")
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(
        access_token=token,
        user=UserOut.model_validate(user).model_dump(),
    )


@router.post("/login", response_model=TokenResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    """Authenticate and return a JWT access token."""
    key = data.phone or data.email or ""
    now = time.time()
    window = _login_attempts.get(key, {"count": 0, "first": now})
    if now - window["first"] > 300:
        window = {"count": 0, "first": now}
    window["count"] += 1
    _login_attempts[key] = window
    if window["count"] > 10:
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again later.")

    user = _get_user_by_credentials(db, data.phone, data.email)
    if not user or not user.password_hash:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not user.is_active:
        if user.role == "responder" and not user.is_approved:
            raise HTTPException(
                status_code=401,
                detail="Responder account pending admin approval. Please contact an administrator.",
            )
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    _audit(db, user, "user_login", "user", str(user.id), "success", "client")
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(
        access_token=token,
        user=UserOut.model_validate(user).model_dump(),
    )


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(require_user)):
    """Return the authenticated user's profile."""
    return current_user
