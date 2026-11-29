"""Persistent alert management routes."""
from fastapi import APIRouter, HTTPException, Depends, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, timezone

from database import get_db
from dependencies import require_user, require_admin
from models.alert import Alert
from models.audit_log import AuditLog

router = APIRouter(tags=["Alerts"])

VALID_SEVERITIES = {"low", "moderate", "high", "critical"}
VALID_STATUSES = {"active", "expired", "resolved"}
VALID_TYPES = {"flood", "cyclone", "heatwave", "earthquake", "landslide", "storm", "other"}


class AlertBase(BaseModel):
    disaster_type: str = Field(pattern="^(flood|cyclone|heatwave|earthquake|landslide|storm|other)$")
    severity: str = Field(pattern="^(low|moderate|high|critical)$")
    location_name: str = Field(min_length=2, max_length=200)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    onset_time: datetime
    expires_at: Optional[datetime] = None
    description: Optional[str] = None
    source: Optional[str] = "admin"
    affected_population: Optional[int] = Field(default=None, ge=0)


class AlertCreate(AlertBase):
    pass


class AlertUpdate(BaseModel):
    disaster_type: Optional[str] = Field(default=None, pattern="^(flood|cyclone|heatwave|earthquake|landslide|storm|other)$")
    severity: Optional[str] = Field(default=None, pattern="^(low|moderate|high|critical)$")
    location_name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    onset_time: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    description: Optional[str] = None
    source: Optional[str] = None
    affected_population: Optional[int] = Field(default=None, ge=0)
    status: Optional[str] = Field(default=None, pattern="^(active|expired|resolved)$")


class AlertOut(BaseModel):
    id: int
    disaster_type: str
    severity: str
    location_name: str
    lat: float
    lng: float
    onset_time: str
    expires_at: Optional[str] = None
    resolved_at: Optional[str] = None
    description: Optional[str] = None
    status: str
    source: str
    affected_population: Optional[int] = None
    created_at: str

    class Config:
        from_attributes = True


def _iso(dt):
    return dt.isoformat() if dt else None


def _serialize(alert: Alert) -> dict:
    return {
        "id": alert.id,
        "disaster_type": alert.disaster_type,
        "severity": alert.severity,
        "location_name": alert.location_name,
        "lat": alert.lat,
        "lng": alert.lng,
        "onset_time": _iso(alert.onset_time),
        "expires_at": _iso(alert.expires_at),
        "resolved_at": _iso(alert.resolved_at),
        "description": alert.description,
        "status": alert.status,
        "source": alert.source,
        "affected_population": alert.affected_population,
        "created_at": _iso(alert.created_at),
    }


def _audit(db, user, action, entity_id, details):
    db.add(AuditLog(
        user_id=user.id,
        user_role=user.role,
        action=action,
        entity_type="alert",
        entity_id=str(entity_id),
        details=details,
        ip_address="client",
    ))
    db.commit()


@router.get("", response_model=List[AlertOut])
def list_alerts(
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
    include_inactive: bool = Query(False, description="Include expired/resolved alerts"),
    severity: Optional[str] = Query(None),
    disaster_type: Optional[str] = Query(None),
):
    """List alerts. Citizens see active alerts; responders/admins may include inactive."""
    query = db.query(Alert)
    if not include_inactive:
        query = query.filter(Alert.status == "active")
    if severity:
        query = query.filter(Alert.severity == severity)
    if disaster_type:
        query = query.filter(Alert.disaster_type == disaster_type)
    alerts = query.order_by(Alert.created_at.desc()).all()
    return [_serialize(a) for a in alerts]


@router.get("/{alert_id}", response_model=AlertOut)
def get_alert(
    alert_id: int,
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return _serialize(alert)


@router.post("", response_model=AlertOut, status_code=status.HTTP_201_CREATED)
def create_alert(
    data: AlertCreate,
    current_user = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only: create a new disaster alert."""
    alert = Alert(
        disaster_type=data.disaster_type,
        severity=data.severity,
        location_name=data.location_name,
        lat=data.lat,
        lng=data.lng,
        onset_time=data.onset_time,
        expires_at=data.expires_at,
        description=data.description,
        source=data.source or "admin",
        affected_population=data.affected_population,
        status="active",
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    _audit(db, current_user, "alert_create", alert.id, f"{data.disaster_type}/{data.severity} at {data.location_name}")
    return _serialize(alert)


@router.put("/{alert_id}", response_model=AlertOut)
def update_alert(
    alert_id: int,
    data: AlertUpdate,
    current_user = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only: update an existing alert."""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(alert, field, value)
    db.commit()
    db.refresh(alert)
    _audit(db, current_user, "alert_update", alert.id, str(update_data))
    return _serialize(alert)


@router.delete("/{alert_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alert(
    alert_id: int,
    current_user = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only: delete an alert."""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    db.delete(alert)
    db.commit()
    _audit(db, current_user, "alert_delete", alert_id, "deleted")
    return None
