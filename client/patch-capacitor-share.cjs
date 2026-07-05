const fs = require('fs');
const path = require('path');

const pluginPath = path.resolve(
  __dirname,
  'node_modules/@capacitor/share/android/src/main/java/com/capacitorjs/plugins/share/SharePlugin.java'
);

if (fs.existsSync(pluginPath)) {
  let content = fs.readFileSync(pluginPath, 'utf8');
  
  // Patch the load() method to specify RECEIVER_EXPORTED for Android 14+
  if (content.includes('getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT));') && !content.includes('Context.RECEIVER_EXPORTED')) {
    console.log('Patching SharePlugin.java for Android 14 Compatibility...');

    const oldCode = `        getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT));`;
    const newCode = `        if (Build.VERSION.SDK_INT >= 34) {
            getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT), Context.RECEIVER_EXPORTED);
        } else {
            getActivity().registerReceiver(broadcastReceiver, new IntentFilter(Intent.EXTRA_CHOSEN_COMPONENT));
        }`;

    content = content.replace(oldCode, newCode);
    fs.writeFileSync(pluginPath, content);
    console.log('SharePlugin.java patched successfully.');
  } else {
    console.log('SharePlugin.java already patched or incompatible version.');
  }
} else {
  console.error('Could not find SharePlugin.java at:', pluginPath);
}
