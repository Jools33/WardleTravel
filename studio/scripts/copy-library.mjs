// Copies the shared photo library (../images/library) into the app's static
// files so post images can use the photos as backgrounds.
import fs from "node:fs";

fs.rmSync("public/library", { recursive: true, force: true });
fs.cpSync("../images/library", "public/library", { recursive: true });
console.log(`Copied ${fs.readdirSync("public/library").length} library files`);
