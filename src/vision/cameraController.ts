export class CameraController {
  private stream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;

  public async listVideoDevices(): Promise<MediaDeviceInfo[]> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      return [];
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === 'videoinput');
  }

  public async start(
    videoEl: HTMLVideoElement,
    deviceId?: string
  ): Promise<MediaStream> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error(
        '您的瀏覽器不支援攝影機存取，或目前非安全連線 (HTTPS / localhost) 環境。'
      );
    }

    this.stop();

    const videoConstraints: MediaTrackConstraints = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
    };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });
    } catch (error) {
      throw this.mapCameraError(error);
    }

    this.stream = stream;
    this.videoElement = videoEl;

    videoEl.srcObject = stream;
    videoEl.playsInline = true;
    videoEl.muted = true;

    try {
      await videoEl.play();
    } catch (playError) {
      if (
        playError instanceof DOMException &&
        playError.name === 'AbortError'
      ) {
        return stream;
      }
      this.stop();
      throw new Error('無法啟動攝影機影像播放，請重新嘗試。');
    }

    return stream;
  }

  public stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.srcObject = null;
      this.videoElement = null;
    }
  }

  public isActive(): boolean {
    if (!this.stream) return false;
    return this.stream
      .getVideoTracks()
      .some((track) => track.readyState === 'live');
  }

  private mapCameraError(error: unknown): Error {
    if (error instanceof DOMException) {
      switch (error.name) {
        case 'NotAllowedError':
        case 'PermissionDeniedError':
          return new Error(
            '攝影機存取權限遭到拒絕，請在瀏覽器設定中允許權限後再試一次。'
          );
        case 'NotFoundError':
        case 'DevicesNotFoundError':
          return new Error(
            '找不到可用的攝影機裝置，請確認設備已正確連接。'
          );
        case 'NotReadableError':
        case 'TrackStartError':
          return new Error(
            '攝影機目前正被其他應用程式佔用，請關閉後再試一次。'
          );
        case 'OverconstrainedError':
          return new Error(
            '無法套用指定的攝影機裝置或解析度設定，請改用預設攝影機。'
          );
        default:
          return new Error(`無法開啟攝影機：${error.message || error.name}`);
      }
    }

    if (error instanceof Error) {
      return error;
    }

    return new Error('啟動攝影機時發生未知錯誤。');
  }
}
