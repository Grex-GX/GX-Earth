import { createFileRoute } from "@tanstack/react-router";

import { handleSatellitesRequest } from "@/lib/satellites/server-gateway";

export const Route = createFileRoute("/api/satellites")({
  server: {
    handlers: {
      GET: ({ request }) => handleSatellitesRequest(request),
    },
  },
});
