import { registerRootComponent } from 'expo';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';

// Uygulama açılırken bir hata olursa kapanmak yerine hatayı ekranda göster.
let Root: React.ComponentType<any>;
try {
  Root = require('./App').default;
} catch (e: any) {
  const msg = String(e?.stack ?? e?.message ?? e).slice(0, 2500);
  Root = function ErrorScreen() {
    return React.createElement(
      View,
      { style: { flex: 1, backgroundColor: '#05070F', padding: 24, paddingTop: 60 } },
      React.createElement(Text, { style: { color: '#FF4D6D', fontSize: 20, fontWeight: '700' } }, 'JARVIS açılış hatası'),
      React.createElement(
        Text,
        { style: { color: '#E6F1FF', marginVertical: 10 } },
        'Bu ekranın fotoğrafını geliştiriciye gönder.',
      ),
      React.createElement(
        ScrollView,
        null,
        React.createElement(Text, { selectable: true, style: { color: '#7C93B8', fontSize: 12 } }, msg),
      ),
    );
  };
}

registerRootComponent(Root);
