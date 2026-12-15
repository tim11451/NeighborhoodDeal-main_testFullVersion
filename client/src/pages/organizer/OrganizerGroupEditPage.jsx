import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchGroup, fetchGroupItems } from '../../api/groups';
import {
  createGroup,
  createGroupItem,
  removeGroupItem,
  updateGroup,
  updateGroupItem,
} from '../../api/organizer';
import GroupForm from '../../components/organizer/GroupForm';
import ItemForm, { EMPTY_ITEM } from '../../components/organizer/ItemForm';
import { useAuth } from '../../context/AuthContext';
import { ITEM_RESULT_LABELS, formatPrice } from '../../utils/format';

const ITEM_FIELDS = [
  'name',
  'image_url',
  'specification',
  'description',
  'price',
  'total_stock',
  'min_quantity',
];

const itemValues = (item) => {
  const values = {};
  for (const key of ITEM_FIELDS) {
    values[key] = item[key] ?? '';
  }
  return values;
};

const sameItemValues = (a, b) =>
  ITEM_FIELDS.every((key) => String(a[key] ?? '') === String(b[key] ?? ''));

const itemHasInput = (item) =>
  ITEM_FIELDS.some((key) => String(item[key] ?? '') !== String(EMPTY_ITEM[key] ?? ''));

const withNumbers = (item) => ({
  ...item,
  price: Number(item.price),
  total_stock: Number(item.total_stock),
  min_quantity: Number(item.min_quantity),
});

const applyChange = (next, current) => (typeof next === 'function' ? next(current) : next);

