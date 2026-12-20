-- Phase 4-9 Additive Schema Enhancements (Educational Document Metadata & Sponsorship Tracking)

ALTER TABLE documents ADD COLUMN meta_json TEXT;

ALTER TABLE ad_campaigns ADD COLUMN contact_details TEXT DEFAULT '';
ALTER TABLE ad_campaigns ADD COLUMN payment_status TEXT DEFAULT 'pending';
ALTER TABLE ad_campaigns ADD COLUMN payment_date TEXT;
