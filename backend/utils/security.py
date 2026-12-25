"""Security utilities: password hashing, JWT tokens, role-based authorization."""
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from dotenv import dotenv_values, load_dotenv
from jose import JWTError, jwt
from passlib.context import CryptContext

load_dotenv()

# ============================================================
# ENVIRONMENT & SECRET KEY CONFIGURATION
# ============================================================
# In production (ENVIRONMENT=production), SECRET_KEY MUST be set via environment variable.
# In development (ENVIRONMENT=development), a secure random key is generated at startup
# and persisted to .env.development for consistency across restarts.
# In testing (ENVIRONMENT=testing), a fixed test key is used.

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()

def _get_or_generate_secret_key() -> str:
    """
    Get or generate a secure SECRET_KEY based on environment.
    
    Production: Must be set via SECRET_KEY env var (no default).
    Development: Auto-generates and persists to .env.development if not set.
    Testing: Uses fixed test key from env or default.
    """
    env_secret = os.getenv("SECRET_KEY")
    
    if ENVIRONMENT == "production":
        if not env_secret:
            raise RuntimeError(
                "SECRET_KEY must be set in production environment. "
                "Generate with: openssl rand -hex 32"
            )
        if len(env_secret.strip()) < 32 or env_secret.startswith(("dev-insecure-", "your-generated-", "test-secret-")):
            raise RuntimeError("Insecure default SECRET_KEY not allowed in production")
        return env_secret
    
    if ENVIRONMENT == "testing":
        return env_secret or "test-secret-key-do-not-use-in-production"
    
    # Development: use env var if set, otherwise generate and persist
    if env_secret and env_secret != "dev-insecure-change-me":
        return env_secret
    
    saved = dotenv_values(".env.development").get("SECRET_KEY")
    if saved and len(saved) >= 32:
        return saved
    # Generate a secure random key for development
    dev_key = secrets.token_hex(32)
    
    # Persist to .env.development for consistency across restarts
    try:
        env_dev_path = ".env.development"
        existing_content = ""
        if os.path.exists(env_dev_path):
            with open(env_dev_path, "r") as f:
                existing_content = f.read()
        
        # Update or add SECRET_KEY line
        lines = existing_content.splitlines()
        secret_key_found = False
        for i, line in enumerate(lines):
            if line.startswith("SECRET_KEY="):
                lines[i] = f"SECRET_KEY={dev_key}"
                secret_key_found = True
                break
        
        if not secret_key_found:
            lines.append(f"SECRET_KEY={dev_key}")
        
        with open(env_dev_path, "w", opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
            f.write("\n".join(lines) + "\n")
    except Exception:
        # If we can't persist, still use the generated key for this session
        pass
    
    import warnings
    warnings.warn(
        "Generated secure development SECRET_KEY. "
        "Set SECRET_KEY in .env.development to persist across restarts.",
        RuntimeWarning,
        stacklevel=2
    )
    return dev_key


SECRET_KEY = _get_or_generate_secret_key()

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
