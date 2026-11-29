// Vercel serverless entry: every dynamic route (/api/*, /healthz, robots, sitemap) lands here.
import { build } from "../server/create.js";
const { app } = await build();
export default app;
