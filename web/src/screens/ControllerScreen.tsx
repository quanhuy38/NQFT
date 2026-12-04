// Màn hình tay cầm — chuyển từ ControllerScreen của NQFT (juctxy.github.io/NQFT).
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bluetooth, BookOpen, Circle, FlaskConical, Settings, Square, Triangle, X } from 'lucide-react';
import { useControlMode } from '../drive/controlMode';
import { clampJoystick, type Vec } from '../drive/driveModel';
import { useTestMode } from '../drive/testMode';
import { useController } from '../drive/ControllerContext';
import { nearbyDeviceName, useBluetooth } from '../hooks/BluetoothContext';
import { useDriveInput } from '../hooks/useDriveInput';
import { ButtonBit } from '../protocol/constants';
import { Pressable, Text, View, shadow, sx, type Style } from '../ui/rn';
import { BluetoothPicker } from './BluetoothPicker';
import { SpeedPresetSelector } from './SpeedPresetSelector';
import logo from '../assets/logo.jpg';

const CANVAS_W = 840;
// topBar (82 + 10) + gamepadBody (320) = 412 -> giữ đủ 416 để không bị cắt khi xoay ngang trên iPhone.
const CANVAS_H = 416;
const KNOB_RANGE = 60;
const JOY_CENTER = 95;

/**
 * Đo kích thước vùng hiển thị thực tế (đã trừ safe-area tai thỏ / thanh địa chỉ Bluefy).
 * Lắng nghe ResizeObserver + resize + visualViewport + orientationchange (đo lại sau hiệu ứng xoay iOS)
 * và đưa scroll về (0, 0) để tránh lệch vùng chạm trên WKWebView.
 */
