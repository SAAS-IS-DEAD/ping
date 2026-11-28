import { fileURLToPath } from "node:url"
import tailwind from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
export default defineConfig({
	base: "./",
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	plugins: [react(), tailwind()],
	server: {
		proxy: { "/api": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3000" },
	},
})
