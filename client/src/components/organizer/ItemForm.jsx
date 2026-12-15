import { useRef, useState } from 'react';
import { uploadImage } from '../../api/uploads';
import { cropSquareImage } from '../../utils/squareImage';

export const EMPTY_ITEM = {
  name: '',
  image_url: '',
  specification: '',
  description: '',
  price: '',
  total_stock: '',
  min_quantity: '1',
};

export default function ItemForm({ form, onChange, submitLabel = 'Save', onSubmit, onCancel }) {
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInput = useRef(null);

  // The owning page keeps the values, so edits survive closing and reopening the editor
  const setField = (key) => (e) => onChange((current) => ({ ...current, [key]: e.target.value }));

  // Upload straight to OSS and keep the returned URL in the form; a failed upload never clears other fields
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    // Reset the value, otherwise picking the same image again does not fire onChange
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const { url } = await uploadImage(await cropSquareImage(file));
      onChange((current) => ({ ...current, image_url: url }));
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        ...form,
        price: Number(form.price),
        total_stock: Number(form.total_stock),
        min_quantity: Number(form.min_quantity),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="item-form" onSubmit={handleSubmit}>
      <div className="item-media">
        <div className={uploading ? 'item-media-frame is-uploading' : 'item-media-frame'}>
          {form.image_url ? (
            <img src={form.image_url} alt={form.name || 'Item photo'} />
          ) : (
            <span className="item-media-empty">
              {form.name.trim().slice(0, 1).toUpperCase() || '?'}
            </span>
          )}
          {uploading && <span className="item-media-spinner" aria-hidden="true" />}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          onChange={handleFile}
        />
        <button
          type="button"
          className="item-media-upload"
          disabled={uploading}
          onClick={() => fileInput.current?.click()}
        >
          {uploading ? 'Uploading…' : form.image_url ? 'Replace photo' : 'Upload photo'}
        </button>
        {form.image_url && !uploading && (
          <button
            type="button"
            className="item-media-remove"
            onClick={() => onChange((current) => ({ ...current, image_url: '' }))}
          >
            Remove photo
          </button>
        )}
        <small className="item-media-hint">JPG or PNG · up to 5MB</small>
        {uploadError && <small className="item-media-error">{uploadError}</small>}
      </div>

      <div className="item-fields">
        <div className="item-name-row">
          <label className="field">
            <span className="field-label">Item name</span>
            <input
              className="field-input"
              value={form.name}
              onChange={setField('name')}
              placeholder="e.g. Organic strawberries"
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Specification</span>
            <input
              className="field-input"
              value={form.specification}
              onChange={setField('specification')}
              placeholder="e.g. 500g per pack"
            />
          </label>
        </div>

        <div className="item-field-row">
          <label className="field">
            <span className="field-label">Price</span>
            <span className="field-control has-prefix">
              <i className="field-prefix" aria-hidden="true">
                $
              </i>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={setField('price')}
                placeholder="0.00"
                required
              />
            </span>
          </label>
          <label className="field">
            <span className="field-label">Stock</span>
            <span className="field-control has-suffix">
              <input
                type="number"
                min="0"
                step="1"
                value={form.total_stock}
                onChange={setField('total_stock')}
                placeholder="0"
                required
              />
              <i className="field-suffix" aria-hidden="true">
                units
              </i>
            </span>
          </label>
          <label className="field">
            <span className="field-label">Min quantity</span>
            <span className="field-control has-suffix">
              <input
                type="number"
                min="1"
                step="1"
                value={form.min_quantity}
                onChange={setField('min_quantity')}
                placeholder="1"
                required
              />
              <i className="field-suffix" aria-hidden="true">
                units
              </i>
            </span>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Description</span>
          <textarea
            className="field-input"
            rows={2}
            value={form.description}
            onChange={setField('description')}
            placeholder="Optional note shown to buyers"
          />
        </label>

        <p className="item-fields-hint">
          The item is confirmed once total orders reach the minimum quantity.
        </p>

        <div className="form-actions">
          {onCancel && (
            <button type="button" className="secondary" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" disabled={uploading || submitting}>
            {submitting ? 'Saving...' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
