import { handleInboundEmailWorker, processEmailOutboxQueue } from '../server/communicationService';
import { AdminAuthRepository } from '../server/db/adminAuthRepo';
import { CommunicationRepository, createD1SqlDb } from '../server/db/communicationRepo';
import { D1CmsAdapter } from '../server/db/d1Adapter';
import { handleWorkerRequest, type WorkerEnv } from '../server/workerApp';

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },

  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    const adapter = new D1CmsAdapter(env.DB);
    const nowIso = new Date().toISOString();
    await adapter.publishDueScheduledItems(nowIso);

    // Phase 3: bounded email outbox processing (<= 5 items per cron cycle, respects D1 Free Plan limits)
    try {
      const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
      const settings = await adapter.getSiteSettings();
      await processEmailOutboxQueue({
        commRepo,
        env: { ...env, isProduction: true },
        settings,
        limit: 5,
      });
    } catch {
      // Never break scheduled article publishing or maintenance crons if email outbox tables are not migrated yet
    }

    // Expired auth session / challenge / reset-token cleanup (retains 7d window)
    try {
      const authRepo = new AdminAuthRepository(createD1SqlDb(env.DB));
      await authRepo.cleanupExpiredAuthRecords(nowIso);
    } catch {
      // Ignore safely if auth migration 0009 has not yet been applied
    }
  },

  // Optional Cloudflare Email Worker inbound handler (only invoked when explicitly routed in Cloudflare Email Routing)
  async email(
    message: {
      from: string;
      to: string;
      headers?: { get(name: string): string | null };
      rawSize?: number;
      raw?: ReadableStream<Uint8Array>;
      forward?: (rcptTo: string) => Promise<void>;
      setReject?: (reason: string) => void;
    },
    env: WorkerEnv
  ): Promise<void> {
    const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
    await handleInboundEmailWorker({
      commRepo,
      message,
      forwardDestination: env.ADMIN_NOTIFICATION_EMAIL || undefined,
    });
  },
};
