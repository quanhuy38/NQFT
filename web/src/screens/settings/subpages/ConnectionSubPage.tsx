import { theme } from '../theme';
import { isLinkAvailable, type LinkKind } from '../../../transport/LinkTransport';
import { isWebBluetoothSupported } from '../../../transport/BleTransport';
import { isWebSerialSupported } from '../../../transport/SerialTransport';
import { Pressable, Text, View, type Style } from '../../../ui/rn';

const OPTIONS: { kind: LinkKind; name: string; detail: string }[] = [
  { kind: 'ble', name: 'BLE', detail: 'ESP32 & MKE-M15 / JDY-33 (không cần pair, hỗ trợ iPhone)' },
  { kind: 'classic', name: 'Bluetooth Classic', detail: 'HC-05, HC-06, MKE-M15 / JDY-33 (SPP)' },
];

interface ConnectionSubPageProps {
  linkKind: LinkKind;
  connected: boolean;
  onChange: (kind: LinkKind) => void;
}

export function ConnectionSubPage({ linkKind, connected, onChange }: ConnectionSubPageProps) {
  const supported: Record<LinkKind, boolean> = { ble: isWebBluetoothSupported(), classic: isWebSerialSupported() };

  return (
    <View style={s.container}>
      <View style={s.sectionCard}>
        <Text style={s.sectionTitle}>Kiểu Bluetooth của xe</Text>
        <Text style={s.hintText}>
          Chọn đúng loại module trên xe. Nút BLUETOOTH ở màn hình tay cầm sẽ tìm thiết bị theo kiểu này.
          {connected ? ' Đổi kiểu sẽ ngắt kết nối hiện tại.' : ''}
        </Text>

        <View style={s.options}>
          {OPTIONS.map((o) => {
            const selected = linkKind === o.kind;
            const available = isLinkAvailable(o.kind);
            return (
              <Pressable
                key={o.kind}
                label={available ? `Kiểu kết nối: ${o.name}` : `${o.name}: đang phát triển`}
                selected={selected}
                disabled={!available}
                onPress={() => onChange(o.kind)}
                style={[s.option, selected && s.optionSelected, !available && s.optionDisabled]}
              >
                <View style={s.optionTitleRow}>
                  <Text style={[s.optionName, selected && s.optionNameSelected]}>{o.name}</Text>
                  {!available ? <Text style={s.devTag}>ĐANG PHÁT TRIỂN</Text> : null}
                </View>
                <Text style={s.optionDetail}>{o.detail}</Text>
                {available && !supported[o.kind] ? <Text style={s.optionWarn}>Trình duyệt này chưa hỗ trợ</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {linkKind === 'ble' ? (
        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>Cách kết nối BLE (ESP32 / MKE-M15)</Text>
          <Text style={s.step}>1. Bật nguồn xe, không cần ghép đôi (pair) trong cài đặt Bluetooth của máy.</Text>
          <Text style={s.step}>2. Bấm BLUETOOTH → Scan và chọn tên xe (RC-Car-XXXX với ESP32, hoặc JDY-33-BLE / tên đã đổi với mạch MKE-M15).</Text>
          <Text style={s.step}>3. Arduino dùng mạch MKE-M15 nạp sketch firmware/rc_car_hc05 (giắc 4P XH2.54 nối thẳng 5V, GND, TX → D2, RX → D4).</Text>
        </View>
      ) : (
        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>Cách kết nối Classic (HC-05 / MKE-M15)</Text>
          <Text style={s.step}>1. Bật nguồn xe. Vào cài đặt Bluetooth của điện thoại / máy tính, ghép đôi (pair) module (vd HC-05, JDY-33-SPP). Mã PIN thường là 1234 hoặc 0000.</Text>
          <Text style={s.step}>2. Quay lại app, bấm BLUETOOTH → Scan, chọn module trong danh sách của trình duyệt.</Text>
          <Text style={s.step}>3. Code trên xe dùng giao thức của app: sketch firmware/rc_car_hc05 (Arduino Uno/Nano) hoặc Car.beginSerial() của thư viện WUD_Tournaments (ESP32).</Text>
          <Text style={s.note}>
            Chạy trên Chrome máy tính và Chrome Android bản mới. iPhone, Firefox và Safari không hỗ trợ Bluetooth Classic trên web — với MKE-M15 hãy dùng mục BLE ở trên.
          </Text>
        </View>
      )}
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
  hintText: { color: theme.textMuted, fontSize: 12, lineHeight: '16px' },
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
  optionDisabled: { cursor: 'not-allowed', opacity: 0.6 },
  optionTitleRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  devTag: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderRadius: 999,
    color: theme.warning,
    fontSize: 10,
    fontWeight: 800,
    padding: '2px 8px',
  },
  optionName: { color: theme.textMuted, fontSize: 14, fontWeight: 800 },
  optionNameSelected: { color: theme.accent },
  optionDetail: { color: theme.textSubtle, fontSize: 11.5 },
  optionWarn: { color: theme.warning, fontSize: 11, fontWeight: 700 },
  step: { color: theme.textMuted, fontSize: 12.5, lineHeight: '18px' },
  note: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 8,
    color: theme.warning,
    fontSize: 12,
    lineHeight: '17px',
    padding: 10,
  },
};
