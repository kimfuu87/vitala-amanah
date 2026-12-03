-- Fresh Cloudflare D1 schema. All workspace rows are accessed through the Worker.

CREATE TABLE continuity_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invitation_id TEXT NOT NULL REFERENCES continuity_invitations(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE continuity_founding_pro_placements (
  claim_id TEXT NOT NULL,
  PRIMARY KEY (claim_id)
);

CREATE TABLE continuity_invitations (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  profile_scope TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  recipient_id TEXT,
  token_hash TEXT,
  sections TEXT NOT NULL,
  allow_tasks INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  last_accessed_at TEXT,
  tested_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id),
  UNIQUE (token_hash)
);

CREATE INDEX continuity_invitations_owner ON continuity_invitations(owner_id);

CREATE TABLE continuity_tasks (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  profile_scope TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  assignee_id TEXT,
  template_key INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id),
  UNIQUE (owner_id, profile_scope, kind, template_key)
);

CREATE TABLE access_grants (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  contact_id TEXT,
  recipient_email TEXT,
  allowed_sections TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft',
  expires_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  recipient_name TEXT,
  recipient_previewed_at TEXT,
  accepted_at TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  last_accessed_at TEXT,
  PRIMARY KEY (id)
);

CREATE INDEX access_grants_owner ON access_grants(owner_id);

CREATE TABLE account_requests (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  recovery_until TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  completed_at TEXT,
  PRIMARY KEY (id)
);

CREATE INDEX account_requests_owner ON account_requests(owner_id);

CREATE TABLE admin_action_events (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  admin_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  details TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (id)
);

CREATE TABLE admin_package_grants (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  granted_by TEXT NOT NULL,
  plan TEXT NOT NULL,
  reason TEXT NOT NULL,
  starts_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id)
);

CREATE INDEX admin_package_grants_owner ON admin_package_grants(owner_id);

CREATE TABLE admin_roles (
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id)
);

