CREATE UNIQUE INDEX households_creator ON households(created_by);
CREATE UNIQUE INDEX setup_request_open ON account_requests(owner_id)
  WHERE request_type='assisted_setup' AND status IN ('requested','in_progress');
CREATE UNIQUE INDEX active_admin_package ON admin_package_grants(owner_id) WHERE status='active';
CREATE INDEX share_recipient ON continuity_invitations(recipient_id,recipient_email);
CREATE INDEX share_event_recent ON continuity_events(invitation_id,created_at DESC);

CREATE TRIGGER trial_admit BEFORE INSERT ON launch_offer_claims
WHEN NEW.offer_code='FOUNDING20_6MONTH_PRO'
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM profiles WHERE id=NEW.owner_id AND plan='free' AND onboarding_complete=1)
    THEN RAISE(ABORT,'Only verified Free accounts that have finished setup can claim.') END;
  SELECT CASE WHEN (SELECT COUNT(*) FROM continuity_founding_pro_placements)>=20
    THEN RAISE(ABORT,'All 20 Pro trial places have been claimed.') END;
END;

CREATE TRIGGER trial_activate AFTER INSERT ON launch_offer_claims
WHEN NEW.offer_code='FOUNDING20_6MONTH_PRO'
BEGIN
  INSERT INTO continuity_founding_pro_placements(claim_id) VALUES(NEW.id);
  INSERT INTO subscriptions(id,owner_id,status,plan,billing_cycle,current_period_end)
    VALUES('founding-trial-'||NEW.owner_id,NEW.owner_id,'trialing','pro','monthly',NEW.ends_at);
  UPDATE profiles SET plan='pro',billing_cycle='monthly',renewal_date=date(NEW.ends_at,'+8 hours'),grace_period_ends_at=NULL WHERE id=NEW.owner_id;
  INSERT INTO audit_events(owner_id,action,entity_type,entity_id,details,is_demo)
    VALUES(NEW.owner_id,'founding_trial_claimed','subscription',NEW.id,json_object('plan','pro','ends_at',NEW.ends_at),0);
END;

CREATE TRIGGER assets_free_cap BEFORE INSERT ON assets WHEN (SELECT plan FROM profiles WHERE id=NEW.owner_id)='free'
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM assets WHERE owner_id=NEW.owner_id)+(SELECT COUNT(*) FROM liabilities WHERE owner_id=NEW.owner_id)>=10
    THEN RAISE(ABORT,'The Free plan allows 10 asset and liability records.') END;
END;
CREATE TRIGGER liabilities_free_cap BEFORE INSERT ON liabilities WHEN (SELECT plan FROM profiles WHERE id=NEW.owner_id)='free'
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM assets WHERE owner_id=NEW.owner_id)+(SELECT COUNT(*) FROM liabilities WHERE owner_id=NEW.owner_id)>=10
    THEN RAISE(ABORT,'The Free plan allows 10 asset and liability records.') END;
END;
CREATE TRIGGER policies_free_cap BEFORE INSERT ON policies WHEN (SELECT plan FROM profiles WHERE id=NEW.owner_id)='free'
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM policies WHERE owner_id=NEW.owner_id)>=3 THEN RAISE(ABORT,'The Free plan allows three policies.') END;
END;
CREATE TRIGGER contacts_free_cap BEFORE INSERT ON contacts WHEN (SELECT plan FROM profiles WHERE id=NEW.owner_id)='free'
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM contacts WHERE owner_id=NEW.owner_id)>=2 THEN RAISE(ABORT,'The Free plan allows two contacts.') END;
END;
CREATE TRIGGER documents_free_cap BEFORE INSERT ON document_records WHEN (SELECT plan FROM profiles WHERE id=NEW.owner_id)='free'
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM document_records WHERE owner_id=NEW.owner_id AND deleted_at IS NULL)>=5
    THEN RAISE(ABORT,'The Free plan allows five document records.') END;
END;
CREATE TRIGGER managed_profiles_cap BEFORE INSERT ON household_members WHEN NEW.role<>'owner'
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM household_members WHERE managed_by=NEW.managed_by AND role<>'owner' AND deleted_at IS NULL)>=
    (SELECT CASE plan WHEN 'family' THEN 5 WHEN 'pro' THEN 1 ELSE 0 END FROM profiles WHERE id=NEW.managed_by)
    THEN RAISE(ABORT,'The current plan has reached its managed profile limit.') END;
END;

ALTER TABLE profiles ADD COLUMN email TEXT;
