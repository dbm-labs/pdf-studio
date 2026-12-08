import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { SignaturePosition, SignatureRect } from '../pdf/model';
import { SignaturePlacement } from './signature-placement';
import { Button } from './ui/button';

const positions: SignaturePosition[] = ['bottomRight', 'bottomLeft', 'topRight', 'topLeft'];

export type SigningSettings = {
  certificate?: File;
  image?: File;
  password: string;
  page: number;
  position: SignaturePosition;
  placement?: SignatureRect;
};

export const initialSigningSettings: SigningSettings = { password: '', page: 1, position: 'bottomRight' };

export function SignatureSettings({ settings, document, disabled, onChange }: {
  settings: SigningSettings; document: PDFDocumentProxy; disabled: boolean; onChange: (update: Partial<SigningSettings>) => void;
}) {
  const { t } = useTranslation();
  const validPage = Number.isInteger(settings.page) && settings.page >= 1 && settings.page <= document.numPages;
  return <div className="settings signature-settings">
    <p>{t('signatureHint')}</p>
    {([
      { key: 'certificate', label: 'certificateFile', accept: '.p12,.pfx,application/x-pkcs12' },
      { key: 'image', label: 'signatureImage', accept: '.png,.jpg,.jpeg,image/png,image/jpeg' },
    ] as const).map(({ key, label, accept }) => <div key={key} className="signature-file">
      <label htmlFor={`signing-${key}`}>{t(label)}</label>
      <input id={`signing-${key}`} type="file" disabled={disabled} accept={accept} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) onChange(key === 'certificate' ? { certificate: file, password: '' } : { image: file, placement: undefined });
        event.currentTarget.value = '';
      }} />
      {settings[key] && <div className="signature-file-row">
        <p>{settings[key].name}</p>
        <Button variant="ghost" size="icon" disabled={disabled} aria-label={t('remove', { name: settings[key].name })}
          onClick={() => onChange(key === 'certificate' ? { certificate: undefined, password: '' } : { image: undefined, placement: undefined })}>
          <X size={16} />
        </Button>
      </div>}
      {key === 'certificate' && settings.certificate && <div className="signature-password">
        <label htmlFor="certificate-password">{t('certificatePassword')}</label>
        <input id="certificate-password" type="password" value={settings.password} disabled={disabled} autoComplete="off"
          onChange={(event) => onChange({ password: event.target.value })} />
      </div>}
    </div>)}
    {settings.image && <div className="settings-row">
      <label>{t('signaturePage')}
        <input type="number" min={1} max={document.numPages} step={1} value={settings.page || ''} disabled={disabled}
          onChange={(event) => onChange({ page: Number(event.target.value), placement: undefined })} />
      </label>
      <label>{t('signaturePosition')}
        <select value={settings.placement ? 'custom' : settings.position} disabled={disabled}
          onChange={(event) => onChange({ position: event.target.value as SignaturePosition, placement: undefined })}>
          {settings.placement && <option value="custom" disabled>{t('signatureCustom')}</option>}
          {positions.map((position) => <option key={position} value={position}>{t(`signaturePositions.${position}`)}</option>)}
        </select>
      </label>
    </div>}
    {settings.image && validPage && <SignaturePlacement key={settings.page} document={document}
      index={settings.page - 1} file={settings.image} position={settings.position} placement={settings.placement}
      disabled={disabled} onChange={(placement) => onChange({ placement })} />}
  </div>;
}
