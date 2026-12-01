import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig({
 root, base: "./", publicDir: path.join(root,"public"),
 resolve: { alias: { "@": path.join(root,"src") } },
 plugins: [react(), tailwindcss(), {name:"pages-game-assets", enforce:"pre", transform(code,id){if(id.includes("/src/components/")) return code.replaceAll('"/game/', '"./game/').replaceAll('`/game/', '`./game/').replaceAll("عمدة الكويت","المحافظ الجديد");}}],
 build: {outDir: path.join(root,"pages-dist"), emptyOutDir:true}
});
