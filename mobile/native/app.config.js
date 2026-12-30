const fs = require("fs");
const android = fs.existsSync("./google-services.json"),
  ios = fs.existsSync("./GoogleService-Info.plist");
const scheme = process.env.GOOGLE_IOS_SCHEME;
const id = "org.tollabal3ilm.community";
const icon = "./icon.png";
// إعدادات العميل اختيارية حتى تظل التجربة المحلية ممكنة بلا أسرار.
module.exports = {
  name: "مجتمع طلبة العلم",
  slug: "tollab-native",
  version: "2.0.0",
  userInterfaceStyle: "automatic",
  ...(fs.existsSync(icon) ? { icon } : {}),
  android: {
    package: id,
    allowBackup: false,
    blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
    versionCode: 200,
    ...(android ? { googleServicesFile: "./google-services.json" } : {}),
  },
  ios: {
    bundleIdentifier: id,
    buildNumber: "200",
    supportsTablet: true,
    ...(ios
      ? {
          googleServicesFile: "./GoogleService-Info.plist",
          infoPlist: { UIBackgroundModes: ["remote-notification"] },
        }
      : {}),
  },
  extra: { android, ios },
  plugins: [
    "expo-secure-store",
    [
      "expo-image-picker",
      {
        photosPermission: "اختر صوراً أو فيديو لمشاركتها",
        cameraPermission: "التقاط صورة للمشاركة",
      },
    ],
    ["expo-audio", { microphonePermission: "سجّل رسالة صوتية" }],
    "expo-video",
    "expo-font",
    ...(android || ios
      ? [
          "@react-native-firebase/app",
          "@react-native-firebase/messaging",
          "expo-notifications",
          ["expo-build-properties", { ios: { useFrameworks: "static" } }],
        ]
      : []),
    ...(scheme
      ? [
          [
            "@react-native-google-signin/google-signin",
            { iosUrlScheme: scheme },
          ],
        ]
      : []),
  ],
};
