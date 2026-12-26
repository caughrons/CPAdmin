// Partner portal (partners.cruisapalooza.com): a separate small app built from
// portal/ into dist-portal/, sharing this repo's packages. Partners never load
// the admin app. See portal/src/App.jsx.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { resolve } from "path";

export default defineConfig({
  root: resolve(__dirname, "portal"),
  envDir: __dirname,
  base: "/",
  plugins: [react()],
  build: { outDir: resolve(__dirname, "dist-portal"), emptyOutDir: true, chunkSizeWarningLimit: 3000 },
  resolve: { conditions: ["mui-modern", "module", "browser", "development|production"] },
});
