import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedUser = await login(form);
      const home = loggedUser.role === 'organizer' ? '/organizer/orders' : '/';
      navigate(location.state?.from ?? home, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="content register-page">
      <Link to="/" className="back">
        ← Back to group buys
      </Link>
      <div className="section-title">
        <div>
          <p>Welcome back</p>
          <h1>Log in</h1>
        </div>
      </div>
      <form className="register-panel" onSubmit={handleSubmit}>
        {error && <p className="form-error">{error}</p>}
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </label>
        <button type="submit" className="register-submit" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
        <p className="register-foot">
          No account yet? <Link to="/register">Register</Link>
        </p>
      </form>
    </section>
  );
}