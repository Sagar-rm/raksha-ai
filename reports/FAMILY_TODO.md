# Family Management Module — Implementation Task List

- [ ] Create FamilyMessage model (models/family_message.py)
- [ ] Update models/__init__.py to export FamilyMessage
- [ ] Update database.py init_db to import family_message model
- [ ] Rewrite backend/routes/family.py: add GET /api/family/my, enforce one-family-per-user, add transfer-ownership, delete-family, messages endpoints, rate-limit invalid join codes
- [ ] Update frontend/src/services/familyService.js with new functions
- [ ] Rewrite frontend/src/pages/Family/Family.jsx with full UI (create/join, member mgmt, chat, location sharing, transfer, delete)
- [ ] Backend tests + frontend tests + production build
- [ ] Multi-user integration test (isolated temp DB)
- [ ] Browser verification
- [ ] Generate FAMILY_MODULE_FINAL_REPORT.md