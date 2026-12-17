import { D1CmsAdapter } from '../server/db/d1Adapter';
import { handleWorkerRequest, type WorkerEnv } from '../server/workerApp';

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },

  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    const adapter = new D1CmsAdapter(env.DB);
    await adapter.publishDueScheduledItems(new Date().toISOString());
  },
};
