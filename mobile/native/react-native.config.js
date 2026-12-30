// عند غياب إعدادات Firebase نستبعد الربط الأصلي لتجربة الواجهة فقط.
const fs = require("fs");
const platforms = {
  ...(!fs.existsSync("./google-services.json") ? { android: null } : {}),
  ...(!fs.existsSync("./GoogleService-Info.plist") ? { ios: null } : {}),
};
module.exports = {
  dependencies: {
    "@react-native-firebase/app": { platforms },
    "@react-native-firebase/messaging": { platforms },
  },
};