function useContainerSize(ref: RefObject<HTMLDivElement | null>) {
  const [v, setV] = useState(() => ({
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
  }));
  useEffect(() => {
    const read = () => {
      const el = ref.current;
      const width = el?.clientWidth || window.visualViewport?.width || window.innerWidth;
      const height = el?.clientHeight || window.visualViewport?.height || window.innerHeight;
      setV((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    const onResize = () => {
      window.scrollTo(0, 0);
      read();
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const onOrient = () => {
      window.scrollTo(0, 0);
      read();
      timers.push(setTimeout(() => { window.scrollTo(0, 0); read(); }, 120));
      timers.push(setTimeout(() => { window.scrollTo(0, 0); read(); }, 350));
    };
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    if (ro && ref.current) ro.observe(ref.current);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrient);
    document.addEventListener('fullscreenchange', onOrient);
    document.addEventListener('webkitfullscreenchange', onOrient);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      timers.forEach(clearTimeout);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrient);
      document.removeEventListener('fullscreenchange', onOrient);
      document.removeEventListener('webkitfullscreenchange', onOrient);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, [ref]);
  return v;
}

function hasTouchId(list: TouchList, id: number): boolean {
  for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return true;
  return false;
}

/** Joystick analog 360°: chạm vào đâu, núm nhảy tới đó; thả tay về giữa. Hỗ trợ đa điểm iOS/Bluefy. */
function Joystick({ wheelType, onChange }: { wheelType: string; onChange: (v: Vec) => void }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const joyRef = useRef<HTMLDivElement | null>(null);
  const active = useRef<{ kind: 'touch' | 'pointer'; id: number; scale: number; left: number; top: number } | null>(null);
  const lastTouchMs = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const move = useCallback((clientX: number, clientY: number) => {
    const a = active.current;
    if (!a) return;
    const o = clampJoystick((clientX - a.left) / a.scale - JOY_CENTER, (clientY - a.top) / a.scale - JOY_CENTER, KNOB_RANGE);
    setPos(o);
    // Độ kéo thô 0..1 theo bán kính; vùng chết chỉ áp 1 lần trong mapDrive (normalizeJoystick).
    onChangeRef.current({ x: o.x / KNOB_RANGE, y: -o.y / KNOB_RANGE });
  }, []);

  const reset = useCallback(() => {
    if (!active.current) return;
    active.current = null;
    setPos({ x: 0, y: 0 });
    onChangeRef.current({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const el = joyRef.current;
    // Gắn listener { passive: false } trực tiếp để gọi preventDefault() — chặn iOS/Bluefy focus, cuộn, hay nuốt cử chỉ.
    const onElTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      lastTouchMs.current = Date.now();
      if (active.current?.kind === 'touch' && !hasTouchId(e.touches, active.current.id)) active.current = null;
      if (active.current) return;
      const t = e.changedTouches[0];
      if (!t || !el) return;
      const r = el.getBoundingClientRect();
      active.current = { kind: 'touch', id: t.identifier, scale: r.width / 190, left: r.left, top: r.top };
      move(t.clientX, t.clientY);
    };
    const onElTouchMove = (e: TouchEvent) => {
      if (active.current?.kind === 'touch') e.preventDefault();
    };
    const onWinTouchMove = (e: TouchEvent) => {
      const a = active.current;
      if (!a || a.kind !== 'touch') return;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === a.id) {
          move(e.touches[i].clientX, e.touches[i].clientY);
          return;
        }
      }
    };
    const onWinTouchEnd = (e: TouchEvent) => {
      const a = active.current;
      if (!a || a.kind !== 'touch') return;
      if (e.touches.length === 0 || hasTouchId(e.changedTouches, a.id) || !hasTouchId(e.touches, a.id)) reset();
    };
    const onWinPointerMove = (e: PointerEvent) => {
      if (active.current?.kind === 'pointer' && active.current.id === e.pointerId) move(e.clientX, e.clientY);
    };
    const onWinPointerEnd = (e: PointerEvent) => {
      if (active.current?.kind === 'pointer' && active.current.id === e.pointerId) reset();
    };
    el?.addEventListener('touchstart', onElTouchStart, { passive: false });
    el?.addEventListener('touchmove', onElTouchMove, { passive: false });
    window.addEventListener('touchmove', onWinTouchMove, true);
    window.addEventListener('touchend', onWinTouchEnd, true);
    window.addEventListener('touchcancel', onWinTouchEnd, true);
    window.addEventListener('pointermove', onWinPointerMove, true);
    window.addEventListener('pointerup', onWinPointerEnd, true);
    window.addEventListener('pointercancel', onWinPointerEnd, true);
    return () => {
      el?.removeEventListener('touchstart', onElTouchStart);
      el?.removeEventListener('touchmove', onElTouchMove);
      window.removeEventListener('touchmove', onWinTouchMove, true);
      window.removeEventListener('touchend', onWinTouchEnd, true);
      window.removeEventListener('touchcancel', onWinTouchEnd, true);
      window.removeEventListener('pointermove', onWinPointerMove, true);
      window.removeEventListener('pointerup', onWinPointerEnd, true);
      window.removeEventListener('pointercancel', onWinPointerEnd, true);
      if (active.current) {
        active.current = null;
        onChangeRef.current({ x: 0, y: 0 });
      }
    };
  }, [move, reset]);

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || Date.now() - lastTouchMs.current < 600) return;
    if (active.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* iOS / Bluefy WKWebView có thể từ chối setPointerCapture */
    }
    active.current = { kind: 'pointer', id: e.pointerId, scale: r.width / 190, left: r.left, top: r.top };
    move(e.clientX, e.clientY);
  };

  return (
    <View
      ref={joyRef}
      role="slider"
      aria-label="Cần điều khiển analog 360 độ"
      title={wheelType === 'standard' ? 'Kéo lên xuống để tiến lùi, trái phải để rẽ; kéo càng xa càng mạnh' : 'Kéo theo hướng muốn đi; kéo càng xa càng mạnh'}
      style={s.joystick}
      className="rn-touch"
      onPointerDown={down}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ArrowUp color="rgba(244,117,24,0.6)" size={14} style={s.arrowUp} />
      <ArrowDown color="rgba(244,117,24,0.6)" size={14} style={s.arrowDown} />
      <ArrowLeft color="rgba(244,117,24,0.6)" size={14} style={s.arrowLeft} />
      <ArrowRight color="rgba(244,117,24,0.6)" size={14} style={s.arrowRight} />
      <View style={[s.joystickKnob, { transform: `translate(${pos.x}px, ${pos.y}px)`, pointerEvents: 'none' }]}>
        <View style={s.joystickKnobInner} />
      </View>
    </View>
  );
}

