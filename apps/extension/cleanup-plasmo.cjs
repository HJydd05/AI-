const fs = require("fs");
const path = require("path");

const cacheDir = path.join(".plasmo", "cache", "parcel");
const files = ["data.mdb", "lock.mdb"];

for (const f of files) {
  const fp = path.join(cacheDir, f);
  if (fs.existsSync(fp)) {
    try {
      fs.renameSync(fp, fp + ".bak");
      console.log("Renamed: " + f);
    } catch (e) {
      console.log("Rename failed for " + f + ": " + e.message);
    }
  }
}

// Now try to delete .plasmo
try {
  fs.rmSync(".plasmo", { recursive: true, force: true });
  console.log("SUCCESS: .plasmo deleted");
} catch (e) {
  console.log("Delete still failed: " + e.message);
  // Try deleting everything except locked files
  console.log("Trying partial cleanup...");
  function deleteDir(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        deleteDir(fullPath);
        try { fs.rmdirSync(fullPath); } catch {}
      } else {
        try { fs.unlinkSync(fullPath); } catch {}
      }
    }
  }
  deleteDir(".plasmo");
  console.log("Partial cleanup done");
}
