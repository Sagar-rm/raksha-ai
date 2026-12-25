"""Notification routes with provider abstraction."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, timezone
import asyncio

from database import get_db
from dependencies import require_user, require_admin
from models.notification import Notification, NotificationPreference
from services.notification_service import (
    record_notification,
    get_or_create_preferences,
    audit_notification,
    _SMS_PROVIDER,
    _PUSH_PROVIDER,
)
from utils.timestamp import utc_iso

router = APIRouter(tags=["Notifications"])


class PreferenceOut(BaseModel):
    user_id: int
    email_enabled: bool
    sms_enabled: bool
    push_enabled: bool
    sos_alerts: bool
    disaster_alerts: bool
    family_checkins: bool
    marketing: bool

    class Config:
        from_attributes = True


class PreferenceUpdate(BaseModel):
    email_enabled: Optional[bool] = None
    sms_enabled: Optional[bool] = None
    push_enabled: Optional[bool] = None
    sos_alerts: Optional[bool] = None
    disaster_alerts: Optional[bool] = None
    family_checkins: Optional[bool] = None
    marketing: Optional[bool] = None


class NotificationOut(BaseModel):
    id: int
    user_id: int
    type: str
    channel: str
    provider: str
    recipient: str
    subject: Optional[str] = None
    body: str
    status: str
    provider_message_id: Optional[str] = None
    error_message: Optional[str] = None
    sent_at: Optional[str] = None
    created_at: str

    class Config:
        from_attributes = True


class SendSMSRequest(BaseModel):
    to: str = Field(min_length=5)
    body: str = Field(min_length=1, max_length=1600)


class SendPushRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=1600)


class ProviderStatusOut(BaseModel):
    sms_provider: str
    sms_available: bool
    push_provider: str
    push_available: bool


class NotificationMarkRead(BaseModel):
    notification_ids: List[int]


def _iso(dt):
    return utc_iso(dt)


@router.get("/preferences", response_model=PreferenceOut)
def get_preferences(current_user = Depends(require_user), db: Session = Depends(get_db)):
    """Get the authenticated user's notification preferences."""
    prefs = get_or_create_preferences(db, current_user.id)
    return prefs


