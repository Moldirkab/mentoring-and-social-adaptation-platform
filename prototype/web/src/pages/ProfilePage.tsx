import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LANGUAGES, useI18n, type Lang, type MessageKey } from '../i18n/I18nProvider';
import { useLabels } from '../i18n/labels';
import { useAction, useApi, useSession, useToast } from '../state/AppState';
import { CITIES, INTERESTS, type City, type Interest } from '../api/types';
import { Button, ChipGroup, ConfirmDialog, IntegrationNote, PageHeader, SelectField, TextArea, TextField } from '../components/ui';
import { ReportProblemDialog } from '../components/ReportProblemDialog';

/** Profile and settings (FR-15, FR-12 email preferences, language). */
export function ProfilePage() {
  const { t, lang, setLang } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const { user, refreshUser, signOut } = useSession();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { run, busy } = useAction();
  const [form, setForm] = useState({ name: user!.name, city: user!.city, about: user!.about, interests: user!.interests });
  const [errors, setErrors] = useState<{ name?: MessageKey; about?: MessageKey }>({});
  const [emailOn, setEmailOn] = useState(user!.emailNotifications);
  const [simulate, setSimulate] = useState(api.simulateErrors);
  const [confirmReset, setConfirmReset] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const dirty = form.name !== user!.name || form.city !== user!.city || form.about !== user!.about || form.interests.join() !== user!.interests.join();

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (form.name.trim().length < 2) next.name = 'validation.name';
    if (form.about.length > 500) next.about = 'validation.tooLong';
    setErrors(next);
    if (Object.keys(next).length) return;
    const saved = await run(() => api.updateProfile(user!.id, { ...form, name: form.name.trim() }), 'profile.saved');
    if (saved) await refreshUser();
  };

  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t(`role.${user!.role}` as MessageKey)} />
      <div className="split">
        <form className="card form" onSubmit={save} noValidate>
          <h2 className="card-title">{t('profile.personal')}</h2>
          <TextField label={t('fields.fullName')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name && t(errors.name)} required />
          <TextField label={t('fields.email')} value={user!.email} readOnly hint={t('profile.emailHint')} />
          <SelectField label={t('fields.city')} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value as City })}>
            {CITIES.map((c) => <option key={c} value={c}>{labels.city(c)}</option>)}
          </SelectField>
          {user!.role !== 'coordinator' && (
            <ChipGroup legend={t('fields.interests')} options={INTERESTS} value={form.interests} onChange={(v: Interest[]) => setForm({ ...form, interests: v })} labelFor={labels.interest} />
          )}
          <TextArea label={t('fields.about')} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} error={errors.about && t(errors.about)} hint={t('fields.maxChars', { max: 500 })} />
          <div className="form-actions">
            <Button variant="ghost" disabled={!dirty} onClick={() => { setForm({ name: user!.name, city: user!.city, about: user!.about, interests: user!.interests }); setErrors({}); }}>{t('actions.reset')}</Button>
            <Button type="submit" busy={busy} disabled={!dirty}>{t('actions.save')}</Button>
          </div>
        </form>

        <div className="stack">
          <section className="card form">
            <h2 className="card-title">{t('profile.settings')}</h2>
            <SelectField label={t('profile.language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)} hint={t('profile.languageHint')}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
            </SelectField>
            <label className="check">
              <input
                type="checkbox"
                checked={emailOn}
                disabled={busy}
                onChange={async (e) => {
                  const value = e.target.checked;
                  const saved = await run(() => api.updateProfile(user!.id, { emailNotifications: value }), 'profile.saved');
                  if (saved) setEmailOn(value);
                }}
              />
              <span>{t('profile.emailNotifications')}</span>
            </label>
            <label className="check">
              <input type="checkbox" checked disabled />
              <span>{t('profile.safetyNotifications')}</span>
            </label>
            <IntegrationNote textKey="profile.emailIntegration" />
            {user!.role !== 'coordinator' && <Button variant="ghost" onClick={() => setReportOpen(true)}>{t('report.button')}</Button>}
          </section>

          <section className="card form">
            <h2 className="card-title">{t('prototype.settingsTitle')}</h2>
            <p className="muted">{t('prototype.settingsText')}</p>
            <label className="check">
              <input type="checkbox" checked={simulate} onChange={(e) => { api.setSimulateErrors(e.target.checked); setSimulate(e.target.checked); }} />
              <span>{t('prototype.simulateErrors')}</span>
            </label>
            <Button variant="danger" onClick={() => setConfirmReset(true)}>{t('prototype.reset')}</Button>
          </section>
        </div>
      </div>
      <ConfirmDialog
        open={confirmReset}
        title={t('prototype.resetTitle')}
        text={t('prototype.resetText')}
        confirmLabel={t('prototype.reset')}
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          api.resetDemoData();
          setConfirmReset(false);
          signOut();
          toast('info', t('prototype.resetDone'));
          navigate('/signin');
        }}
      />
      <ReportProblemDialog open={reportOpen} onClose={() => setReportOpen(false)} pairId={null} />
    </>
  );
}
