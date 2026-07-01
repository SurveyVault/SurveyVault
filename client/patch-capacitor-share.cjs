const fs = require('fs');
const path = require('path');

const pluginPath = path.join(__dirname, 'node_modules', '@capacitor', 'share', 'android', 'src', 'main', 'java', 'com', 'capacitorjs', 'plugins', 'share', 'SharePlugin.java');

if (fs.existsSync(pluginPath)) {
  let content = fs.readFileSync(pluginPath, 'utf8');
  
  const targetStr = `getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT));`;
  const replacementStr = `if (Build.VERSION.SDK_INT >= 34) {
            getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT), Context.RECEIVER_EXPORTED);
        } else {
            getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT));
        }`;

  if (content.includes(targetStr) && !content.includes('Context.RECEIVER_EXPORTED')) {
    content = content.replace(targetStr, replacementStr);
    fs.writeFileSync(pluginPath, content, 'utf8');
    console.log('Successfully patched SharePlugin.java for Android 14 compatibility.');
  } else {
    console.log('SharePlugin.java is already patched or target string not found.');
  }
} else {
  console.log('SharePlugin.java not found. Skipping patch.');
}