@router.put("/preferences", response_model=PreferenceOut)
def update_preferences(
    data: PreferenceUpdate,
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Update the authenticated user's notification preferences."""
    prefs = get_or_create_preferences(db, current_user.id)
    update_data = data.model_dump(exclude_unset=True, exclude_none=True)
    for field, value in update_data.items():
        setattr(prefs, field, value)
    db.commit()
    db.refresh(prefs)
    return prefs


@router.get("/", response_model=List[NotificationOut])
def list_notifications(
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
):
    """List the authenticated user's notifications."""
    notifs = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [
        {
            "id": n.id,
            "user_id": n.user_id,
            "type": n.type,
            "channel": n.channel,
            "provider": n.provider,
            "recipient": n.recipient,
            "subject": n.subject,
            "body": n.body,
            "status": n.status,
            "provider_message_id": n.provider_message_id,
            "error_message": n.error_message,
            "sent_at": _iso(n.sent_at),
            "created_at": _iso(n.created_at),
        }
        for n in notifs
    ]


@router.get("/provider-status", response_model=ProviderStatusOut)
def provider_status(current_user = Depends(require_user)):
    """Return whether SMS/push providers are configured (delivery unavailable if not)."""
    return {
        "sms_provider": _SMS_PROVIDER.name,
        "sms_available": bool(getattr(_SMS_PROVIDER, "configured", False)),
        "push_provider": _PUSH_PROVIDER.name,
        "push_available": bool(getattr(_PUSH_PROVIDER, "configured", False)),
    }


@router.post("/send-sms", response_model=NotificationOut, status_code=status.HTTP_202_ACCEPTED)
async def send_sms(
    data: SendSMSRequest,
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Send an SMS via the configured provider. Demo provider never delivers."""
    prefs = get_or_create_preferences(db, current_user.id)
    if not prefs.sms_enabled:
        raise HTTPException(status_code=400, detail="SMS notifications are disabled in your preferences.")

    result = await _SMS_PROVIDER.send_sms(data.to, data.body)
    notif = record_notification(
        db=db,
        user_id=current_user.id,
        type="sos",
        channel="sms",
        recipient=data.to,
        body=data.body,
        provider=result["provider"],
        status=result["status"],
        message_id=result.get("message_id"),
        error=result.get("error"),
    )
    audit_notification(db, current_user.id, "notification_send_sms", f"status={result['status']}")
    return {
        "id": notif.id,
        "user_id": notif.user_id,
        "type": notif.type,
        "channel": notif.channel,
        "provider": notif.provider,
        "recipient": notif.recipient,
        "subject": notif.subject,
        "body": notif.body,
        "status": notif.status,
        "provider_message_id": notif.provider_message_id,
        "error_message": notif.error_message,
        "sent_at": _iso(notif.sent_at),
        "created_at": _iso(notif.created_at),
    }


@router.post("/send-push", response_model=NotificationOut, status_code=status.HTTP_202_ACCEPTED)
async def send_push(
    data: SendPushRequest,
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Send a push notification via the configured provider. Demo provider never delivers."""
    prefs = get_or_create_preferences(db, current_user.id)
    if not prefs.push_enabled:
        raise HTTPException(status_code=400, detail="Push notifications are disabled in your preferences.")

    result = await _PUSH_PROVIDER.send_push(current_user.id, data.title, data.body)
    notif = record_notification(
        db=db,
        user_id=current_user.id,
        type="system",
        channel="push",
        recipient=f"user-{current_user.id}",
        body=data.body,
        subject=data.title,
        provider=result["provider"],
        status=result["status"],
        message_id=result.get("message_id"),
        error=result.get("error"),
    )
    audit_notification(db, current_user.id, "notification_send_push", f"title={data.title}, status={result['status']}")
    return {
        "id": notif.id,
        "user_id": notif.user_id,
        "type": notif.type,
        "channel": notif.channel,
        "provider": notif.provider,
        "recipient": notif.recipient,
        "subject": notif.subject,
        "body": notif.body,
        "status": notif.status,
        "provider_message_id": notif.provider_message_id,
        "error_message": notif.error_message,
        "sent_at": _iso(notif.sent_at),
        "created_at": _iso(notif.created_at),
    }


@router.get("/admin", response_model=List[NotificationOut])
def admin_list_notifications(
    current_user = Depends(require_admin),
    db: Session = Depends(get_db),
    limit: int = Query(100, le=500),
    offset: int = Query(0, ge=0),
):
    """Admin: list all notifications."""
    notifs = (
        db.query(Notification)
        .order_by(Notification.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [
        {
            "id": n.id,
            "user_id": n.user_id,
            "type": n.type,
            "channel": n.channel,
            "provider": n.provider,
            "recipient": n.recipient,
            "subject": n.subject,
            "body": n.body,
            "status": n.status,
            "provider_message_id": n.provider_message_id,
            "error_message": n.error_message,
            "sent_at": _iso(n.sent_at),
            "created_at": _iso(n.created_at),
        }
        for n in notifs
    ]


@router.get("/unread-count")
def get_unread_count(current_user = Depends(require_user), db: Session = Depends(get_db)):
    """Get count of unread notifications for the current user."""
    count = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.read_at.is_(None),
    ).count()
    return {"unread_count": count}


@router.put("/read")
def mark_notifications_read(
    data: NotificationMarkRead,
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Mark notifications as read."""
    if not data.notification_ids:
        return {"success": True, "updated": 0}

    updated = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.id.in_(data.notification_ids),
        Notification.read_at.is_(None),
    ).update(
        {"read_at": datetime.now(timezone.utc)},
        synchronize_session=False,
    )
    db.commit()
    return {"success": True, "updated": updated}


@router.delete("/{notification_id}")
def delete_notification(
    notification_id: int,
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Delete a notification."""
    notif = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id,
    ).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    db.delete(notif)
    db.commit()
    return {"success": True, "message": "Notification deleted"}
