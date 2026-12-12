import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useAction, useApi, useLoad, useSession } from '../state/AppState';
import { containsContactDetails } from '../api/matching';
import type { Message } from '../api/types';
import { Badge, Button, EmptyState, ErrorState, IntegrationNote, Loading, PageHeader } from '../components/ui';
import { ReportProblemDialog } from '../components/ReportProblemDialog';

const MAX_LEN = 2000;

/** Chat of the user's active pair (FR-07, FR-25, FR-27). */
export function ChatPage() {
  const { t } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const ctx = useLoad(() => api.getPairForUser(user!.id), [user!.id]);
  const [reportOpen, setReportOpen] = useState(false);

  return (
    <>
      <PageHeader
        title={t('chat.title')}
        subtitle={ctx.data ? t('chat.with', { name: ctx.data.partner.name }) : undefined}
        actions={ctx.data && <Button variant="ghost" onClick={() => setReportOpen(true)}>{t('report.button')}</Button>}
      />
      {ctx.status === 'loading' && <Loading />}
      {ctx.status === 'error' && <ErrorState error={ctx.error} onRetry={ctx.reload} />}
      {ctx.status === 'ready' && !ctx.data && <EmptyState title={t('chat.noPairTitle')} text={t('chat.noPairText')} />}
      {ctx.status === 'ready' && ctx.data && <ChatThread pairId={ctx.data.pair.id} active={ctx.data.pair.status === 'active'} partnerName={ctx.data.partner.name} />}
      <ReportProblemDialog open={reportOpen} onClose={() => setReportOpen(false)} pairId={ctx.data?.pair.id ?? null} />
    </>
  );
}

function ChatThread({ pairId, active, partnerName }: { pairId: string; active: boolean; partnerName: string }) {
  const { t, formatDateTime, formatNumber } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const messages = useLoad(() => api.listMessages(pairId), [pairId]);
  const { run, busy } = useAction();
  const [text, setText] = useState('');
  const [error, setError] = useState<MessageKey | null>(null);
  const [warning, setWarning] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight });
  }, [messages.data?.length]);

  const send = async (force = false) => {
    const value = text.trim();
    if (!value) return setError('chat.empty');
    if (value.length > MAX_LEN) return setError('chat.tooLong');
    if (!force && containsContactDetails(value)) return setWarning(true);
    setError(null);
    setWarning(false);
    const sent = await run(() => api.sendMessage(pairId, user!.id, value));
    if (sent) {
      setText('');
      messages.setData((list: Message[]) => [...list, sent]);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send();
  };

  return (
    <section className="card chat">
      <p className="chat-notice" role="note">{t('chat.coordinatorVisible')}</p>
      {messages.status === 'loading' && <Loading />}
      {messages.status === 'error' && <ErrorState error={messages.error} onRetry={messages.reload} />}
      {messages.status === 'ready' && (
        messages.data.length === 0 ? (
          <EmptyState title={t('chat.emptyTitle')} text={t('chat.emptyText', { name: partnerName })} />
        ) : (
          <ol className="chat-list" ref={listRef} aria-label={t('chat.history')} tabIndex={0}>
            {messages.data.map((m) => {
              const mine = m.senderId === user!.id;
              return (
                <li key={m.id} className={`bubble${mine ? ' bubble--mine' : ''}`}>
                  <span className="visually-hidden">{mine ? t('chat.you') : partnerName}: </span>
                  {m.hidden ? <em className="muted">{t('chat.hiddenByCoordinator')}</em> : <p>{m.text}</p>}
                  <time dateTime={m.sentAt}>{formatDateTime(m.sentAt)}</time>
                </li>
              );
            })}
          </ol>
        )
      )}
      <div className="chat-tools">
        <Button variant="ghost" small onClick={messages.reload}>{t('chat.refresh')}</Button>
        <IntegrationNote textKey="chat.integration" />
      </div>
      {active ? (
        <form className="chat-form" onSubmit={onSubmit} noValidate>
          <label htmlFor="chat-input" className="visually-hidden">{t('chat.placeholder')}</label>
          <textarea
            id="chat-input"
            className="input"
            rows={2}
            placeholder={t('chat.placeholder')}
            value={text}
            aria-invalid={!!error || undefined}
            aria-describedby="chat-hint"
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
              setWarning(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <Button type="submit" busy={busy}>{t('chat.send')}</Button>
          <p id="chat-hint" className="field-hint">
            {t('chat.hint')} · {formatNumber(text.length)}/{formatNumber(MAX_LEN)}
          </p>
          {error && <p className="field-error" role="alert">{t(error)}</p>}
          {warning && (
            <div className="warning" role="alert">
              <p>{t('chat.contactWarning')}</p>
              <div className="card-actions">
                <Button variant="secondary" small onClick={() => { setWarning(false); document.getElementById('chat-input')?.focus(); }}>{t('chat.edit')}</Button>
                <Button variant="ghost" small onClick={() => void send(true)}>{t('chat.sendAnyway')}</Button>
              </div>
            </div>
          )}
        </form>
      ) : (
        <p className="warning"><Badge tone="lavender">{t('pairStatus.paused')}</Badge> {t('chat.pairNotActive')}</p>
      )}
    </section>
  );
}