/**
 * D-pad 4 NÚT LÊN / XUỐNG / TRÁI / PHẢI, thay cho joystick (Cài đặt → Tay điều khiển).
 * Mỗi nút là 1 bit ở byte 5 của gói CONTROL (giống các nút △ ✕ □ ○), không gửi x, y.
 * Giữ nhiều nút cùng lúc được; xe tự quyết làm gì với từng nút.
 */
function DPad({ onDown, onUp }: { onDown: (bit: number) => void; onUp: (bit: number) => void }) {
  // Rời màn hình khi đang giữ -> thả các nút đang giữ.
  const held = useRef(new Set<number>());
  const release = useRef(onUp);
  release.current = onUp;
  useEffect(() => () => held.current.forEach((bit) => release.current(bit)), []);
  const btn = (bit: number, label: string, style: Style, icon: ReactNode) => (
    <HoldButton
      label={label}
      style={sx(s.dpadButton, style)}
      pressedStyle={s.dpadPressed}
      onDown={() => {
        held.current.add(bit);
        onDown(bit);
      }}
      onUp={() => {
        held.current.delete(bit);
        onUp(bit);
      }}
    >
      {icon}
    </HoldButton>
  );
  return (
    <View role="group" aria-label="D-pad lên xuống trái phải" style={s.dpad}>
      {btn(ButtonBit.Up, 'LÊN', s.dpadUp, <ArrowUp color="#fff" size={30} strokeWidth={2.6} />)}
      {btn(ButtonBit.Down, 'XUỐNG', s.dpadDown, <ArrowDown color="#fff" size={30} strokeWidth={2.6} />)}
      {btn(ButtonBit.Left, 'TRÁI', s.dpadLeft, <ArrowLeft color="#fff" size={30} strokeWidth={2.6} />)}
      {btn(ButtonBit.Right, 'PHẢI', s.dpadRight, <ArrowRight color="#fff" size={30} strokeWidth={2.6} />)}
      <View style={[s.dpadCenter, { pointerEvents: 'none' }]} />
    </View>
  );
}

/**
 * Nút giữ-để-kích-hoạt; nhiều nút có thể giữ cùng lúc với joystick.
 * Dùng <div> (không bị iOS focus/zoom như <button>) + native touchstart { passive: false } gọi preventDefault()
 * để tránh Bluefy Fullscreen nuốt cử chỉ hoặc làm kẹt nút sau lần chạm đầu tiên.
 */
