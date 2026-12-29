"""إضافة إعداد التطبيق إلى حزمة غير موقعة قبل التوقيع المحلي."""
import json, shutil, sys, zipfile
from pathlib import Path
source, target = map(Path, sys.argv[1:])
data = json.loads(Path(__file__).with_name('google-services.json').read_text())
project = data['project_info']
package = 'org.tollabal3ilm.community'
client, = [c for c in data['client'] if c['client_info']['android_client_info']['package_name'] == package]
config = dict(package=package, app=client['client_info']['mobilesdk_app_id'],
              key=client['api_key'][0]['current_key'], sender=project['project_number'],
              project=project['project_id'])
if config['project'] != 'tollab-al3ilm-community' or not config['app'].startswith('1:'+config['sender']+':android:') or not config['key']:
    raise ValueError("Wrong Firebase project")
name = 'assets/tollab-firebase.json'
with zipfile.ZipFile(source) as apk:
    if name in apk.namelist() or 'classes.dex' not in apk.namelist() or apk.testzip():
        raise ValueError("Invalid unsigned package")
with source.open('rb') as original, target.open('xb') as output:
    shutil.copyfileobj(original,output)
with zipfile.ZipFile(target,'a') as apk:
    apk.writestr(name,json.dumps(config),compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(target) as apk:
    if json.loads(apk.read(name)) != config or apk.testzip():
        raise ValueError("Configuration failed")
