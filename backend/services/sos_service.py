"""Shared SOS service helper."""
from models.sos_request import SOSRequest

def get_active_sos(db):
    return db.query(SOSRequest).filter(SOSRequest.status.in_(["active", "responding"])).all()
