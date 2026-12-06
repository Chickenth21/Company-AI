import '@testing-library/jest-dom/vitest';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const engineMockState = vi.hoisted(() => ({
  shouldThrowOnConstruct: false,
  instances: [] as Array<{
    updateSceneState: ReturnType<typeof vi.fn>;
    focusPreset: ReturnType<typeof vi.fn>;
    focusMeetingRoom: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
    canvas: HTMLCanvasElement;
  }>,
}));

vi.mock('../src/scene/OfficeEngine', () => {
  return {
    OfficeEngine: class MockOfficeEngine {
      readonly updateSceneState = vi.fn();
      readonly focusPreset = vi.fn();
      readonly focusMeetingRoom = vi.fn();
      readonly dispose: ReturnType<typeof vi.fn>;
      readonly canvas: HTMLCanvasElement;

      constructor(options: { container: HTMLElement }) {
        if (engineMockState.shouldThrowOnConstruct) {
          throw new Error('WebGL unsupported in test');
        }
        this.canvas = document.createElement('canvas');
        options.container.appendChild(this.canvas);
        this.dispose = vi.fn(() => {
          this.canvas.remove();
        });
        engineMockState.instances.push(this);
      }
    },
  };
});

import { OfficeViewport3D } from '../src/components/OfficeViewport3D';

describe('OfficeViewport3D (WebGL Fallback, webglcontextlost & Cleanup — BUG-15, IMP-03)', () => {
  afterEach(() => {
    engineMockState.shouldThrowOnConstruct = false;
    engineMockState.instances = [];
    cleanup();
  });

  it('gọi onWebGLUnavailable khi khởi tạo OfficeEngine ném lỗi WebGL', () => {
    engineMockState.shouldThrowOnConstruct = true;
    const onWebGLUnavailable = vi.fn();

    render(
      <OfficeViewport3D
        task={null}
        selectedRole="ceo"
        cameraPreset={0}
        cameraPresetTrigger={0}
        focusMeetingTrigger={0}
        autoFollow={false}
        meetingRoles={[]}
        speakerRole={null}
        speakerText={null}
        onSelectRole={vi.fn()}
        onUserCameraControl={vi.fn()}
        onWebGLUnavailable={onWebGLUnavailable}
      />
    );

    expect(onWebGLUnavailable).toHaveBeenCalledTimes(1);
    expect(onWebGLUnavailable.mock.calls[0][0]).toMatch(/2D Lite/i);
  });

  it('bắt sự kiện webglcontextlost trên canvas, chặn mặc định và dọn dẹp dispose() khi unmount', () => {
    const onWebGLUnavailable = vi.fn();

    const { rerender, unmount } = render(
      <OfficeViewport3D
        task={null}
        selectedRole="ba"
        cameraPreset={0}
        cameraPresetTrigger={0}
        focusMeetingTrigger={0}
        autoFollow={false}
        meetingRoles={[]}
        overrideMeetingRoles={true}
        speakerRole={null}
        speakerText={null}
        onSelectRole={vi.fn()}
        onUserCameraControl={vi.fn()}
        onWebGLUnavailable={onWebGLUnavailable}
      />
    );

    expect(engineMockState.instances).toHaveLength(1);
    const engine = engineMockState.instances[0];
    expect(engine.updateSceneState).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selectedRole: 'ba',
        overrideMeetingRoles: true,
      })
    );

    // Gửi sự kiện webglcontextlost lên canvas -> gọi preventDefault & callback
    const lostEvent = new Event('webglcontextlost', { cancelable: true });
    engine.canvas.dispatchEvent(lostEvent);
    expect(lostEvent.defaultPrevented).toBe(true);
    expect(onWebGLUnavailable).toHaveBeenCalledTimes(1);

    // Cập nhật prop
    rerender(
      <OfficeViewport3D
        task={null}
        selectedRole="architect"
        cameraPreset={0}
        cameraPresetTrigger={0}
        focusMeetingTrigger={0}
        autoFollow={false}
        meetingRoles={['ba', 'architect']}
        overrideMeetingRoles={false}
        speakerRole="ba"
        speakerText="Test"
        onSelectRole={vi.fn()}
        onUserCameraControl={vi.fn()}
        onWebGLUnavailable={onWebGLUnavailable}
      />
    );
    expect(engine.updateSceneState).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selectedRole: 'architect',
        overrideMeetingRoles: false,
      })
    );

    // Unmount gọi dispose()
    unmount();
    expect(engine.dispose).toHaveBeenCalledTimes(1);
  });
});
