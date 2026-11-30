import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FlaskConical, X } from 'lucide-react';
import { unlockTestMode } from '../drive/testMode';
import { Pressable, Text, View, type Style } from '../ui/rn';

/** Hộp nhập mã để vào chế độ TEST. */
export function TestCodeDialog({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!visible) return;
    setCode('');
    setWrong(false);
    setTimeout(() => input.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible) return null;

  const submit = () => {
    if (unlockTestMode(code)) onClose();
    else setWrong(true);
  };

  return (
    <View style={s.overlay} role="dialog" aria-modal="true" aria-label="Vào chế độ TEST">
      <View style={s.panel}>
        <View style={s.header}>
          <View style={s.titleRow}>
            <FlaskConical color="#f47518" size={20} />
            <Text style={s.title}>CHẾ ĐỘ TEST</Text>
          </View>
          <Pressable label="Đóng" onPress={onClose} style={s.closeButton}>
            <X color="#06324d" size={20} />
          </Pressable>
        </View>
        <Text style={s.hint}>Nhập mã để mở đủ tính năng: mức Chậm / Vừa / Nhanh, Động cơ (Đảo chiều, KIỂM TRA), Kết nối phần cứng, Hiệu chỉnh, Thông số kỹ thuật.</Text>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            ref={input}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setWrong(false);
            }}
            aria-label="Mã chế độ TEST"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="Nhập mã"
            style={{ ...s.input, ...(wrong ? s.inputWrong : null) } as CSSProperties}
          />
        </form>
        {wrong ? <Text style={s.error}>Sai mã, thử lại.</Text> : null}
        <View style={s.footer}>
          <Pressable onPress={onClose} style={s.cancelButton}>
            <Text style={s.cancelText}>Hủy</Text>
          </Pressable>
          <Pressable onPress={submit} style={s.okButton}>
            <Text style={s.okText}>Vào TEST</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s: Record<string, Style> = {
  overlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(2, 20, 32, 0.62)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    padding: 16,
    position: 'fixed',
    right: 0,
    top: 0,
    zIndex: 50,
  },
  panel: { backgroundColor: '#fff', borderRadius: 16, gap: 12, maxWidth: 360, padding: 18, width: '100%' },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  title: { color: '#06324d', fontSize: 16, fontWeight: 900 },
  closeButton: { alignItems: 'center', height: 32, justifyContent: 'center', width: 32 },
  hint: { color: '#475569', fontSize: 12.5, lineHeight: '18px' },
  input: {
    border: '1.5px solid #cbd5e1',
    borderRadius: 10,
    boxSizing: 'border-box',
    color: '#06324d',
    fontSize: 16,
    fontWeight: 800,
    letterSpacing: 2,
    padding: '10px 12px',
    textTransform: 'uppercase',
    width: '100%',
  },
  inputWrong: { borderColor: '#ef4444' },
  error: { color: '#dc2626', fontSize: 12, fontWeight: 700 },
  footer: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  cancelButton: { alignItems: 'center', borderColor: '#cbd5e1', borderRadius: 10, borderWidth: 1, justifyContent: 'center', padding: '9px 16px' },
  cancelText: { color: '#06324d', fontSize: 13, fontWeight: 700 },
  okButton: { alignItems: 'center', backgroundColor: '#f47518', borderRadius: 10, justifyContent: 'center', padding: '9px 16px' },
  okText: { color: '#fff', fontSize: 13, fontWeight: 800 },
};
