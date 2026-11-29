import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Разрешаем открывать dev-сервер через туннель (trycloudflare.com),
  // чтобы сайт работал не только в локальной сети
  server: {
    allowedHosts: [".trycloudflare.com"],
  },
});
