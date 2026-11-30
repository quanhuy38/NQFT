import { theme } from '../theme';
import type { ControlMode } from '../../../drive/controlMode';
import type { WheelType } from '../../../drive/driveModel';
import { Pressable, Text, View, type Style } from '../../../ui/rn';

const OPTIONS: { mode: ControlMode; name: string; detail: string }[] = [
  { mode: 'joystick', name: 'Joystick', detail: 'Cần analog 360°, kéo theo hướng muốn đi' },
  { mode: 'dpad', name: 'D-pad', detail: '4 nút LÊN / XUỐNG / TRÁI / PHẢI' },
];

interface ControllerSubPageProps {
  mode: ControlMode;
  wheelType: WheelType;
  onChange: (mode: ControlMode) => void;
}

export function ControllerSubPage({ mode, wheelType, onChange }: ControllerSubPageProps) {
  const standard = wheelType === 'standard';
  return (
    <View style={s.container}>
      <View style={s.sectionCard}>
        <Text style={s.sectionTitle}>Cách điều khiển hướng</Text>
        <Text style={s.hintText}>Chọn thứ hiện ở bên trái màn hình tay cầm. Các nút FUNC, △ ✕ □ ○ và QUẸO giữ nguyên.</Text>
        <View style={s.options}>
          {OPTIONS.map((o) => {
            const selected = mode === o.mode;
            return (
              <Pressable
                key={o.mode}
                label={`Cách điều khiển: ${o.name}`}
                selected={selected}
                onPress={() => onChange(o.mode)}
                style={[s.option, selected && s.optionSelected]}
              >
                <Text style={[s.optionName, selected && s.optionNameSelected]}>{o.name}</Text>
                <Text style={s.optionDetail}>{o.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={s.sectionCard}>
        <Text style={s.sectionTitle}>Dữ liệu gửi xuống xe</Text>
        <Text style={s.hintText}>
          Joystick và D-pad gửi giống hệt nhau, xe không cần nạp lại code: chỉ dùng byte y (byte 1) và byte x (byte 2) của gói
          CONTROL, mỗi byte là 0 hoặc ±100. Nhanh chậm do code trên xe quyết định (mức Chậm / Vừa / Nhanh chỉ có ở chế độ TEST).
        </Text>
        <View style={s.table}>
          {[
            ['LÊN', 'y = +100', 'Car.data().y > 0'],
            ['XUỐNG', 'y = −100', 'Car.data().y < 0'],
            ['PHẢI', 'x = +100', 'Car.data().x > 0'],
            ['TRÁI', 'x = −100', 'Car.data().x < 0'],
          ].map(([k, v, c]) => (
            <View key={k} style={s.row}>
              <Text style={s.cellKey}>{k}</Text>
              <Text style={s.cellVal}>{v}</Text>
              <Text style={s.cellCode}>{c}</Text>
            </View>
          ))}
        </View>
        <Text style={s.hintText}>
          {standard
            ? 'Bánh Standard: chỉ 4 hướng. Giữ LÊN + PHẢI cùng lúc vẫn chỉ tiến (trục dọc được ưu tiên); TRÁI / PHẢI = xoay tại chỗ.'
            : 'Bánh Omni / Mecanum: giữ 2 nút cùng lúc để đi chéo (ví dụ LÊN + PHẢI → x = y = +100); TRÁI / PHẢI = đi ngang.'}
        </Text>
      </View>
    </View>
  );
}

const s: Record<string, Style> = {
  container: { gap: 14 },
  sectionCard: {
    backgroundColor: theme.card,
    borderColor: theme.cardBorder,
    borderRadius: 14,
    borderStyle: 'solid',
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  sectionTitle: { color: theme.text, fontSize: 15, fontWeight: 800 },
  hintText: { color: theme.textMuted, fontSize: 12, lineHeight: '17px' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    backgroundColor: theme.backgroundSubtle,
    borderColor: theme.border,
    borderRadius: 10,
    borderStyle: 'solid',
    borderWidth: 1,
    cursor: 'pointer',
    flex: '1 1 180px',
    gap: 4,
    minHeight: 64,
    padding: '10px 12px',
  },
  optionSelected: { backgroundColor: theme.accentBg, borderColor: theme.accent },
  optionName: { color: theme.textMuted, fontSize: 14, fontWeight: 800 },
  optionNameSelected: { color: theme.accent },
  optionDetail: { color: theme.textSubtle, fontSize: 11.5 },
  table: { borderColor: theme.border, borderRadius: 8, borderStyle: 'solid', borderWidth: 1, overflow: 'hidden' },
  row: { borderBottomColor: theme.borderSubtle, borderBottomStyle: 'solid', borderBottomWidth: 1, flexDirection: 'row', padding: '7px 10px' },
  cellKey: { color: theme.text, flex: '0 0 80px', fontSize: 12.5, fontWeight: 800 },
  cellVal: { color: theme.accent, flex: '0 0 90px', fontSize: 12.5, fontVariantNumeric: 'tabular-nums', fontWeight: 700 },
  cellCode: { color: theme.textMuted, flex: '1 1 0%', fontFamily: 'ui-monospace, monospace', fontSize: 12 },
};