export default function OrganizerGroupEditPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isNew = !id;
  const copyFrom = location.state?.copyFrom;
  const editorRef = useRef(null);
  const itemBaseline = useRef(null);
  const draftBaseline = useRef(null);
  const [group, setGroup] = useState(null);
  const [items, setItems] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [editingItem, setEditingItem] = useState(null);
  const [newItem, setNewItem] = useState(null);
  const [draftItems, setDraftItems] = useState([]);
  const [draftEditor, setDraftEditor] = useState(null);
  const [newDraft, setNewDraft] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [removingItemId, setRemovingItemId] = useState(null);

  useEffect(() => {
    if (isNew) {
      // Copying seeds the item drafts in memory with the full total stock, ignoring what was sold
      if (copyFrom) {
        fetchGroupItems(copyFrom.id)
          .then((list) =>
            setDraftItems(
              list.map((item) => ({
                key: `copy-${item.id}`,
                name: item.name,
                image_url: item.image_url ?? '',
                specification: item.specification ?? '',
                description: item.description ?? '',
                price: item.price,
                total_stock: item.total_stock,
                min_quantity: item.min_quantity,
              }))
            )
          )
          .catch((err) => setError(err.message));
      }
      return;
    }
    Promise.all([fetchGroup(id), fetchGroupItems(id)])
      .then(([detail, list]) => {
        setGroup(detail);
        setItems(list);
        setSavedItems(list);
        if (location.state?.newItem) {
          setNewItem({ ...EMPTY_ITEM });
          setEditingItem('new');
        } else if (location.state?.editItemId) {
          setEditingItem(list.find((item) => item.id === location.state.editItemId)?.id ?? null);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (editingItem || draftEditor) {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [editingItem, draftEditor]);

  const handleSaveGroup = async (form) => {
    try {
      setError('');
      if (isNew) {
        // The open item editor joins the create request, so nothing typed is lost
        const drafts =
          draftEditor === 'new' && newDraft && itemHasInput(newDraft)
            ? [...draftItems, { ...newDraft, key: `draft-${Date.now()}` }]
            : draftItems;
        const created = await createGroup({
          ...form,
          items: drafts.map(({ key, ...item }) => withNumbers(item)),
        });
        navigate(`/organizer/groups/${created.id}`);
        return;
      }
      // Every item edited in memory is committed before the group is saved and the page left
      if (editingItem === 'new' && newItem && itemHasInput(newItem)) {
        const created = await createGroupItem(id, withNumbers(newItem));
        setItems((prev) => [...prev, created]);
        setSavedItems((prev) => [...prev, created]);
        setNewItem(null);
        setEditingItem(null);
      }
      const changed = items.filter((item) => {
        const saved = savedItems.find((entry) => entry.id === item.id);
        return saved && !sameItemValues(item, saved);
      });
      for (const item of changed) {
        const updated = await updateGroupItem(item.id, withNumbers(item));
        setItems((prev) =>
          prev.map((entry) => (entry.id === updated.id ? { ...entry, ...updated } : entry))
        );
        setSavedItems((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
      }
      await updateGroup(id, form);
      navigate('/organizer/groups');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddItem = async (form) => {
    try {
      setError('');
      const created = await createGroupItem(id, form);
      setItems((prev) => [...prev, created]);
      setSavedItems((prev) => [...prev, created]);
      setNewItem(null);
      setEditingItem(null);
      setNotice('Item added.');
    } catch (err) {
      setError(err.message);
    }
  };

  // Draft edits live in draftItems, so closing and reopening an editor keeps them
  const changeDraft = (key) => (next) =>
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...applyChange(next, item) } : item))
    );

  const changeNewDraft = (next) => setNewDraft((current) => applyChange(next, current));

  const openDraftEditor = (draft) => {
    draftBaseline.current = { key: draft.key, values: itemValues(draft) };
    setError('');
    setNotice('');
    setDraftEditor(draft);
  };

  const closeDraftEditor = () => {
    draftBaseline.current = null;
    setDraftEditor(null);
  };

  const cancelDraftEdit = () => {
    if (draftBaseline.current) {
      const { key, values } = draftBaseline.current;
      setDraftItems((prev) =>
        prev.map((item) => (item.key === key ? { ...item, ...values } : item))
      );
    }
    closeDraftEditor();
  };

  const openNewDraft = () => {
    setNewDraft((current) => current ?? { ...EMPTY_ITEM });
    setDraftEditor('new');
  };

  const cancelNewDraft = () => {
    setNewDraft(null);
    setDraftEditor(null);
  };

  const addDraft = (form) => {
    setDraftItems((prev) => [...prev, { ...form, key: `draft-${Date.now()}` }]);
    setNewDraft(null);
    setDraftEditor(null);
  };

  const removeDraft = (key) => {
    setDraftItems((prev) => prev.filter((item) => item.key !== key));
    setDraftEditor((current) => (current?.key === key ? null : current));
  };

  const handleUpdateItem = async (form) => {
    try {
      setError('');
      const updated = await updateGroupItem(editingItem, form);
      setItems((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
      setSavedItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingItem(null);
      setNotice('Item saved.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemoveItem = async (itemId) => {
    if (!window.confirm('Remove this item from the group buy?')) return;
    setRemovingItemId(itemId);
    try {
      setError('');
      await removeGroupItem(itemId);
      setItems((prev) => prev.filter((item) => item.id !== itemId));
      setSavedItems((prev) => prev.filter((item) => item.id !== itemId));
      setEditingItem((current) => (current === itemId ? null : current));
      setNotice('Item removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setRemovingItemId(null);
    }
  };

  const changeItem = (itemId) => (next) =>
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, ...applyChange(next, item) } : item))
    );

  const changeNewItem = (next) => setNewItem((current) => applyChange(next, current));

  const beginItemEdit = (item) => {
    if (editingItem === item.id) {
      setEditingItem(null);
      return;
    }
    // Cancel restores the last saved values; closing the editor keeps the in-memory edits
    itemBaseline.current = {
      id: item.id,
      values: itemValues(savedItems.find((entry) => entry.id === item.id) ?? item),
    };
    setError('');
    setNotice('');
    setEditingItem(item.id);
  };

  const cancelItemEdit = () => {
    if (itemBaseline.current) {
      const { id: itemId, values } = itemBaseline.current;
      setItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, ...values } : item)));
    }
    setEditingItem(null);
  };

  const openNewItem = () => {
    setNewItem((current) => current ?? { ...EMPTY_ITEM });
    setEditingItem('new');
  };

  const cancelNewItem = () => {
    setNewItem(null);
    setEditingItem(null);
  };

  if (loading) {
    return (
      <section className="content">
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading group buy</h2>
          <p>Fetching group details and items.</p>
        </div>
      </section>
    );
  }

  if (isNew) {
    return (
      <section className="content organizer-page group-edit-page">
        <Link to="/organizer/groups" className="back">
          ← My groups
        </Link>
        <div className="section-title">
          <div className="group-edit-heading">
            <h1>New group</h1>
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <GroupForm
          formId="group-form"
          hideActions
          initial={{
            ...(copyFrom ? { title: copyFrom.title, category: copyFrom.category } : {}),
            pickup_address: user?.address ?? '',
          }}
          onSubmit={handleSaveGroup}
        />
        <div className="organizer-groups">
          <article className="organizer-group">
            <header>
              <div>
                <h2>Items</h2>
                <p>
                  {draftItems.length} items
                  {copyFrom ? ` · prefilled from group #${copyFrom.id}` : ''}
                </p>
              </div>
              <div>
                <button type="button" className="publish" onClick={openNewDraft}>
                  Add item
                </button>
              </div>
            </header>
            {draftItems.length === 0 && (
              <p className="item-list-empty">No items yet. Add the first item for this group buy.</p>
            )}
            {draftItems.map((item) => {
              const isEditing = draftEditor?.key === item.key;
              return (
                <div key={item.key} className={`organizer-item-block${isEditing ? ' is-editing' : ''}`}>
                  <div className="organizer-item">
                    <span className="item-image small">
                      {item.image_url ? (
                        <img src={item.image_url} alt={item.name} />
                      ) : (
                        item.name.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span className="organizer-item-main">
                      <b>{item.name}</b>
                      <small>Min {item.min_quantity} to form</small>
                    </span>
                    <span className="organizer-item-stats">
                      <span className="organizer-item-stat">
                        <small>Stock</small>
                        <b>{item.total_stock} / {item.total_stock}</b>
                      </span>
                      <span className="organizer-item-stat">
                        <small>Price</small>
                        <b className="is-price">
                          {formatPrice(item.price)}
                          {item.specification && <span className="price-spec"> / {item.specification}</span>}
                        </b>
                      </span>
                    </span>
                    <span className="item-actions">
                      <button
                        type="button"
                        className={isEditing ? 'is-active' : ''}
                        onClick={() => (isEditing ? closeDraftEditor() : openDraftEditor(item))}
                      >
                        {isEditing ? 'Close' : 'Edit'}
                      </button>
                      <button type="button" className="remove" onClick={() => removeDraft(item.key)}>
                        Remove
                      </button>
                    </span>
                  </div>
                  {isEditing && (
                    <section ref={editorRef} className="item-editor organizer-item-editor">
                      <ItemForm
                        key={item.key}
                        form={item}
                        onChange={changeDraft(item.key)}
                        submitLabel="Save changes"
                        onSubmit={closeDraftEditor}
                        onCancel={cancelDraftEdit}
                      />
                    </section>
                  )}
                </div>
              );
            })}
            {draftEditor === 'new' && (
              <section ref={editorRef} className="item-editor item-editor-new">
                <div className="item-editor-head">
                  <h3>New item</h3>
                  <p>Fill in the details to add it to this group buy.</p>
                </div>
                <ItemForm
                  key="new-draft"
                  form={newDraft ?? EMPTY_ITEM}
                  onChange={changeNewDraft}
                  submitLabel="Add item"
                  onSubmit={addDraft}
                  onCancel={cancelNewDraft}
                />
              </section>
            )}
          </article>
        </div>
        <div className="page-actions">
          <button type="submit" form="group-form">
            Create
          </button>
        </div>
      </section>
    );
  }

  if (!group) {
    return (
      <section className="content">
        <Link to="/organizer/groups" className="back">
          ← My group buys
        </Link>
        <p className="form-error">{error || 'Group buy not found.'}</p>
      </section>
    );
  }

  return (
    <section className="content organizer-page group-edit-page">
      <Link to="/organizer/groups" className="back">
        ← My groups
      </Link>
      <div className="section-title">
        <div className="group-edit-heading">
          <p>Group #{group.id}</p>
          <h1>{group.title}</h1>
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      {notice && (
        <p className="notice">
          {notice}
          <button type="button" onClick={() => setNotice('')}>
            ×
          </button>
        </p>
      )}

      <GroupForm
        formId="group-form"
        hideActions
        initial={{
          title: group.title,
          category: group.category,
          pickup_address: group.pickup_address ?? '',
          deadline: group.deadline ?? '',
        }}
        onSubmit={handleSaveGroup}
      />

      <div className="organizer-groups">
        <article className="organizer-group">
          <header>
            <div>
              <h2>Items</h2>
              <p>{items.length} items</p>
            </div>
            <div>
              <button type="button" className="publish" onClick={openNewItem}>
                Add item
              </button>
            </div>
          </header>
          {items.length === 0 && <p className="item-list-empty">No items yet. Add the first item for this group buy.</p>}
          {items.map((item) => {
            const isEditing = editingItem === item.id;
            return (
              <div key={item.id} className={`organizer-item-block${isEditing ? ' is-editing' : ''}`}>
                <div className="organizer-item">
                  <span className="item-image small">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} />
                    ) : (
                      item.name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="organizer-item-main">
                    <b>{item.name}</b>
                    <small>
                      {group.status === 'ENDED'
                        ? `${ITEM_RESULT_LABELS[item.result_status] ?? item.result_status} · `
                        : ''}
                      Min {item.min_quantity} to form
                    </small>
                  </span>
                  <span className="organizer-item-stats">
                    <span className="organizer-item-stat">
                      <small>Stock</small>
                      <b>
                        {item.stock} / {item.total_stock}
                      </b>
                    </span>
                    <span className="organizer-item-stat">
                      <small>Price</small>
                      <b className="is-price">
                        {formatPrice(item.price)}
                        {item.specification && <span className="price-spec"> / {item.specification}</span>}
                      </b>
                    </span>
                  </span>
                  <span className="item-actions">
                    <button
                      type="button"
                      className={isEditing ? 'is-active' : ''}
                      onClick={() => beginItemEdit(item)}
                    >
                      {isEditing ? 'Close' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      className="remove"
                      disabled={removingItemId === item.id}
                      onClick={() => handleRemoveItem(item.id)}
                    >
                      {removingItemId === item.id ? 'Removing...' : 'Remove'}
                    </button>
                  </span>
                </div>
                {isEditing && (
                  <section ref={editorRef} className="item-editor organizer-item-editor">
                    <ItemForm
                      key={item.id}
                      form={item}
                      onChange={changeItem(item.id)}
                      submitLabel="Save changes"
                      onSubmit={handleUpdateItem}
                      onCancel={cancelItemEdit}
                    />
                  </section>
                )}
              </div>
            );
          })}

          {editingItem === 'new' && (
            <section ref={editorRef} className="item-editor item-editor-new">
              <div className="item-editor-head">
                <h3>New item</h3>
                <p>Fill in the details to add it to this group buy.</p>
              </div>
              <ItemForm
                key="new-item"
                form={newItem ?? EMPTY_ITEM}
                onChange={changeNewItem}
                submitLabel="Add item"
                onSubmit={handleAddItem}
                onCancel={cancelNewItem}
              />
            </section>
          )}
        </article>
      </div>

      <div className="page-actions">
        <button type="submit" form="group-form">
          Save changes
        </button>
      </div>
    </section>
  );
}
