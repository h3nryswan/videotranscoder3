// worker.js
import os from "os";
import { requeueStaleJobs, listQueuedJobs, claimJob } from "./lib/dynamo.js";
import { runTranscodeJob } from "./server.js"; // export this function from server.js

const WORKER_ID = `${os.hostname()}-${process.pid}`;

// periodically requeue stale jobs (worker crashed, etc.)
setInterval(() => {
  requeueStaleJobs(20 * 1000).catch(() => {});
}, 5 * 1000);

// before the try in workerLoop:
console.log("[WORKER]", WORKER_ID, "loop tick");

async function workerLoop() {
  try {
    const queued = await listQueuedJobs(3);
    // console.log("[WORKER]", WORKER_ID, "found", queued.length, "queued");
    for (const j of queued) {
      try {
        await claimJob(j.id, j.owner, WORKER_ID);
      } catch (e) {
        console.warn("[WORKER] claim failed", {
          jobId: j.id, owner: j.owner,
          err: e?.name || e?.code || e, msg: e?.message
        });
        continue;
      }
      console.log("[WORKER]", WORKER_ID, "claimed", j.id);
      await runTranscodeJob(j.owner, j.id, WORKER_ID);
    }
  } catch (e) {
    console.warn("worker error", e);
  } finally {
    setTimeout(workerLoop, 1500);
  }
}

workerLoop();
