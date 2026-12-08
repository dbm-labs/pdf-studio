import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SignaturePosition } from '../pdf/model';
import { ImageThumbnail } from './thumbnails';
import { Button } from './ui/button';

const positions: SignaturePosition[] = ['bottomRight', 'bottomLeft', 'topRight', 'topLeft'];

export type SigningSettings = {
  certificate?: File;
  image?: File;
  password: string;
  page: number;
  position: SignaturePosition;
};

export const initialSigningSettings: SigningSettings = { password: '', page: 1, position: 'bottomRight' };

export function SignatureSettings({ settings, pageCount, disabled, onChange }: {
  settings: SigningSettings; pageCount: number; disabled: boolean; onChange: (update: Partial<SigningSettings>) => void;
}) {
  const { t } = useTranslation();
  return <div className="settings signature-settings">
    <p>{t('signatureHint')}</p>
    {([
      { key: 'certificate', label: 'certificateFile', accept: '.p12,.pfx,application/x-pkcs12' },
      { key: 'image', label: 'signatureImage', accept: '.png,.jpg,.jpeg,image/png,image/jpeg' },
    ] as const).map(({ key, label, accept }) => <div key={key} className="signature-file">
      <label htmlFor={`signing-${key}`}>{t(label)}</label>
      <input id={`signing-${key}`} type="file" disabled={disabled} accept={accept} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) onChange(key === 'certificate' ? { certificate: file, password: '' } : { image: file });
        event.currentTarget.value = '';
      }} />
      {settings[key] && <div className="signature-file-row">
        <p>{settings[key].name}</p>
        <Button variant="ghost" size="icon" disabled={disabled} aria-label={t('remove', { name: settings[key].name })}
          onClick={() => onChange(key === 'certificate' ? { certificate: undefined, password: '' } : { image: undefined })}>
          <X size={16} />
        </Button>
      </div>}
      {key === 'certificate' && settings.certificate && <div className="signature-password">
        <label htmlFor="certificate-password">{t('certificatePassword')}</label>
        <input id="certificate-password" type="password" value={settings.password} disabled={disabled} autoComplete="off"
          onChange={(event) => onChange({ password: event.target.value })} />
      </div>}
      {key === 'image' && settings.image && <div className="signature-image-preview"><ImageThumbnail file={settings.image} /></div>}
    </div>)}
    {settings.image && <div className="settings-row">
      <label>{t('signaturePage')}
        <input type="number" min={1} max={pageCount} step={1} value={settings.page || ''} disabled={disabled}
          onChange={(event) => onChange({ page: Number(event.target.value) })} />
      </label>
      <label>{t('signaturePosition')}
        <select value={settings.position} disabled={disabled}
          onChange={(event) => onChange({ position: event.target.value as SignaturePosition })}>
          {positions.map((position) => <option key={position} value={position}>{t(`signaturePositions.${position}`)}</option>)}
        </select>
      </label>
    </div>}
  </div>;
}
