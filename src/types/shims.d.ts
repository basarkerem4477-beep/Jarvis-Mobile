// Tip bildirimi olmayan veya sürümü doğrulanamayan paketler için basit tanımlar.
declare module '@fugood/react-native-audio-pcm-stream' {
  const LiveAudioStream: {
    init(options: Record<string, unknown>): void;
    start(): void;
    stop(): void;
    on(event: 'data', cb: (base64: string) => void): void;
  };
  export default LiveAudioStream;
}

declare module 'react-native-sherpa-onnx';
