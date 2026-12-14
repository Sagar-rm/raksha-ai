"""Security utilities: password hashing, JWT tokens, role-based authorization."""
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
from jose import JWTError, jwt
from passlib.context import CryptContext

load_dotenv()

# SECURITY: No default SECRET_KEY in production.
# In development, a default is allowed for local usability but MUST be overridden via .env
# In production (ENVIRONMENT != development), the application will fail to start if SECRET_KEY is missing or insecure.
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
SECRET_KEY = os.getenv("SECRET_KEY")

if not SECRET_KEY or SECRET_KEY == "dev-insecure-change-me":
    if ENVIRONMENT != "development":
        raise RuntimeError("SECRET_KEY must be set to a strong value in non-development environments. Generate with: openssl rand -hex 32")
    # Development fallback - explicitly marked as insecure
    SECRET_KEY = "dev-insecure-change-me"
    import warnings
    warnings.warn("SECURITY WARNING: Using insecure default SECRET_KEY. Set SECRET_KEY in .env for production.", RuntimeWarning, stacklevel=2)

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None


def generate_user_id() -> str:
    return f"u{int(time.time() * 1000)}"
