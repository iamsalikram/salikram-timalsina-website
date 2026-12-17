import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasPermission,
  isSafePublicMediaKey,
  sanitizeHtml,
  sanitizeUrl,
  verifyCloudflareAccessJwt,
  verifyTurnstileToken,
} from '../../src/shared/securityHelpers';
import { computeSha256Hex, validateAndInspectBackup } from '../../src/shared/cmsLogic';

function toBase64Url(buf: ArrayBuffer | Uint8Array | string): string {
  const bytes = typeof buf === 'string' ? new TextEncoder().encode(buf) : new Uint8Array(buf);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

describe('Security Hardening, RBAC, Cloudflare Access JWT, Turnstile & Backup Verification', () => {
  it('sanitizes dangerous HTML tags/attributes while preserving editorial markup', () => {
    const clean = sanitizeHtml(
      '<h2>Heading</h2><p onclick="alert(1)">Hello</p><script>steal()</script><a href="javascript:alert(2)">Link</a>'
    );
    assert.ok(clean.includes('<h2>Heading</h2>'));
    assert.ok(!clean.includes('<script'));
    assert.ok(!clean.includes('onclick'));
    assert.ok(!clean.includes('javascript:'));
  });

  it('validates safe URLs and rejects path traversal or private media keys', () => {
    assert.equal(sanitizeUrl('https://salikramtimalsina.com.np/articles'), 'https://salikramtimalsina.com.np/articles');
    assert.equal(sanitizeUrl('javascript:alert(1)'), '#');
    assert.equal(isSafePublicMediaKey('uploads/hero-image.png'), true);
    assert.equal(isSafePublicMediaKey('../secrets/config.json'), false);
    assert.equal(isSafePublicMediaKey('backups/latest.json'), false);
    assert.equal(isSafePublicMediaKey('aistudio/sample.png'), false);
  });

  it('enforces server-side RBAC permission checks including revoked accounts', () => {
    assert.equal(hasPermission({ role: 'owner', permissions: ['*'], status: 'active' }, 'users.write'), true);
    assert.equal(hasPermission({ role: 'editor', permissions: [], status: 'active' }, 'articles.write'), true);
    assert.equal(hasPermission({ role: 'editor', permissions: [], status: 'active' }, 'users.write'), false);
    assert.equal(hasPermission({ role: 'custom', permissions: ['comments.moderate'], status: 'active' }, 'comments.moderate'), true);
    assert.equal(hasPermission({ role: 'administrator', permissions: ['*'], status: 'revoked' }, 'articles.write'), false);
  });

  it('verifies RS256 Cloudflare Access JWT assertions and rejects forged/expired tokens', async () => {
    const kp = await globalThis.crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    const jwk = await globalThis.crypto.subtle.exportKey('jwk', kp.publicKey);
    const pubJwk = { ...jwk, kid: 'cf-key-1', use: 'sig', alg: 'RS256' };

    const nowSec = 1_800_000_000;
    const signJwt = async (payloadObj: Record<string, unknown>) => {
      const h = toBase64Url(JSON.stringify({ alg: 'RS256', kid: 'cf-key-1', typ: 'JWT' }));
      const p = toBase64Url(JSON.stringify(payloadObj));
      const sig = await globalThis.crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        kp.privateKey,
        new TextEncoder().encode(`${h}.${p}`)
      );
      return `${h}.${p}.${toBase64Url(sig)}`;
    };

    const validJwt = await signJwt({
      iss: 'https://iamsalikram.cloudflareaccess.com',
      aud: ['aud-salikram-admin'],
      email: 'iamsalikram2057@gmail.com',
      exp: nowSec + 300,
      iat: nowSec - 10,
      sub: 'user-owner',
    });

    const ok = await verifyCloudflareAccessJwt(validJwt, {
      teamDomain: 'iamsalikram.cloudflareaccess.com',
      audience: 'aud-salikram-admin',
      nowSec,
      jwksOverride: { keys: [pubJwk] },
    });
    assert.deepEqual(ok, { email: 'iamsalikram2057@gmail.com', sub: 'user-owner' });

    const expiredJwt = await signJwt({
      iss: 'https://iamsalikram.cloudflareaccess.com',
      aud: ['aud-salikram-admin'],
      email: 'iamsalikram2057@gmail.com',
      exp: nowSec - 120,
    });
    assert.equal(
      await verifyCloudflareAccessJwt(expiredJwt, {
        teamDomain: 'iamsalikram.cloudflareaccess.com',
        audience: 'aud-salikram-admin',
        nowSec,
        jwksOverride: { keys: [pubJwk] },
      }),
      null
    );

    const wrongAudJwt = await signJwt({
      iss: 'https://iamsalikram.cloudflareaccess.com',
      aud: ['wrong-aud'],
      email: 'iamsalikram2057@gmail.com',
      exp: nowSec + 300,
    });
    assert.equal(
      await verifyCloudflareAccessJwt(wrongAudJwt, {
        teamDomain: 'iamsalikram.cloudflareaccess.com',
        audience: 'aud-salikram-admin',
        nowSec,
        jwksOverride: { keys: [pubJwk] },
      }),
      null
    );
  });

  it('enforces fail-closed Turnstile verification when keys are missing unless allowUnconfiguredDevSkip is set', async () => {
    const unconfigured = await verifyTurnstileToken({ secretKey: '', token: '' });
    assert.equal(unconfigured.ok, false);
    assert.equal(unconfigured.status, 503);

    const skipped = await verifyTurnstileToken({ secretKey: '', token: '', allowUnconfiguredDevSkip: true });
    assert.equal(skipped.ok, true);
    assert.equal(skipped.skipped, true);

    const missingToken = await verifyTurnstileToken({ secretKey: 'secret-live-key', siteKey: 'site-key', token: '' });
    assert.equal(missingToken.ok, false);
    assert.equal(missingToken.status, 403);

    const pass = await verifyTurnstileToken({
      secretKey: 'secret-live-key',
      token: 'valid-token',
      expectedAction: 'contact',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ success: true, action: 'contact', hostname: 'salikramtimalsina.com.np' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
    });
    assert.equal(pass.ok, true);

    const actionMismatch = await verifyTurnstileToken({
      secretKey: 'secret-live-key',
      token: 'valid-token',
      expectedAction: 'comment',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ success: true, action: 'contact' }), { status: 200 })) as typeof fetch,
    });
    assert.equal(actionMismatch.ok, false);
    assert.equal(actionMismatch.status, 403);
  });

  it('validates backup SHA-256 integrity and conflict summary', async () => {
    const payload: Record<string, unknown> = {
      formatVersion: '2.0',
      exportedAt: '2026-12-16T10:00:00Z',
      scope: 'full',
      articles: [{ id: 'art-1', title: 'Existing' }, { id: 'art-new', title: 'New' }],
      pages: [],
    };
    const checksum = await computeSha256Hex(JSON.stringify(payload));
    const inspection = await validateAndInspectBackup(
      { ...payload, checksumSha256: checksum },
      {
        articles: new Set(['art-1']),
        pages: new Set(),
        videos: new Set(),
        albums: new Set(),
        documents: new Set(),
        announcements: new Set(),
        redirects: new Set(),
      }
    );
    assert.equal(inspection.valid, true);
    assert.equal(inspection.checksumMatched, true);
    assert.equal(inspection.conflicts[0].existingMatchingIds, 1);
    assert.equal(inspection.conflicts[0].newItems, 1);

    const corrupted = await validateAndInspectBackup(
      { ...payload, articles: [], checksumSha256: checksum },
      {
        articles: new Set(),
        pages: new Set(),
        videos: new Set(),
        albums: new Set(),
        documents: new Set(),
        announcements: new Set(),
        redirects: new Set(),
      }
    );
    assert.equal(corrupted.valid, false);
    assert.equal(corrupted.checksumMatched, false);
  });
});
