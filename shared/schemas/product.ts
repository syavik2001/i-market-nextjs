import { z } from "zod";

// GET /api/products/search?query=...
// trim() runs before max(), so surrounding spaces do not count towards the limit.
export const searchQuerySchema = z.object({
	query: z.string().trim().max(100).default(""),
});