CREATE TABLE assets (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Cash',
  value REAL NOT NULL DEFAULT 0,
  liquidity TEXT NOT NULL DEFAULT 'Liquid',
  institution TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  property_type TEXT,
  address TEXT,
  state TEXT,
  ownership_percentage REAL DEFAULT 100,
  joint_owner TEXT,
  occupancy TEXT,
  rental_income REAL DEFAULT 0,
  rental_manager TEXT,
  rental_manager_contact TEXT,
  tenancy_start TEXT,
  tenancy_end TEXT,
  tenancy_agreement_name TEXT,
  tenancy_status TEXT DEFAULT 'Not recorded',
  loan_provider TEXT,
  outstanding_loan REAL DEFAULT 0,
  monthly_instalment REAL DEFAULT 0,
  interest_rate REAL,
  loan_maturity TEXT,
  maintenance_fee REAL DEFAULT 0,
  quit_rent REAL DEFAULT 0,
  assessment_tax REAL DEFAULT 0,
  title_number TEXT,
  tenure TEXT,
  purchase_price REAL,
  purchase_date TEXT,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX assets_owner ON assets(owner_id);

CREATE TABLE audit_events (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
);

CREATE INDEX audit_events_owner ON audit_events(owner_id);

CREATE TABLE claims (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  household_id TEXT,
  covered_person TEXT NOT NULL,
  policy_name TEXT NOT NULL,
  claim_type TEXT NOT NULL,
  claims_contact TEXT,
  hotline TEXT,
  email TEXT,
  required_documents TEXT,
  reference_number TEXT,
  submission_date TEXT,
  status TEXT NOT NULL DEFAULT 'Preparing',
  follow_up_date TEXT,
  responsible_person TEXT,
  notes TEXT,
  data_classification TEXT NOT NULL DEFAULT 'confidential',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX claims_owner ON claims(owner_id);

CREATE TABLE contacts (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  role TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  emergency_access INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX contacts_owner ON contacts(owner_id);

CREATE TABLE document_records (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  household_id TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  original_location TEXT,
  expiry_date TEXT,
  linked_record_type TEXT,
  linked_record_id TEXT,
  status TEXT NOT NULL DEFAULT 'Recorded',
  last_confirmed_at TEXT,
  next_review_date TEXT,
  information_source TEXT DEFAULT 'Owner entered',
  data_classification TEXT NOT NULL DEFAULT 'confidential',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX document_records_owner ON document_records(owner_id);

CREATE TABLE family_packs (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  household_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  sections TEXT NOT NULL DEFAULT '{}',
  completed_sections TEXT NOT NULL DEFAULT '[]',
  last_reviewed_at TEXT,
  last_pdf_generated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  data_classification TEXT NOT NULL DEFAULT 'confidential',
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  profile_scope TEXT NOT NULL DEFAULT 'owner',
  PRIMARY KEY (id),
  UNIQUE (owner_id, profile_scope)
);

CREATE TABLE feedback_submissions (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  feedback TEXT NOT NULL,
  contact_permission INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id)
);

CREATE INDEX feedback_submissions_owner ON feedback_submissions(owner_id);

CREATE TABLE household_members (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  household_id TEXT NOT NULL,
  managed_by TEXT NOT NULL,
  user_id TEXT,
  display_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  member_type TEXT NOT NULL DEFAULT 'dependant',
  role TEXT NOT NULL DEFAULT 'member',
  status TEXT NOT NULL DEFAULT 'active',
  can_view_household_assets INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  PRIMARY KEY (id)
);

CREATE TABLE households (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  PRIMARY KEY (id)
);

CREATE TABLE launch_offer_claims (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  feedback_id TEXT,
  offer_code TEXT NOT NULL DEFAULT 'FOUNDING20_3MONTH_FAMILY',
  starts_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id),
  UNIQUE (owner_id),
  UNIQUE (feedback_id)
);

CREATE TABLE legacy_records (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  title TEXT NOT NULL,
  record_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Needs review',
  professional TEXT,
  review_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX legacy_records_owner ON legacy_records(owner_id);

CREATE TABLE liabilities (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Loan',
  balance REAL NOT NULL DEFAULT 0,
  lender TEXT,
  monthly_payment REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX liabilities_owner ON liabilities(owner_id);

CREATE TABLE notifications (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  read_at TEXT,
  dedupe_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id),
  UNIQUE (owner_id, dedupe_key)
);

CREATE TABLE payment_records (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  external_reference TEXT NOT NULL,
  amount_sen INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'MYR',
  status TEXT NOT NULL,
  receipt_url TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  stripe_event_at TEXT,
  PRIMARY KEY (id),
  UNIQUE (provider, external_reference)
);

CREATE INDEX payment_records_owner ON payment_records(owner_id);

CREATE TABLE payment_webhook_events (
  id TEXT NOT NULL,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id)
);

CREATE TABLE policies (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  provider TEXT NOT NULL,
  policy_type TEXT NOT NULL,
  masked_number TEXT,
  coverage REAL NOT NULL DEFAULT 0,
  premium REAL NOT NULL DEFAULT 0,
  renewal_date TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  claims_contact TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX policies_owner ON policies(owner_id);

CREATE TABLE privacy_preferences (
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'en',
  ai_enabled INTEGER NOT NULL DEFAULT 1,
  marketing_consent INTEGER NOT NULL DEFAULT 0,
  notification_email INTEGER NOT NULL DEFAULT 1,
  deletion_requested_at TEXT,
  deletion_cancel_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (owner_id)
);

CREATE TABLE professionals (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  is_directory_demo INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  organisation TEXT,
  category TEXT NOT NULL,
  registration_details TEXT,
  location TEXT,
  languages TEXT,
  telephone TEXT,
  whatsapp TEXT,
  email TEXT,
  website TEXT,
  matters_handled TEXT,
  linked_records TEXT,
  emergency_contact_permission INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  application_status TEXT NOT NULL DEFAULT 'Private',
  licence_expiry TEXT,
  referral_disclosure TEXT,
  data_classification TEXT NOT NULL DEFAULT 'confidential',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  PRIMARY KEY (id)
);

CREATE INDEX professionals_owner ON professionals(owner_id);

CREATE TABLE profiles (
  id TEXT NOT NULL,
  full_name TEXT,
  account_type TEXT NOT NULL DEFAULT 'individual',
  primary_goal TEXT NOT NULL DEFAULT 'organise_assets',
  plan TEXT NOT NULL DEFAULT 'free',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  renewal_date TEXT,
  grace_period_ends_at TEXT,
  onboarding_complete INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  stripe_customer_id TEXT,
  storage_used_bytes INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0,
  household_id TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  CHECK (plan IN ('free','pro','family'))
);

CREATE TABLE purchases (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  external_reference TEXT NOT NULL,
  amount_sen INTEGER,
  access_ends_at TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (id),
  UNIQUE (provider, external_reference)
);

CREATE INDEX purchases_owner ON purchases(owner_id);

CREATE TABLE reminders (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  title TEXT NOT NULL,
  due_date TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Annual review',
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  PRIMARY KEY (id)
);

CREATE INDEX reminders_owner ON reminders(owner_id);

CREATE TABLE report_events (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  family_pack_id TEXT,
  report_type TEXT NOT NULL,
  report_id TEXT NOT NULL,
  included_sections TEXT NOT NULL DEFAULT '[]',
  redacted INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'generated',
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  data_classification TEXT NOT NULL DEFAULT 'confidential',
  PRIMARY KEY (id),
  UNIQUE (report_id)
);

CREATE INDEX report_events_owner ON report_events(owner_id);

CREATE TABLE retirement_profiles (
  id TEXT NOT NULL DEFAULT (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  current_age INTEGER NOT NULL DEFAULT 35,
  retirement_age INTEGER NOT NULL DEFAULT 60,
  monthly_spending REAL NOT NULL DEFAULT 5000,
  current_savings REAL NOT NULL DEFAULT 100000,
  monthly_contribution REAL NOT NULL DEFAULT 1500,
  annual_return REAL NOT NULL DEFAULT 5,
  inflation REAL NOT NULL DEFAULT 3,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  life_expectancy INTEGER NOT NULL DEFAULT 85,
  epf_balance REAL NOT NULL DEFAULT 0,
  prs_balance REAL NOT NULL DEFAULT 0,
  cash_investments REAL NOT NULL DEFAULT 0,
  employer_contribution REAL NOT NULL DEFAULT 0,
  post_retirement_return REAL NOT NULL DEFAULT 4,
  debt_balance REAL NOT NULL DEFAULT 0,
  debt_payment REAL NOT NULL DEFAULT 0,
  property_value REAL NOT NULL DEFAULT 0,
  property_loan REAL NOT NULL DEFAULT 0,
  rental_income REAL NOT NULL DEFAULT 0,
  vacancy_rate REAL NOT NULL DEFAULT 5,
  property_expenses REAL NOT NULL DEFAULT 0,
  other_retirement_income REAL NOT NULL DEFAULT 0,
  dependants INTEGER NOT NULL DEFAULT 0,
  education_commitments REAL NOT NULL DEFAULT 0,
  healthcare_buffer REAL NOT NULL DEFAULT 100000,
  desired_legacy REAL NOT NULL DEFAULT 0,
  scenario_name TEXT NOT NULL DEFAULT 'Expected',
  data_classification TEXT NOT NULL DEFAULT 'confidential',
  deleted_at TEXT,
  household_id TEXT,
  family_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'private',
  profile_scope TEXT NOT NULL DEFAULT 'owner',
  PRIMARY KEY (id),
  UNIQUE (owner_id, profile_scope)
);

CREATE TABLE subscriptions (
  id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  stripe_customer_id TEXT,
  status TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'pro',
  price_id TEXT,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  current_period_end TEXT,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  grace_period_ends_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  stripe_event_at TEXT,
  PRIMARY KEY (id)
);

CREATE INDEX subscriptions_owner ON subscriptions(owner_id);
