// تجهيز نسخة محلية مستقلة للعرض فقط، دون رفع أو بناء سحابي أو أسرار.
const fs = require("node:fs");
const path = require("node:path");
const target = fs.mkdtempSync(
  path.join(require("node:os").homedir(), "TollabPreview-"),
);
for (const file of [
  "App.js",
  "Community.js",
  "Learn.js",
  "Manage.js",
  "Turath.js",
  "UI.js",
  "demo.js",
  "core.js",
  "device.js",
  "index.js",
  "language.js",
  "icon.png",
  "app.config.js",
  "react-native.config.js",
  "package.json",
  "package-lock.json",
  ".gitignore",
]) {
  const from = path.join(__dirname, file);
  if (!fs.lstatSync(from).isFile()) throw Error(file);
  fs.copyFileSync(from, path.join(target, file), fs.constants.COPYFILE_EXCL);
}
function change(file, before, after) {
  const dest = path.join(target, file);
  const code = fs.readFileSync(dest, "utf8");
  if (!code.includes(before))
    throw Error("Check preview configuration in " + file);
  fs.writeFileSync(dest, code.replace(before, after));
}
// منع الرجوع إلى الإنتاج حتى في حال عدم ضبط متغيرات Expo.
change("core.js", 'process.env.EXPO_PUBLIC_TOLLAB_DEMO === "1"', "true");
change(
  "core.js",
  "https://tollabal3ilmtruthtry-api-server.vercel.app",
  "https://preview.invalid",
);
change(
  "app.config.js",
  '"org.tollabal3ilm.community"',
  '"org.tollabal3ilm.preview"',
);
change("app.config.js", '"tollab-native"', '"tollab-preview"');
// ملف ثابت ليتمكن EAS من تسجيل معرّف مشروع المعاينة منفصلاً عن الأصل.
const configFile = path.join(target, "app.config.js");
const oldDir = process.cwd();
const oldScheme = process.env.GOOGLE_IOS_SCHEME;
try {
  process.chdir(target);
  delete process.env.GOOGLE_IOS_SCHEME;
  const config = require(configFile);
  if (
    config.extra.ios ||
    config.extra.android ||
    config.ios.bundleIdentifier !== "org.tollabal3ilm.preview"
  )
    throw Error("Unexpected native credentials");
  config.name = "طلبة العلم • تجربة";
  fs.writeFileSync(
    path.join(target, "app.json"),
    JSON.stringify({ expo: config }, null, 2),
  );
  fs.unlinkSync(configFile);
} finally {
  process.chdir(oldDir);
  if (oldScheme !== undefined) process.env.GOOGLE_IOS_SCHEME = oldScheme;
}
const settings = {
  build: {
    simulator: {
      env: { EXPO_PUBLIC_TOLLAB_DEMO: "1" },
      ios: { simulator: true, buildConfiguration: "Release" },
    },
  },
};
fs.writeFileSync(
  path.join(target, "eas.json"),
  JSON.stringify(settings, null, 2),
);
console.log(target);
