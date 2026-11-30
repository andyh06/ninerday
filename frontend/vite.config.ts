import { defineConfig } from "vite";
export default defineConfig({
  server: {proxy: {"/api/live/": {target:"https://charlotte-event-guide.vercel.app",changeOrigin:true}}}
});
