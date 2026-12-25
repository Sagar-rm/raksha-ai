"""Persistent alert management routes."""
from fastapi import APIRouter, HTTPException, Depends, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime, timezone
import math

from database import get_db
from dependencies import require_user, require_admin
from models.alert import Alert
from models.audit_log import AuditLog
from services.official_warnings_service import SOURCE, sync_official_warnings, OfficialWarningsError
from utils.timestamp import utc_iso

router = APIRouter(tags=["Alerts"])

VALID_SEVERITIES = {"low", "moderate", "high", "critical"}
VALID_STATUSES = {"active", "expired", "resolved"}
VALID_TYPES = {"flood", "cyclone", "heatwave", "earthquake", "landslide", "storm", "other"}

# Default geofence radius in km for location-based alert filtering
DEFAULT_ALERT_RADIUS_KM = 200


def validate_manual_alert(source, onset, expiry):
    if (source or "").strip().casefold() == SOURCE.casefold():
        raise HTTPException(409, "Official warnings are managed through synchronization.")
    if not onset or (expiry and expiry <= onset):
        raise HTTPException(422, "End time must be after start time.")


class AlertTimes(BaseModel):
    @field_validator("onset_time", "expires_at", "resolved_at", check_fields=False)
    @classmethod
    def to_storage_time(cls, value):
        if value is not None and value.tzinfo is not None:
            return value.astimezone(timezone.utc).replace(tzinfo=None)
        return value


class AlertBase(AlertTimes):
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


class AlertUpdate(AlertTimes):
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
    return utc_iso(dt)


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


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate distance between two points in km using Haversine formula."""
    R = 6371  # Earth radius in km
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2)
    return 2 * R * math.asin(math.sqrt(a))


@router.get("", response_model=List[AlertOut])
def list_alerts(
    current_user = Depends(require_user),
    db: Session = Depends(get_db),
    include_inactive: bool = Query(False, description="Include expired/resolved alerts"),
    severity: Optional[str] = Query(None),
    disaster_type: Optional[str] = Query(None),
    # Location-based filtering (optional)
    user_lat: Optional[float] = Query(None, ge=-90, le=90, description="User latitude for geofencing"),
    user_lng: Optional[float] = Query(None, ge=-180, le=180, description="User longitude for geofencing"),
    radius_km: Optional[int] = Query(DEFAULT_ALERT_RADIUS_KM, ge=1, le=1000, description="Filter radius in km"),
    nearby_only: bool = Query(False, description="Only show alerts within radius of user location"),
):
    """List alerts. Citizens see active alerts; responders/admins may include inactive.
    
    Optional location-based filtering: provide user_lat, user_lng, and nearby_only=true
    to only show alerts within radius_km of the user's location.
    """
    now = datetime.now(timezone.utc)
    query = db.query(Alert)
    if not include_inactive:
        query = query.filter(Alert.status == "active")
        # Demo/seeded alerts are not operational warnings and are excluded
        # from the live feed. Admins can still inspect/delete them with
        # include_inactive=true.
        query = query.filter(Alert.source != "demo")
    if severity:
        query = query.filter(Alert.severity == severity)
    if disaster_type:
        query = query.filter(Alert.disaster_type == disaster_type)

    alerts = query.order_by(Alert.created_at.desc()).all()

    # Enforce expiry: an alert past expires_at is not active even if status
    # was never updated. include_inactive=true keeps full history.
    if not include_inactive:
        active = []
        for alert in alerts:
            if alert.expires_at is not None:
                expires = alert.expires_at
                if expires.tzinfo is None:
                    expires = expires.replace(tzinfo=timezone.utc)
                if expires <= now:
                    continue
            active.append(alert)
        alerts = active

    # Apply location-based filtering if requested
    if nearby_only and user_lat is not None and user_lng is not None:
        filtered = []
        for alert in alerts:
            dist = _haversine_km(user_lat, user_lng, alert.lat, alert.lng)
            if dist <= radius_km:
                filtered.append(alert)
        alerts = filtered
    
    return [_serialize(a) for a in alerts]


@router.post("/official/sync")
async def sync_official_alerts(
    max_items: int = Query(8, ge=1, le=20, description="Maximum current official CAP warnings to inspect"),
    current_user=Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only: import current official NDMA SACHET CAP warnings.

    Existing official rows are matched by CAP identifier. Simulated or demo
    alerts are never created. Returns counts only.
    """
    try:
        return await sync_official_warnings(db, current_user, max_items=max_items)
    except OfficialWarningsError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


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
    validate_manual_alert(data.source, data.onset_time, data.expires_at)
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
    if alert.source == SOURCE:
        raise HTTPException(409, "Official warnings are managed through synchronization.")
    if any(v is None and k not in {"description", "affected_population", "resolved_at", "expires_at"}
           for k, v in update_data.items()):
        raise HTTPException(422, "Check your input and try again.")
    validate_manual_alert(data.source, update_data.get("onset_time", alert.onset_time),
                          update_data.get("expires_at", alert.expires_at))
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
    if alert.source == SOURCE:
        raise HTTPException(409, "Official warnings are managed through synchronization.")
    db.delete(alert)
    db.commit()
    _audit(db, current_user, "alert_delete", alert_id, "deleted")
    return None
