/* eslint-disable react/prop-types */
import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Users, UserPlus, ShieldCheck, KeyRound, Trash2, RefreshCw, Check } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const ROLE_META = {
  ADMIN: { label: 'Owner / Admin', color: '#2878F0', bg: 'rgba(40, 120, 240, 0.14)', desc: 'Full workspace, settings & user control' },
  ACCOUNTANT: { label: 'Accountant', color: '#10B981', bg: 'rgba(16, 185, 129, 0.14)', desc: 'Vouchers, ledgers, GST & financial reports' },
  CASHIER: { label: 'Counter Cashier', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.14)', desc: 'POS billing, receipts & customer passbook share' },
  VIEWER: { label: 'Read-Only', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)', desc: 'View reports and ledgers without edits' }
};

export default function UsersRolesSettingsTab() {
  const { user: activeUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', role: 'CASHIER' });
  const [resetTargetId, setResetTargetId] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [savingId, setSavingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboards/settings/users');
      const data = await res.json();
      if (res.ok && data.success) {
        setUsers(Array.isArray(data.users) ? data.users : []);
      }
    } catch {
      toast.error('Could not load staff users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUser.name.trim() || !newUser.username.trim() || newUser.password.length < 4) {
      toast.error('Enter name, username, and password (min 4 chars)');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/dashboards/settings/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create user');
      toast.success(data.message || 'Staff user added');
      setNewUser({ name: '', username: '', password: '', role: 'CASHIER' });
      loadUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (id, payload) => {
    setSavingId(id);
    try {
      const res = await fetch(`/api/dashboards/settings/users/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      toast.success(data.message || 'User updated');
      setResetTargetId(null);
      setResetPasswordVal('');
      loadUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Remove staff account "${u.username}"?`)) return;
    setSavingId(u.id);
    try {
      const res = await fetch(`/api/dashboards/settings/users/${u.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed');
      toast.success(data.message || 'Staff user removed');
      loadUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Header & Role Guide */}
      <div className="content-card" style={{ padding: '1.35rem 1.5rem' }} data-setting-card="staff-roles">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(40,120,240,0.14)', color: '#2878F0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={19} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Staff Accounts &amp; Role Access</h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Create counter cashiers, accountants, and read-only users with separate logins</div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadUsers} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.6rem' }}>
          {Object.entries(ROLE_META).map(([roleKey, meta]) => (
            <div key={roleKey} style={{ padding: '0.65rem 0.8rem', borderRadius: '0.65rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, background: meta.bg, color: meta.color }}>
                {meta.label}
              </span>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>{meta.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Staff User Form */}
      <form onSubmit={handleCreateUser} className="content-card" style={{ padding: '1.35rem 1.5rem' }} data-setting-card="add-staff-user">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontWeight: 700, fontSize: '0.94rem', marginBottom: '0.9rem', color: 'var(--text-primary)' }}>
          <UserPlus size={16} color="#10B981" /> Add New Staff User
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Full Name</label>
            <input
              type="text"
              placeholder="e.g. Rajesh Counter"
              value={newUser.name}
              onChange={(e) => setNewUser(u => ({ ...u, name: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Username</label>
            <input
              type="text"
              placeholder="e.g. cashier1"
              value={newUser.username}
              onChange={(e) => setNewUser(u => ({ ...u, username: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Password / PIN</label>
            <input
              type="password"
              placeholder="Min 4 characters"
              value={newUser.password}
              onChange={(e) => setNewUser(u => ({ ...u, password: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Role</label>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser(u => ({ ...u, role: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
            >
              {Object.entries(ROLE_META).map(([k, m]) => (
                <option key={k} value={k}>{m.label}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={creating} style={{ height: '38px', fontSize: '0.84rem' }}>
            <UserPlus size={15} /> {creating ? 'Adding…' : 'Create User'}
          </button>
        </div>
      </form>

      {/* Active Users List */}
      <div className="content-card" style={{ padding: '1.35rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontWeight: 700, fontSize: '0.94rem', marginBottom: '0.85rem', color: 'var(--text-primary)' }}>
          <ShieldCheck size={16} color="#2878F0" /> Registered Accounts ({users.length})
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {users.map((u) => {
            const roleKey = (u.role || 'ADMIN').toUpperCase();
            const meta = ROLE_META[roleKey] || ROLE_META.CASHIER;
            const isProtected = u.username === 'admin' || (activeUser?.id && activeUser.id === u.id);

            return (
              <div
                key={u.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  padding: '0.75rem 0.95rem',
                  borderRadius: '0.7rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{u.name}</strong>
                    <code style={{ fontSize: '0.74rem', padding: '0.1rem 0.45rem', borderRadius: 4, background: 'var(--bg-primary)' }}>@{u.username}</code>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999, background: meta.bg, color: meta.color }}>
                      {meta.label}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                    Created {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <select
                    aria-label={`Role for ${u.username}`}
                    value={roleKey}
                    disabled={savingId === u.id || u.username === 'admin'}
                    onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                    style={{ padding: '0.32rem 0.55rem', borderRadius: '0.45rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.76rem' }}
                  >
                    {Object.entries(ROLE_META).map(([k, m]) => (
                      <option key={k} value={k}>{m.label}</option>
                    ))}
                  </select>

                  {resetTargetId === u.id ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <input
                        type="password"
                        placeholder="New password"
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        style={{ width: '125px', padding: '0.32rem 0.55rem', borderRadius: '0.45rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.76rem' }}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={resetPasswordVal.length < 4 || savingId === u.id}
                        onClick={() => handleUpdateUser(u.id, { password: resetPasswordVal })}
                      >
                        <Check size={13} /> Save
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setResetTargetId(null); setResetPasswordVal(''); }}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => { setResetTargetId(u.id); setResetPasswordVal(''); }}
                      style={{ fontSize: '0.75rem' }}
                    >
                      <KeyRound size={13} /> Reset Password
                    </button>
                  )}

                  {!isProtected && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleDeleteUser(u)}
                      disabled={savingId === u.id}
                      style={{ color: '#ef4444' }}
                      title="Delete user"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
