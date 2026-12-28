import { createFileRoute } from "@tanstack/react-router";

import { handleLaunchesRequest } from "@/lib/rockets/server-gateway";

export const Route = createFileRoute("/api/launches")({
  server: {
    handlers: {
      GET: ({ request }) => handleLaunchesRequest(request),
    },
  },
});
