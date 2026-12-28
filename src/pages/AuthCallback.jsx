import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { completeSocialSignIn, socialNext } from '../lib/socialAuth';
import { useDocumentTitle } from '../lib/useDocumentTitle';

/** Return page for Google / Apple sign-in. /login then asks for missing details or goes on to the next page. */
export default function AuthCallback() {
  useDocumentTitle('Signing in');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    completeSocialSignIn(Object.fromEntries(params))
      .then(() => { if (alive) navigate(`/login?next=${encodeURIComponent(socialNext())}`, { replace: true }); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [params, navigate]);
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
      {error
        ? <><p role="alert">{error}</p><Link to="/login" className="btn-primary px-6 py-3">Back to sign in</Link></>
        : <><Loader2 className="animate-spin text-brand" /><p>Signing you in…</p></>}
    </div>
  );
}
