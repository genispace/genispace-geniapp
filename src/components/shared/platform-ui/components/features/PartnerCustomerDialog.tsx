import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';

interface Contact {
  name: string;
  email: string;
  company: string;
}

export function PartnerCustomerDialog({ record, readOnly, onSave, onClose }: {
  record?: Partial<Contact>;
  readOnly?: boolean;
  onSave: (customer: Contact) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation('partner');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{readOnly ? t('contact.details', 'Customer details') : record ? t('contact.edit', 'Edit customer') : t('contact.add', 'Add customer')}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={async event => {
          event.preventDefault();
          if (saving || readOnly) return;
          const form = new FormData(event.currentTarget);
          const field = (name: string) => String(form.get(name) ?? '').trim();
          setSaving(true);
          setFailed(false);
          try {
            await onSave({ name: field('name'), email: field('email'), company: field('company') });
            onClose();
          } catch {
            setFailed(true);
          } finally {
            setSaving(false);
          }
        }}>
          {(['name', 'company', 'email'] as const).map(key => (
            <label key={key} className="block space-y-2 text-sm font-medium">
              <span>{t('contact.' + key)}</span>
              <Input name={key} type={key === 'email' ? 'email' : 'text'} defaultValue={record?.[key] ?? ''} readOnly={readOnly} required={key !== 'company'} />
            </label>
          ))}
          {failed && <p role="alert" className="text-sm text-destructive">{t('contact.failed', 'Unable to save. Check your entries and retry.')}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{t('contact.close', 'Close')}</Button>
            {!readOnly && <Button type="submit" disabled={saving}>{saving ? t('contact.saving', 'Saving…') : t('contact.save', 'Save')}</Button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
