import { useRef, useState } from 'react';
import { uploadImage } from '../api/uploads';
import { useAuth } from '../context/AuthContext';
import { cropSquareImage } from '../utils/squareImage';

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    address: user?.address ?? '',
    avatar: user?.avatar ?? '',
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef(null);

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // Upload straight to OSS and keep the returned URL in the form; a failed upload never clears other fields
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const { url } = await uploadImage(await cropSquareImage(file));
      setForm((current) => ({ ...current, avatar: url }));
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await updateProfile(form);
      setNotice('Profile saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="content register-page">
      <div className="section-title">
        <div>
          <p>Account</p>
          <h1>My profile</h1>
        </div>
      </div>
      {notice && (
        <p className="notice">
          {notice}
          <button type="button" onClick={() => setNotice('')}>
            ×
          </button>
        </p>
      )}
      <form className="register-panel" onSubmit={handleSubmit}>
        {error && <p className="form-error">{error}</p>}
        <div className="profile-head">
          <button
            type="button"
            className={`profile-avatar${uploading ? ' is-uploading' : ''}`}
            disabled={uploading}
            aria-label="Change avatar"
            onClick={() => fileRef.current?.click()}
          >
            {form.avatar ? <img src={form.avatar} alt="" /> : form.name.slice(0, 1).toUpperCase() || '?'}
            {uploading && <span className="profile-avatar-status">Uploading…</span>}
          </button>
          <div className="profile-head-info">
            <h2>
              {user?.name}
              <span className="profile-role">{user?.role === 'organizer' ? 'Organizer' : 'Consumer'}</span>
            </h2>
            {uploadError && <small className="upload-error">{uploadError}</small>}
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png" hidden onChange={handleFile} />
        </div>
        <label>
          Name
          <input value={form.name} onChange={setField('name')} required />
        </label>
        <label>
          Phone
          <input type="tel" value={form.phone} onChange={setField('phone')} placeholder="e.g. 13333333333" />
        </label>
        <label>
          Email
          <input value={user?.email ?? ''} disabled />
        </label>
        {user?.role === 'organizer' && (
          <label>
            Pickup address
            <input
              value={form.address}
              onChange={setField('address')}
              placeholder="e.g. 12 Green Street, lobby of Building 3"
            />
          </label>
        )}
        <button type="submit" className="register-submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </section>
  );
}