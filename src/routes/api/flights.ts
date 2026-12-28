import { createFileRoute } from "@tanstack/react-router";

import { handleFlightsRequest } from "@/lib/flights/server-gateway";

export const Route = createFileRoute("/api/flights")({
  server: {
    handlers: {
      GET: ({ request }) => handleFlightsRequest(request),
    },
  },
});
