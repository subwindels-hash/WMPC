import Link from 'next/link';

interface EmailVerificationNoticeProps {
  /** Registered email address when already known in client state. */
  email?: string | null;
  /** On sign-in pages, explain that the user should sign in before requesting a new link. */
  showSignInHint?: boolean;
  /** `card` matches the standalone verification page; `inherit` fits inside alert banners. */
  tone?: 'card' | 'inherit';
  className?: string;
}

export default function EmailVerificationNotice({
  email,
  showSignInHint = false,
  tone = 'card',
  className = '',
}: EmailVerificationNoticeProps) {
  const isCard = tone === 'card';
  const containerClass = isCard
    ? 'space-y-3 text-sm leading-6 text-slate-600'
    : 'space-y-2 leading-5';
  const leadClass = isCard ? 'font-semibold text-slate-900' : 'font-semibold';
  const strongClass = isCard ? 'font-semibold text-slate-800' : 'font-semibold';
  const linkClass = isCard
    ? 'font-semibold text-orange-800 underline hover:text-orange-900'
    : 'font-semibold underline hover:opacity-80';

  return (
    <div className={`${containerClass}${className ? ` ${className}` : ''}`}>
      <p className={leadClass}>Please check your email to complete verification.</p>
      <p>
        We&apos;ve sent a verification link to{' '}
        {email ? <strong className={strongClass}>{email}</strong> : 'your registered email address'}.
        {' '}If you don&apos;t see it in your inbox, please check your{' '}
        <strong className={strongClass}>Spam, Junk, or Promotions</strong> folder, as the email may
        have been filtered there.
      </p>
      <p>
        If you still can&apos;t find the email, please{' '}
        {showSignInHint ? 'sign in to request a new verification link' : 'request a new verification link'}{' '}
        or{' '}
        <Link href="/contact" className={linkClass}>
          contact our support team
        </Link>{' '}
        for assistance.
      </p>
      <p>Thank you for choosing Windels Marketplace Community!</p>
    </div>
  );
}
