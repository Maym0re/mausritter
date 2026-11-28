import Link from 'next/link';
import { getT } from '@/i18n/server';
import { shell } from '@/i18n/messages/shell';

export default async function NotFound() {
  const t = await getT(shell);
  return (
    <div className="text-center">
      <h1 className="font-display text-3xl">{t('notFoundTitle')}</h1>
      <p className="mt-2 text-ink-muted">{t('notFoundText')}</p>
      <Link className="mt-4 inline-block text-accent underline" href="/">
        {t('backHome')}
      </Link>
    </div>
  );
}
