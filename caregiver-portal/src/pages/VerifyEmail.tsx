import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';

export default function VerifyEmail() {
  const { token } = useParams<{ token: string }>();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage('Invalid verification link.');
      return;
    }
    api.verifyEmail(token).then((result) => {
      if (result.success) {
        setStatus('success');
      } else {
        setStatus('error');
        setErrorMessage(result.error || 'Verification failed. The link may have expired.');
      }
    });
  }, [token]);

  return (
    <div className="page" style={{ justifyContent: 'center', alignItems: 'center', padding: '2rem' }}>
      <div className="card" style={{ maxWidth: '400px', width: '100%', textAlign: 'center' }}>
        {status === 'loading' && (
          <>
            <div className="spinner" style={{ margin: '1rem auto' }} />
            <p className="text-muted">Verifying your email…</p>
          </>
        )}
        {status === 'success' && (
          <>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✅</div>
            <h2 style={{ marginBottom: '0.5rem' }}>Email verified!</h2>
            <p className="text-muted" style={{ marginBottom: '1.5rem' }}>
              Your email has been confirmed. You now have full access.
            </p>
            <Link to="/" className="btn btn-primary btn-block">Go to Dashboard</Link>
          </>
        )}
        {status === 'error' && (
          <>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>❌</div>
            <h2 style={{ marginBottom: '0.5rem' }}>Verification failed</h2>
            <p className="text-muted" style={{ marginBottom: '1.5rem' }}>{errorMessage}</p>
            <Link to="/" className="btn btn-primary btn-block">Go to Dashboard</Link>
          </>
        )}
      </div>
    </div>
  );
}
