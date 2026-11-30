import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [react()],
    server: {
      host: true,
      proxy: {
        "/api": {
           target: 'https://bloodlink-oo9q.onrender.com',
          changeOrigin: true,
        },
      },
    },
  };
});
