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
    console.log('SharePlugin.java load() method patched successfully.');
  }

  // Patch the share() method to fix the Android 14 PendingIntent FLAG_MUTABLE crash
  if (content.includes('PendingIntent pi = PendingIntent.getBroadcast(getContext(), 0, new Intent(Intent.EXTRA_CHOSEN_COMPONENT), flags);')) {
    console.log('Patching SharePlugin.java share() method for Android 14 FLAG_MUTABLE crash...');
    
    const oldShareCode = `            PendingIntent pi = PendingIntent.getBroadcast(getContext(), 0, new Intent(Intent.EXTRA_CHOSEN_COMPONENT), flags);`;
    const newShareCode = `            Intent actionIntent = new Intent(Intent.EXTRA_CHOSEN_COMPONENT);
            actionIntent.setPackage(getContext().getPackageName());
            PendingIntent pi = PendingIntent.getBroadcast(getContext(), 0, actionIntent, flags);
            /* Patched by SurveyVault for Android 14+ */`;

    content = content.replace(oldShareCode, newShareCode);
    console.log('SharePlugin.java share() method patched successfully.');
  }

  fs.writeFileSync(pluginPath, content);
} else {
  console.error('Could not find SharePlugin.java at:', pluginPath);
}
