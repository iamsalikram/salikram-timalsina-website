-- Migration 0003: First-run owner initialization for Cloudflare D1
-- Creates approved owner iamsalikram2057@gmail.com only when users table is empty.

INSERT INTO users (id, email, name, role, permissions_json, password_hash, mfa_enabled, status, last_login_at, created_at)
SELECT 'usr-owner-primary', 'iamsalikram2057@gmail.com', 'Salikram Timalsina', 'owner', '["*"]', NULL, 1, 'active', NULL, datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM users);
