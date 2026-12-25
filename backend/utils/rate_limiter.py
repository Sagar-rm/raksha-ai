"""Rate limiting utilities with Redis backend and production-safe defaults."""
import os
import time
import logging
from typing import Optional, Tuple

try:
    import redis.asyncio as redis
    REDIS_AVAILABLE = True
except ImportError:
    REDIS_AVAILABLE = False
    redis = None

logger = logging.getLogger(__name__)

# Test mode: bypass rate limiting entirely (only for automated tests)
TEST_MODE = os.getenv("TEST_MODE", "false").lower() == "true"

# Production mode: fail fast if Redis unavailable
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
IS_PRODUCTION = ENVIRONMENT != "development"


class RateLimiterUnavailable(Exception):
    """Raised when rate limiter is unavailable in production."""
    def __init__(self, message: str = "Rate limiting service unavailable"):
        self.message = message
        super().__init__(self.message)


class RateLimiter:
    """
    Rate limiter with Redis backend. In production, Redis is REQUIRED.

    - Development: In-memory fallback allowed with explicit warning
    - Production: Redis REQUIRED - fails fast if unavailable
    - TEST_MODE: All checks pass (for automated tests only)
    """

    def __init__(self, prefix: str = "ratelimit"):
        self.prefix = prefix
        self._redis: Optional[redis.Redis] = None
        self._memory_store: dict = {}
        self._use_redis = False
        self._redis_url = os.getenv("REDIS_URL")
        self._initialized = False

    async def initialize(self) -> bool:
        """Initialize Redis connection. Returns True if Redis is available."""
        if TEST_MODE:
            logger.info("Rate limiter in TEST_MODE - all checks will pass")
            self._initialized = True
            return True

        if not REDIS_AVAILABLE:
            msg = "redis-py not installed"
            if IS_PRODUCTION:
                logger.critical(f"{msg}. Rate limiting REQUIRED in production.")
                raise RuntimeError(f"Production startup failed: {msg}. Install redis-py and configure REDIS_URL.")
            logger.warning(f"{msg}. Rate limiting will use in-memory fallback (development only).")
            self._initialized = True
            return False

        if not self._redis_url:
            msg = "REDIS_URL not configured"
            if IS_PRODUCTION:
                logger.critical(f"{msg}. Rate limiting REQUIRED in production.")
                raise RuntimeError(f"Production startup failed: {msg}. Set REDIS_URL environment variable.")
            logger.warning(f"{msg}. Rate limiting will use in-memory fallback (development only).")
            self._initialized = True
            return False

        try:
            self._redis = redis.from_url(self._redis_url, encoding="utf-8", decode_responses=True)
            # Test connection
            await self._redis.ping()
            self._use_redis = True
            self._initialized = True
            logger.info("Rate limiter initialized with Redis backend")
            return True
        except Exception as e:
            msg = f"Failed to connect to Redis ({type(e).__name__})"
            if IS_PRODUCTION:
                logger.critical(f"{msg}. Production startup failed.")
                raise RuntimeError("Production startup failed: cannot connect to Redis.") from None
            logger.warning(f"{msg}. Falling back to in-memory rate limiting (development only).")
            self._initialized = True
            return False

    async def close(self):
        """Close Redis connection."""
        if self._redis:
            await self._redis.close()
            self._redis = None
            self._use_redis = False

    def _get_key(self, identifier: str) -> str:
        return f"{self.prefix}:{identifier}"

    async def check_rate_limit(
        self,
        identifier: str,
        max_requests: int,
        window_seconds: int,
    ) -> Tuple[bool, int, int]:
        """
        Check if the identifier is within rate limits.

        Returns:
            (allowed: bool, current_count: int, ttl_seconds: int)

        Raises:
            RateLimiterUnavailable: In production if Redis is unavailable
        """
        if TEST_MODE:
            return True, 1, window_seconds

        if not self._initialized:
            raise RateLimiterUnavailable("Rate limiter not initialized")

        if self._use_redis and self._redis:
            return await self._check_redis(identifier, max_requests, window_seconds)

        # No Redis available
        if IS_PRODUCTION:
            # In production, we NEVER silently fall back to in-memory
            logger.critical("Rate limiter called without Redis in production")
            raise RateLimiterUnavailable("Shared rate limiting unavailable - Redis not connected")

        # Development fallback with explicit warning
        logger.warning("Rate limit check using in-memory fallback (development only)")
        return await self._check_memory(identifier, max_requests, window_seconds)

    async def _check_redis(
        self,
        identifier: str,
        max_requests: int,
        window_seconds: int,
    ) -> Tuple[bool, int, int]:
        key = self._get_key(identifier)
        now = time.time()
        window_start = now - window_seconds

        try:
            async with self._redis.pipeline(transaction=True) as pipe:
                # Remove expired entries
                pipe.zremrangebyscore(key, 0, window_start)
                # Count current requests
                pipe.zcard(key)
                # Add current request
                pipe.zadd(key, {str(now): now})
                # Set expiry
                pipe.expire(key, window_seconds + 1)
                results = await pipe.execute()

            current_count = results[1] + 1  # +1 for the request we just added
            ttl = window_seconds

            if current_count > max_requests:
                # Remove the request we just added since it's over limit
                await self._redis.zrem(key, str(now))
                return False, current_count - 1, ttl

            return True, current_count, ttl
        except Exception as e:
            logger.error(f"Redis rate limit check failed: {e}")
            if IS_PRODUCTION:
                self._use_redis = False
                raise RateLimiterUnavailable("Redis connection failed during rate limit check")
            logger.warning("Redis check failed, falling back to memory (development only)")
            return await self._check_memory(identifier, max_requests, window_seconds)

    async def _check_memory(
        self,
        identifier: str,
        max_requests: int,
        window_seconds: int,
    ) -> Tuple[bool, int, int]:
        """In-memory rate limit check (development only)."""
        if IS_PRODUCTION:
            raise RateLimiterUnavailable("In-memory rate limiting not allowed in production")

        key = self._get_key(identifier)
        now = time.time()
        window_start = now - window_seconds

        if key not in self._memory_store:
            self._memory_store[key] = []

        # Clean expired entries
        self._memory_store[key] = [ts for ts in self._memory_store[key] if ts > window_start]

        current_count = len(self._memory_store[key])

        if current_count >= max_requests:
            ttl = int(window_seconds - (now - self._memory_store[key][0])) if self._memory_store[key] else window_seconds
            return False, current_count, max(ttl, 1)

        self._memory_store[key].append(now)
        ttl = window_seconds
        return True, current_count + 1, ttl

    async def reset(self, identifier: str) -> bool:
        """Reset rate limit for an identifier."""
        if TEST_MODE:
            return True
        key = self._get_key(identifier)
        if self._use_redis and self._redis:
            try:
                await self._redis.delete(key)
                return True
            except Exception:
                pass
        if key in self._memory_store:
            del self._memory_store[key]
        return True

    async def reset_all(self) -> bool:
        """Reset all rate limits (for testing)."""
        if TEST_MODE:
            return True
        if self._use_redis and self._redis:
            try:
                pattern = f"{self.prefix}:*"
                async for key in self._redis.scan_iter(match=pattern):
                    await self._redis.delete(key)
                return True
            except Exception:
                pass
        self._memory_store.clear()
        return True


