import { useEffect, useState } from 'react';
import { fetchCategories } from '../../api/groups';

// Default the deadline input (local time) to one week from now
function oneWeekFromNow() {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const EMPTY_GROUP = { title: '', category: '', pickup_address: '', deadline: '' };

export default function GroupForm({ initial, submitLabel = 'Save', onSubmit, onCancel, formId, hideActions = false }) {
  const [form, setForm] = useState(() => ({ ...EMPTY_GROUP, deadline: oneWeekFromNow(), ...initial }));
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <form id={formId} className="organizer-form" onSubmit={handleSubmit}>
      <label>
        Title
        <input value={form.title} onChange={setField('title')} required />
      </label>
      <div className="form-row">
        <label>
          Category
          <select value={form.category} onChange={setField('category')} required>
            <option value="" disabled>
              Select a category
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.name}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Closes at
          <input type="datetime-local" value={form.deadline ?? ''} onChange={setField('deadline')} />
        </label>
      </div>
      <label>
        Pickup address
        <input
          value={form.pickup_address ?? ''}
          onChange={setField('pickup_address')}
          placeholder="e.g. 12 Green Street, lobby of Building 3"
        />
      </label>
      {!hideActions && (
        <div className="form-actions">
          <button type="submit">{submitLabel}</button>
          {onCancel && (
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      )}
    </form>
  );
}