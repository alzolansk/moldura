import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MolduraCamera, type Permissions } from './modules/moldura-camera';
import { CameraScreen } from './src/ui/CameraScreen';
import { PermissionScreen } from './src/ui/PermissionScreen';

export default function App() {
  const [permissions, setPermissions] = useState<Permissions | null>(null);

  useEffect(() => {
    const check = () => {
      MolduraCamera.getPermissions()
        .then(setPermissions)
        .catch(() => setPermissions({ camera: 'undetermined', photos: 'undetermined' }));
    };
    check();
    // Rechecar ao voltar dos Ajustes do iPhone.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar hidden style="light" />
        {permissions == null ? (
          <View style={{ flex: 1, backgroundColor: '#000' }} />
        ) : permissions.camera === 'granted' ? (
          <CameraScreen />
        ) : (
          <PermissionScreen permissions={permissions} onChange={setPermissions} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#000' } });
