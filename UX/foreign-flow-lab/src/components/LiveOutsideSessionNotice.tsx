import type { UILang } from '../data/i18n';

export function LiveOutsideSessionNotice({ lang }: { lang: UILang }) {
  return (
    <div role="status" className="rounded-sm border border-outflow/30 bg-outflow-surface px-3 py-2 text-[12px] text-on-outflow-surface">
      <strong>{lang === 'vi' ? 'Ngoài phiên giao dịch' : 'Outside trading hours'}</strong>
      {' · '}
      {lang === 'vi' ? 'Bảng hiển thị bản tin SSI gần nhất nếu có.' : 'The latest available SSI data remains visible.'}
    </div>
  );
}
