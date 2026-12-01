import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/admin/",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "^/api(?:/|$)": process.env.FLIGHT7_API_TARGET ?? "http://127.0.0.1:3001",
    },
  },
});
