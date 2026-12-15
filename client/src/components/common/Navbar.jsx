import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { unread } = useMessages();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const closeOnOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate('/');
  };

  const initial = user?.name ? user.name.slice(0, 1).toUpperCase() : '';
  const avatar = user?.avatar ? <img src={user.avatar} alt="" /> : initial;
  const roleName = user?.role === 'organizer' ? 'Organizer' : 'Consumer';

  return (
    <header className="topbar">
      <Link to={user?.role === 'organizer' ? '/organizer/groups' : '/'} className="brand">
        <span>N</span>
        NeighborhoodDeals
      </Link>
      <nav>
        {user?.role !== 'organizer' && (
          <NavLink to="/" end>
            Home
          </NavLink>
        )}
        {user?.role !== 'organizer' && <NavLink to="/cart">Cart</NavLink>}
        {user?.role !== 'organizer' && <NavLink to="/orders">My orders</NavLink>}
        {user?.role === 'organizer' && (
          <>
            <NavLink to="/organizer/groups">Groups</NavLink>
            <NavLink to="/organizer/orders">Orders</NavLink>
          </>
        )}
        {user && (
          <NavLink to="/messages">
            Messages
            {unread.total > 0 && <span className="nav-badge">{unread.total > 99 ? '99+' : unread.total}</span>}
          </NavLink>
        )}
      </nav>
      {user ? (
        <div className="account-menu" ref={menuRef}>
          <button
            type="button"
            className="account-trigger"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="avatar">{avatar}</span>
            <span>{user.name}</span>
            <i>⌄</i>
          </button>
          {menuOpen && (
            <div className="account-dropdown">
              <div className="profile-summary">
                <span className="avatar">{avatar}</span>
                <div>
                  <b>{user.name}</b>
                  <small>{roleName}</small>
                </div>
              </div>
              <Link to="/profile" onClick={() => setMenuOpen(false)}>
                My profile
              </Link>
              <Link to="/messages" onClick={() => setMenuOpen(false)}>
                Messages
                {unread.total > 0 ? ` (${unread.total})` : ''}
              </Link>
              {user.role === 'organizer' ? (
                <Link to="/organizer/orders" onClick={() => setMenuOpen(false)}>
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/orders" onClick={() => setMenuOpen(false)}>
                    My orders
                  </Link>
                  <Link to="/cart" onClick={() => setMenuOpen(false)}>
                    Cart
                  </Link>
                </>
              )}
              <button type="button" className="sign-out" onClick={handleLogout}>
                Log out
              </button>
            </div>
          )}
        </div>
      ) : (
        <Link to="/login" className="login">
          Log in / Register
        </Link>
      )}
      {user?.role === 'consumer' && (
        <Link to="/cart" className="floating-cart" aria-label="Open cart">
          <em>Cart</em>
        </Link>
      )}
    </header>
  );
}
