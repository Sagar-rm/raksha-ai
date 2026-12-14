"""Authentication routes: register, login, current user."""
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

from database import get_db
from dependencies import require_user
from models.user import User
from models.audit_log import AuditLog
from utils.security import hash_password, verify_password, create_access_token
from utils.rate_limiter import check_login_rate_limit, check_register_rate_limit, RateLimiterUnavailable

router = APIRouter(tags=["Auth"])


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
    language: Optional[str] = "en"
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
async def register(data: UserRegister, request: Request, db: Session = Depends(get_db)):
    """Register a new citizen/responder account."""
    # Rate limiting: 5 attempts per 15 minutes per IP
    client_ip = request.client.host if request.client else "unknown"
    try:
        allowed, count, ttl = await check_register_rate_limit(f"ip:{client_ip}")
    except RateLimiterUnavailable:
        raise HTTPException(
            status_code=503,
            detail="Rate limiting service unavailable. Please try again later.",
            headers={"Retry-After": "60"},
        )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many registration attempts. Try again in {ttl} seconds.",
            headers={"Retry-After": str(ttl)},
        )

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

    _audit(db, user, "user_register", "user", str(user.id), f"role={data.role}", client_ip)
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(
        access_token=token,
        user=UserOut.model_validate(user).model_dump(),
    )


@router.post("/login", response_model=TokenResponse)
async def login(data: UserLogin, request: Request, db: Session = Depends(get_db)):
    """Authenticate and return a JWT access token."""
    # Rate limiting: 10 attempts per 5 minutes per identifier (phone/email/IP)
    client_ip = request.client.host if request.client else "unknown"
    identifier = data.phone or data.email or f"ip:{client_ip}"
    try:
        allowed, count, ttl = await check_login_rate_limit(f"login:{identifier}")
    except RateLimiterUnavailable:
        raise HTTPException(
            status_code=503,
            detail="Rate limiting service unavailable. Please try again later.",
            headers={"Retry-After": "60"},
        )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many login attempts. Try again in {ttl} seconds.",
            headers={"Retry-After": str(ttl)},
        )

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

    _audit(db, user, "user_login", "user", str(user.id), "success", client_ip)
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(
        access_token=token,
        user=UserOut.model_validate(user).model_dump(),
    )


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(require_user)):
    """Return the authenticated user's profile."""
    return current_user
