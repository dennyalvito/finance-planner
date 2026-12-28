import { defineConfig } from "vite"

// Nitro indexes static files before TanStack writes the SPA shell. Serve the
// completed output so Workbox can also cache /_shell.html on a local preview.
export default defineConfig({
  build: { outDir: ".output/public" },
  preview: { port: 5000, strictPort: true },
  plugins: [
    {
      name: "coin-preview-shell",
      configurePreviewServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === "/" || req.headers.accept?.includes("text/html")) {
            req.url = "/_shell.html"
          }
          next()
        })
      },
    },
  ],
})
