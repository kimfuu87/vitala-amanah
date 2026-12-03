import app from "./.open-next/worker.js";

export default {
  fetch(request, env, context) {
    const headers = new Headers(request.headers);
    headers.set("x-vitala-worker-origin", new URL(request.url).origin);
    return app.fetch(new Request(request, { headers }), env, context);
  },
  async scheduled(event, env, context) {
    if (!env.CRON_SECRET) return;
    const request = new Request("https://workspace.internal/api/cron/trial-expiry", {
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    const result = await app.fetch(request, env, context);
    if (!result.ok) throw new Error("Workspace access expiry failed");
  },
};
