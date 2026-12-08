import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraController } from '../cameraController';

describe('CameraController', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists videoinput devices only', async () => {
    vi.stubGlobal('navigator', {
      mediaDevices: {
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'audioinput', deviceId: 'mic-1', label: 'Mic' },
          { kind: 'videoinput', deviceId: 'cam-1', label: 'Front Camera' },
          { kind: 'videoinput', deviceId: 'cam-2', label: 'USB Camera' },
        ]),
      },
    });

    const controller = new CameraController();
    const devices = await controller.listVideoDevices();
    expect(devices).toHaveLength(2);
    expect(devices.map((d) => d.deviceId)).toEqual(['cam-1', 'cam-2']);
  });

  it('starts stream with 1280x720@30fps and stops tracks cleanly', async () => {
    const stopTrack = vi.fn();
    const mockStream = {
      getTracks: () => [{ stop: stopTrack }],
      getVideoTracks: () => [{ readyState: 'live', stop: stopTrack }],
    } as unknown as MediaStream;

    const getUserMedia = vi.fn().mockResolvedValue(mockStream);
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia },
    });

    const videoEl = {
      srcObject: null as MediaStream | null,
      playsInline: false,
      muted: false,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
    } as unknown as HTMLVideoElement;

    const controller = new CameraController();
    const stream = await controller.start(videoEl, 'cam-1');

    expect(stream).toBe(mockStream);
    expect(getUserMedia).toHaveBeenCalledWith({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
        deviceId: { exact: 'cam-1' },
      },
      audio: false,
    });
    expect(videoEl.srcObject).toBe(mockStream);
    expect(controller.isActive()).toBe(true);

    controller.stop();
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(videoEl.pause).toHaveBeenCalledTimes(1);
    expect(videoEl.srcObject).toBeNull();
    expect(controller.isActive()).toBe(false);
  });

  it('maps NotAllowedError and NotFoundError to Traditional Chinese messages', async () => {
    const videoEl = {
      play: vi.fn(),
      pause: vi.fn(),
    } as unknown as HTMLVideoElement;

    const controller = new CameraController();

    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError')),
      },
    });
    await expect(controller.start(videoEl)).rejects.toThrow('權限遭到拒絕');

    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(new DOMException('No device', 'NotFoundError')),
      },
    });
    await expect(controller.start(videoEl)).rejects.toThrow('找不到可用的攝影機裝置');
  });
});