# Global rate limiter instances
_login_limiter = RateLimiter("login")
_register_limiter = RateLimiter("register")
_general_limiter = RateLimiter("api")
_vani_limiter = RateLimiter("vani")


async def init_rate_limiters() -> dict:
    """Initialize all rate limiters. Returns status dict.
    
    In production, raises RuntimeError if Redis is unavailable.
    """
    try:
        login_ok = await _login_limiter.initialize()
        register_ok = await _register_limiter.initialize()
        general_ok = await _general_limiter.initialize()
        vani_ok = await _vani_limiter.initialize()
    except RuntimeError:
        # Re-raise production startup failures
        raise

    return {
        "login": login_ok,
        "register": register_ok,
        "general": general_ok,
        "vani": vani_ok,
        "redis_available": REDIS_AVAILABLE and (_login_limiter._use_redis or _register_limiter._use_redis or _general_limiter._use_redis or _vani_limiter._use_redis),
    }


async def close_rate_limiters():
    """Close all rate limiter connections."""
    await _login_limiter.close()
    await _register_limiter.close()
    await _general_limiter.close()
    await _vani_limiter.close()


async def reset_all_rate_limits():
    """Reset all rate limits (for testing)."""
    await _login_limiter.reset_all()
    await _register_limiter.reset_all()
    await _general_limiter.reset_all()
    await _vani_limiter.reset_all()


async def check_login_rate_limit(identifier: str) -> Tuple[bool, int, int]:
    """Check login rate limit: 10 attempts per 5 minutes."""
    return await _login_limiter.check_rate_limit(identifier, max_requests=10, window_seconds=300)


async def check_register_rate_limit(identifier: str) -> Tuple[bool, int, int]:
    """Check registration rate limit: 5 attempts per 15 minutes."""
    return await _register_limiter.check_rate_limit(identifier, max_requests=5, window_seconds=900)


async def check_general_rate_limit(identifier: str, max_requests: int = 100, window_seconds: int = 60) -> Tuple[bool, int, int]:
    """Check general API rate limit."""
    return await _general_limiter.check_rate_limit(identifier, max_requests, window_seconds)


async def check_vani_rate_limit(identifier: str, max_requests: int = 20, window_seconds: int = 60) -> Tuple[bool, int, int]:
    """Check VANI AI rate limit: 20 requests per 60 seconds per identifier by default."""
    return await _vani_limiter.check_rate_limit(identifier, max_requests, window_seconds)
