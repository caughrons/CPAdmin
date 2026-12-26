// Copies the playbooks into public/help so CPAdmin's help panel can show them.
// The master copies live next to the Command Center (~/Projects/*.html, i.e.
// ../<name> from this repo) and keep their names, so links between them work in
// both places. Runs before `npm run dev` and `npm run build`. If a master isn't
// there (another machine, CI), the committed copy in public/help is used.
const fs = require("fs");
const path = require("path");

const FILES = ["SponsorshipPlaybook.html", "PaymentsPlaybook.html"];
const srcDir = process.env.PLAYBOOK_DIR || path.resolve(__dirname, "../..");
const destDir = path.resolve(__dirname, "../public/help");

fs.mkdirSync(destDir, { recursive: true });
for (const name of FILES) {
  const src = path.join(srcDir, name);
  const dest = path.join(destDir, name);
  if (!fs.existsSync(src)) {
    console.log(`[sync-help] ${src} not found; keeping public/help/${name} as it is.`);
    continue;
  }
  const text = fs.readFileSync(src, "utf8");
  const before = fs.existsSync(dest) ? fs.readFileSync(dest, "utf8") : null;
  if (before !== text) {
    fs.writeFileSync(dest, text);
    console.log(`[sync-help] Updated public/help/${name} from the master copy.`);
  }
}