function HoldButton({
  label,
  style,
  pressedStyle,
  children,
  onDown,
  onUp,
}: {
  label: string;
  style: Style;
  pressedStyle: Style;
  children: ReactNode;
  onDown: () => void;
  onUp: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const btnRef = useRef<HTMLDivElement | null>(null);
  const active = useRef<{ kind: 'touch' | 'pointer' | 'key'; id: number } | null>(null);
  const lastTouchMs = useRef(0);
  const onDownRef = useRef(onDown);
  const onUpRef = useRef(onUp);
  onDownRef.current = onDown;
  onUpRef.current = onUp;

  const start = useCallback((kind: 'touch' | 'pointer' | 'key', id: number) => {
    if (active.current) return;
    active.current = { kind, id };
    setPressed(true);
    onDownRef.current();
  }, []);

  const release = useCallback(() => {
    if (!active.current) return;
    active.current = null;
    setPressed(false);
    onUpRef.current();
  }, []);

  useEffect(() => {
    const el = btnRef.current;
    const onElTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      lastTouchMs.current = Date.now();
      // Nếu lần chạm trước bị rớt touchend (id không còn trong e.touches) -> tự gỡ khóa.
      if (active.current?.kind === 'touch' && !hasTouchId(e.touches, active.current.id)) release();
      const t = e.changedTouches[0];
      if (t) start('touch', t.identifier);
    };
    const onElTouchEnd = (e: TouchEvent) => {
      const a = active.current;
      if (!a || a.kind !== 'touch') return;
      if (e.touches.length === 0 || hasTouchId(e.changedTouches, a.id) || !hasTouchId(e.touches, a.id)) release();
    };
    const onWinTouchEnd = (e: TouchEvent) => {
      const a = active.current;
      if (!a || a.kind !== 'touch') return;
      if (e.touches.length === 0 || hasTouchId(e.changedTouches, a.id) || !hasTouchId(e.touches, a.id)) release();
    };
    const onWinPointerEnd = (e: PointerEvent) => {
      const a = active.current;
      if (!a || a.kind !== 'pointer' || e.pointerId !== a.id) return;
      release();
    };
    el?.addEventListener('touchstart', onElTouchStart, { passive: false });
    el?.addEventListener('touchend', onElTouchEnd, { passive: false });
    el?.addEventListener('touchcancel', onElTouchEnd, { passive: false });
    window.addEventListener('touchend', onWinTouchEnd, true);
    window.addEventListener('touchcancel', onWinTouchEnd, true);
    window.addEventListener('pointerup', onWinPointerEnd, true);
    window.addEventListener('pointercancel', onWinPointerEnd, true);
    return () => {
      el?.removeEventListener('touchstart', onElTouchStart);
      el?.removeEventListener('touchend', onElTouchEnd);
      el?.removeEventListener('touchcancel', onElTouchEnd);
      window.removeEventListener('touchend', onWinTouchEnd, true);
      window.removeEventListener('touchcancel', onWinTouchEnd, true);
      window.removeEventListener('pointerup', onWinPointerEnd, true);
      window.removeEventListener('pointercancel', onWinPointerEnd, true);
      if (active.current) {
        active.current = null;
        onUpRef.current();
      }
    };
  }, [start, release]);

  return (
    <div
      ref={btnRef}
      role="button"
      tabIndex={0}
      aria-label={label}
      className="rn-v rn-p rn-touch"
      style={sx(style, pressed && pressedStyle)}
      onPointerDown={(e) => {
        // Cảm ứng đã xử lý bằng native touchstart; bỏ qua sự kiện chuột giả iOS bắn sau chạm.
        if (e.pointerType === 'touch' || Date.now() - lastTouchMs.current < 600) return;
        start('pointer', e.pointerId);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* không bắt buộc vì đã có listener trên window */
        }
      }}
      onPointerUp={(e) => {
        if (active.current?.kind === 'pointer' && active.current.id === e.pointerId) release();
      }}
      onPointerCancel={(e) => {
        if (active.current?.kind === 'pointer' && active.current.id === e.pointerId) release();
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !active.current) {
          e.preventDefault();
          start('key', 0);
        }
      }}
      onKeyUp={() => {
        if (active.current?.kind === 'key') release();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}

export function ControllerScreen({ onOpenInstructions, onOpenSettings }: { onOpenInstructions: () => void; onOpenSettings: () => void }) {
  const { driveSettings, activeDriveProfile: profile, driveSettingsReady, selectSpeedLevel } = useController();
  const bt = useBluetooth();
  const testMode = useTestMode();
  // Ngoài chế độ TEST: không có mức tốc độ, gói CONTROL không mang byte speedPwm.
  const drive = useDriveInput(bt.controlLoop, profile, driveSettings.activeLevel, bt.connectionKey, bt.carSpeed, testMode);
  const noPwmPin = Boolean(bt.connectedDevice) && bt.carSpeed.noPwmPin;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const viewport = useContainerSize(rootRef);
  const scale = 0.96 * Math.min(viewport.width / CANVAS_W, viewport.height / CANVAS_H);
  const orientation = viewport.width >= viewport.height ? 'landscape' : 'portrait';
  const [controlMode] = useControlMode();
  // PWM thật do vi điều khiển trên xe báo lên (Car.reportPwm); null = xe chưa báo.
  const wheelPwm = bt.carPwm;

  // Xoay dọc <-> ngang: dừng input đang giữ (nếu có) để tránh kẹt lệnh.
  const stopDriveRef = useRef(drive.stop);
  stopDriveRef.current = drive.stop;
  useEffect(() => {
    stopDriveRef.current();
  }, [orientation]);

  const onJoystickChange = (value: Vec) => drive.setJoystick(value);
  const onRotateChange = (value: number) => drive.setRotate(value);

  const openPicker = useCallback(() => {
    setPickerVisible(true);
    if (!bt.connectedDevice && !bt.isConnecting) bt.scan();
  }, [bt]);
  const closePicker = useCallback(() => {
    setPickerVisible(false);
    bt.stopScan();
  }, [bt]);

  const action = (code: number) => ({ onDown: () => drive.pressButton(code), onUp: () => drive.releaseButton(code) });

  return (
    <View ref={rootRef} style={s.root}>
      {/* Khung bao đúng kích thước sau scale + đổi key khi xoay dọc/ngang để ép iOS/Bluefy tính lại hit-box */}
      <View style={{ width: CANVAS_W * scale, height: CANVAS_H * scale, position: 'relative' }}>
        <View
          key={orientation}
          style={[
            s.canvas,
            {
              position: 'absolute',
              left: 0,
              top: 0,
              transformOrigin: 'top left',
              transform: `scale(${scale})`,
            },
          ]}
        >
        <View style={s.topBar}>
          <View style={s.brand}>
            <img src={logo} alt="" style={s.logo} />
            <Text style={s.brandName}>
              <Text style={s.brandAccent}>Watt'up</Text> Debuggers
            </Text>
          </View>

          <View style={s.levelGroup}>
            <View style={s.levelHeader}>
              <Text style={s.wheelTypeLabel}>
                Bánh: {profile.wheelType === 'standard' ? 'Standard' : profile.wheelType === 'omni' ? 'Omni' : 'Mecanum'}
              </Text>
              {/* Vào / thoát chế độ TEST ở Cài đặt -> 03 · Nâng cao; ở đây chỉ báo đang bật. */}
              {testMode ? (
                <View role="status" aria-label="Đang ở chế độ TEST" style={[s.testChip, s.testChipOn]}>
                  <FlaskConical color="#fff" size={11} />
                  <Text style={s.testChipTextOn}>TEST</Text>
                </View>
              ) : null}
            </View>
            <SpeedPresetSelector
              level={driveSettings.activeLevel}
              wheelPwm={wheelPwm}
              showLevels={testMode}
              noPwmPin={noPwmPin}
              ready={driveSettingsReady}
              onSelectLevel={selectSpeedLevel}
            />
          </View>

          <View style={s.rightTopStack}>
            <Pressable
              label={bt.connectedDevice ? `Manage Bluetooth connection to ${nearbyDeviceName(bt.connectedDevice)}` : 'Connect to a Bluetooth device'}
              onPress={openPicker}
              style={[s.bluetoothButton, bt.connectedDevice && s.connectedButton]}
            >
              <Bluetooth color="#f47518" size={16} />
              <Text numberOfLines={1} style={s.bluetoothText}>
                {bt.isConnecting ? 'CONNECTING' : bt.connectedDevice ? nearbyDeviceName(bt.connectedDevice).toUpperCase() : 'BLUETOOTH'}
              </Text>
            </Pressable>
            <View style={s.subNavRow}>
              <Pressable onPress={onOpenInstructions} style={[s.topNavButton, s.instructionButton]}>
                <BookOpen color="#f47518" size={13} />
                <Text style={s.topNavText}>INSTRUCTION</Text>
              </Pressable>
              <Pressable
                label="Settings"
                onPress={() => {
                  drive.stop();
                  onOpenSettings();
                }}
                style={[s.topNavButton, s.settingsButton]}
              >
                <Settings color="#06324d" size={14} />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={s.gamepadBody}>
          <View style={[s.gamepadBridge, { pointerEvents: 'none' }]} />
          <View style={s.gripCircle}>
            {controlMode === 'dpad' ? (
              <DPad onDown={(bit) => drive.pressButton(bit)} onUp={(bit) => drive.releaseButton(bit)} />
            ) : (
              <Joystick wheelType={profile.wheelType} onChange={onJoystickChange} />
            )}
          </View>

          <View style={s.centerButtons}>
            <HoldButton label="FUNC 1" style={s.functionButton} pressedStyle={s.pressedButton} {...action(ButtonBit.Func1)}>
              <Text style={s.functionText}>FUNC 1</Text>
            </HoldButton>
            <HoldButton label="FUNC 2" style={s.functionButton} pressedStyle={s.pressedButton} {...action(ButtonBit.Func2)}>
              <Text style={s.functionText}>FUNC 2</Text>
            </HoldButton>
            {profile.wheelType !== 'standard' ? (
              <View style={s.rotateControls}>
                <HoldButton label="QUẸO TRÁI" style={s.rotateButton} pressedStyle={s.pressedButton} onDown={() => onRotateChange(-1)} onUp={() => onRotateChange(0)}>
                  <Text style={s.rotateButtonText}>QUẸO TRÁI</Text>
                </HoldButton>
                <HoldButton label="QUẸO PHẢI" style={s.rotateButton} pressedStyle={s.pressedButton} onDown={() => onRotateChange(1)} onUp={() => onRotateChange(0)}>
                  <Text style={s.rotateButtonText}>QUẸO PHẢI</Text>
                </HoldButton>
              </View>
            ) : null}
          </View>

          <View style={s.gripCircle}>
            <View style={s.actionPad}>
              <HoldButton label="Cản banh" style={sx(s.actionButton, s.actionTop)} pressedStyle={s.pressedButton} {...action(ButtonBit.Triangle)}>
                <Triangle color="#fff" size={22} strokeWidth={2.5} />
              </HoldButton>
              <HoldButton label="Sút banh" style={sx(s.actionButton, s.actionBottom)} pressedStyle={s.pressedButton} {...action(ButtonBit.Cross)}>
                <X color="#fff" size={24} strokeWidth={2.5} />
              </HoldButton>
              <HoldButton label="Chức năng 3" style={sx(s.actionButton, s.actionLeft)} pressedStyle={s.pressedButton} {...action(ButtonBit.Square)}>
                <Square color="#fff" size={22} strokeWidth={2.2} />
              </HoldButton>
              <HoldButton label="Chức năng 4" style={sx(s.actionButton, s.actionRight)} pressedStyle={s.pressedButton} {...action(ButtonBit.Circle)}>
                <Circle color="#fff" size={22} strokeWidth={2.2} />
              </HoldButton>
            </View>
          </View>
        </View>
        </View>
      </View>

      <BluetoothPicker
        visible={pickerVisible}
        linkKind={bt.linkKind}
        devices={bt.devices}
        isScanning={bt.isScanning}
        isConnecting={bt.isConnecting}
        connectedDevice={bt.connectedDevice}
        error={bt.error}
        onClose={closePicker}
        onScan={bt.scan}
        onConnect={bt.connect}
        onDisconnect={bt.disconnect}
      />
    </View>
  );
}

const s: Record<string, Style> = {
  root: { alignItems: 'center', backgroundColor: '#f1f5f9', flex: '1 1 0%', justifyContent: 'center', overflow: 'hidden' },
  canvas: { alignItems: 'center', height: CANVAS_H, justifyContent: 'center', width: CANVAS_W },
  topBar: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    height: 82,
    justifyContent: 'space-between',
    marginBottom: 10,
    position: 'relative',
    width: 820,
    zIndex: 5,
  },
  brand: { alignItems: 'center', flexDirection: 'row', gap: 10, marginTop: 5, width: 200 },
  logo: { height: 44, width: 44, objectFit: 'contain', flexShrink: 0 },
  brandName: { color: '#06324d', flexShrink: 1, fontSize: 16, fontWeight: 900 },
  brandAccent: { color: '#0b8795' },
  levelGroup: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderRadius: 12,
    borderWidth: 1,
    gap: 5,
    padding: '7px 10px',
    position: 'relative',
    zIndex: 10,
    transform: 'translateX(-16px)',
  },
  wheelTypeLabel: { color: '#334155', fontSize: 11, fontWeight: 700 },
  levelHeader: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  testChip: {
    alignItems: 'center',
    borderColor: '#06324d',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 3,
    height: 18,
    padding: '0 7px',
  },
  testChipOn: { backgroundColor: '#f47518', borderColor: '#f47518' },
  testChipTextOn: { color: '#fff', fontSize: 9, fontWeight: 800 },
  rightTopStack: { alignItems: 'stretch', gap: 6 },
  bluetoothButton: {
    alignItems: 'center',
    backgroundColor: '#06324d',
    borderBottomLeftRadius: 12,
    borderTopRightRadius: 12,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    padding: '10px 18px',
    width: 150,
  },
  connectedButton: { backgroundColor: '#16a34a' },
  bluetoothText: { color: '#fff', flexShrink: 1, fontSize: 12, fontWeight: 700 },
  subNavRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  topNavButton: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: '#06324d',
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    height: 28,
    justifyContent: 'center',
    ...shadow('#000000', 0.06, 4, 2),
  },
  instructionButton: { flex: '1 1 0%', gap: 4, paddingLeft: 10, paddingRight: 10 },
  settingsButton: { width: 36 },
  topNavText: { color: '#06324d', fontSize: 10, fontWeight: 700 },
  gamepadBody: { alignItems: 'center', flexDirection: 'row', height: 320, justifyContent: 'space-between', position: 'relative', width: 780 },
  gamepadBridge: {
    backgroundColor: '#06324d',
    height: 210,
    left: '50%',
    position: 'absolute',
    top: 20,
    transform: 'translateX(-170px)',
    width: 340,
    zIndex: 0,
  },
  gripCircle: {
    alignItems: 'center',
    backgroundColor: '#06324d',
    borderRadius: 155,
    height: 310,
    justifyContent: 'center',
    width: 310,
    zIndex: 1,
    ...shadow('#000000', 0.3, 12, 10),
  },
  joystick: {
    alignItems: 'center',
    backgroundColor: '#042337',
    borderColor: '#0b476b',
    borderRadius: 95,
    borderWidth: 4,
    height: 190,
    justifyContent: 'center',
    width: 190,
  },
  arrowUp: { position: 'absolute', top: 8 },
  arrowDown: { bottom: 8, position: 'absolute' },
  arrowLeft: { left: 8, position: 'absolute' },
  arrowRight: { position: 'absolute', right: 8 },
  joystickKnob: {
    alignItems: 'center',
    backgroundColor: '#f47518',
    borderColor: '#ffad66',
    borderRadius: 30,
    borderWidth: 4,
    height: 60,
    justifyContent: 'center',
    width: 60,
    ...shadow('#000000', 0.5, 8, 6),
  },
  joystickKnobInner: { borderColor: 'rgba(255,255,255,0.4)', borderRadius: 12, borderWidth: 2, height: 24, width: 24 },
  dpad: { height: 210, position: 'relative', width: 210 },
  dpadButton: {
    alignItems: 'center',
    backgroundColor: '#f47518',
    borderColor: '#ffad66',
    borderRadius: 14,
    borderWidth: 3,
    height: 70,
    justifyContent: 'center',
    position: 'absolute',
    width: 70,
    ...shadow('#000000', 0.3, 6, 4),
  },
  dpadUp: { left: 70, top: 0 },
  dpadDown: { bottom: 0, left: 70 },
  dpadLeft: { left: 0, top: 70 },
  dpadRight: { right: 0, top: 70 },
  dpadCenter: { backgroundColor: '#042337', borderRadius: 10, height: 50, left: 80, position: 'absolute', top: 80, width: 50 },
  dpadPressed: { backgroundColor: '#10b981', borderColor: '#d1fae5' },
  centerButtons: { alignItems: 'center', gap: 12, marginTop: -40, zIndex: 2 },
  rotateControls: { flexDirection: 'row', gap: 6 },
  rotateButton: { alignItems: 'center', backgroundColor: '#0b8795', borderRadius: 8, justifyContent: 'center', minHeight: 34, paddingLeft: 8, paddingRight: 8 },
  rotateButtonText: { color: '#fff', fontSize: 9, fontWeight: 800 },
  functionButton: {
    alignItems: 'center',
    backgroundColor: '#f47518',
    borderColor: '#fff',
    borderRadius: 20,
    borderWidth: 2,
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 10,
    width: 105,
    ...shadow('#000000', 0.2, 4, 4),
  },
  functionText: { color: '#fff', fontSize: 11, fontWeight: 700 },
  actionPad: { height: 220, position: 'relative', width: 220 },
  actionButton: {
    alignItems: 'center',
    backgroundColor: '#f47518',
    borderRadius: 35,
    height: 70,
    justifyContent: 'center',
    position: 'absolute',
    width: 70,
    ...shadow('#000000', 0.3, 6, 4),
  },
  actionTop: { left: 75, top: 0 },
  actionBottom: { bottom: 0, left: 75 },
  actionLeft: { left: 0, top: 75 },
  actionRight: { right: 0, top: 75 },
  pressedButton: { backgroundColor: '#10b981', borderColor: '#d1fae5', opacity: 0.95 },
};
