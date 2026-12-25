"""Notification service abstraction with SMS/push provider interfaces.

Providers are pluggable. The default "demo" provider records the notification
but does NOT send any real SMS/push message. Real delivery is marked UNAVAILABLE
unless a provider is configured with credentials.
"""
import os
import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session

from dotenv import load_dotenv
from models.notification import Notification, NotificationPreference
from models.audit_log import AuditLog

load_dotenv()


class BaseProvider:
    name = "base"

    async def send_sms(self, to: str, body: str) -> dict:
        raise NotImplementedError

    async def send_push(self, user_id: int, title: str, body: str) -> dict:
        raise NotImplementedError


class DemoProvider(BaseProvider):
    """Demo provider: records intent but never sends a real message."""
    name = "demo"

    async def send_sms(self, to: str, body: str) -> dict:
        return {
            "sent": False,
            "status": "unavailable",
            "provider": "demo",
            "message_id": None,
            "error": "No SMS provider configured. Message not delivered.",
        }

    async def send_push(self, user_id: int, title: str, body: str) -> dict:
        return {
            "sent": False,
            "status": "unavailable",
            "provider": "demo",
            "message_id": None,
            "error": "No push provider configured. Message not delivered.",
        }


# Optional real providers (initialized only when credentials are present)
class TwilioSMSProvider(BaseProvider):
    name = "twilio"

    def __init__(self):
        self.account_sid = os.getenv("TWILIO_ACCOUNT_SID")
        self.auth_token = os.getenv("TWILIO_AUTH_TOKEN")
        self.from_number = os.getenv("TWILIO_FROM_NUMBER")
        self.configured = bool(self.account_sid and self.auth_token and self.from_number)

    async def send_sms(self, to: str, body: str) -> dict:
        if not self.configured:
            return {
                "sent": False,
                "status": "unavailable",
                "provider": "twilio",
                "message_id": None,
                "error": "Twilio credentials not configured.",
            }
        try:
            from twilio.rest import Client  # type: ignore
            client = Client(self.account_sid, self.auth_token)
            msg = client.messages.create(body=body, from_=self.from_number, to=to)
            return {
                "sent": True,
                "status": "sent",
                "provider": "twilio",
                "message_id": msg.sid,
                "error": None,
            }
        except Exception:
            return {
                "sent": False,
                "status": "failed",
                "provider": "twilio",
                "message_id": None,
                "error": "SMS provider request failed.",
            }


class FCMPushProvider(BaseProvider):
    name = "fcm"

    def __init__(self):
        self.server_key = os.getenv("FCM_SERVER_KEY")
        self.configured = bool(self.server_key)

    async def send_push(self, user_id: int, title: str, body: str) -> dict:
        if not self.configured:
            return {
                "sent": False,
                "status": "unavailable",
                "provider": "fcm",
                "message_id": None,
                "error": "FCM credentials not configured.",
            }
        try:
            import httpx  # type: ignore
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    "https://fcm.googleapis.com/fcm/send",
                    headers={
                        "Authorization": f"key={self.server_key}",
                        "Content-Type": "application/json",
                    },
                    json={"to": f"/topics/user-{user_id}", "notification": {"title": title, "body": body}},
                )
                if resp.status_code == 200:
                    message_id = resp.json().get("message_id")
                    if message_id:
                        return {"sent": True, "status": "sent", "provider": "fcm", "message_id": str(message_id), "error": None}
                return {"sent": False, "status": "failed", "provider": "fcm", "message_id": None, "error": "Push request rejected."}
        except Exception:
            return {
                "sent": False,
                "status": "failed",
                "provider": "fcm",
                "message_id": None,
                "error": "Push provider request failed.",
            }


# Resolve providers based on configured credentials
_SMS_PROVIDER = TwilioSMSProvider() if os.getenv("TWILIO_ACCOUNT_SID") else DemoProvider()
_PUSH_PROVIDER = FCMPushProvider() if os.getenv("FCM_SERVER_KEY") else DemoProvider()


def get_or_create_preferences(db: Session, user_id: int) -> NotificationPreference:
    prefs = db.query(NotificationPreference).filter(NotificationPreference.user_id == user_id).first()
    if not prefs:
        prefs = NotificationPreference(user_id=user_id)
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


def record_notification(
    db: Session,
    user_id: int,
    type: str,
    channel: str,
    recipient: str,
    body: str,
    provider: str,
    status: str,
    message_id: Optional[str] = None,
    error: Optional[str] = None,
    subject: Optional[str] = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        type=type,
        channel=channel,
        provider=provider,
        recipient=recipient,
        subject=subject,
        body=body,
        status=status,
        provider_message_id=message_id,
        error_message=error,
        sent_at=datetime.now(timezone.utc) if status == "sent" else None,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif


def audit_notification(db: Session, user_id: int, action: str, details: str):
    from models.user import User
    user = db.query(User).filter(User.id == user_id).first()
    db.add(AuditLog(
        user_id=user_id,
        user_role=user.role if user else None,
        action=action,
        entity_type="notification",
        entity_id="",
        details=details,
        ip_address="client",
    ))
    db.commit()
