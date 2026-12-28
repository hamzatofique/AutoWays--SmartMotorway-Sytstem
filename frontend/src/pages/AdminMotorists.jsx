import { useEffect, useState } from 'react';
import api from '../api';
import AdminTabs from '../components/AdminTabs';
import { Empty, useToast, rs, errText } from '../components/ui';

const BLANK = {
  first_name: '', last_name: '', cnic_no: '', phone: '', email: '', license_no: '', license_expiry: '',
  plate_no: '', chassis_no: '', make_model: '', manufacture_year: '', vclass_id: '',
  wallet: '3000', rfid_tag_uid: '', username: '', password: '',
};

export default function AdminMotorists() {
  const toast = useToast();
  const [form, setForm] = useState(BLANK);
  const [classes, setClasses] = useState([]);
  const [list, setList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState('');

  const loadList = () => api.get('/admin/motorist-accounts').then((r) => setList(r.data)).catch(() => {});
  useEffect(() => {
    api.get('/admin/vehicle-classes').then((r) => {
      setClasses(r.data);
      if (r.data.length) setForm((f) => ({ ...f, vclass_id: f.vclass_id || r.data[0].vclass_id }));
    }).catch((e) => setError(errText(e)));
    loadList();
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setCreated(null); setSaving(true);
    try {
      const { data } = await api.post('/admin/motorists', form);
      setCreated({ ...data, password: form.password });
      toast('Motorist created');
      setForm({ ...BLANK, vclass_id: form.vclass_id });
      loadList();
    } catch (err) { setError(errText(err)); }
    finally { setSaving(false); }
  };

  // plain function (NOT a component) so inputs keep focus while typing
  const F = (k, label, props = {}) => (
    <div className="field" key={k}>
      <label>{label}</label>
      <input value={form[k]} onChange={set(k)} {...props.input} />
      {props.hint && <small>{props.hint}</small>}
    </div>
  );

  return (
    <div className="page">
      <div className="page-head"><div><h1>Add motorist</h1>
        <p>Creates the motorist, vehicle, M-Tag wallet and login in one step</p></div></div>
      <AdminTabs />

      {created && (
        <div className="msg-ok" style={{ marginBottom: 16 }}>
          <b>Done.</b> Login: <b>{created.username}</b> / <b>{created.password}</b> &nbsp;|&nbsp;
          M-Tag: <b>{created.rfid_tag_uid}</b>. Share the password privately.
        </div>
      )}
      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

      <form className="card" onSubmit={submit}>
        <fieldset><legend>Person</legend>
          <div className="form-grid">
            {F('first_name', 'First name *', {input: {required: true}})}
            {F('last_name', 'Last name *', {input: {required: true}})}
            {F('cnic_no', 'CNIC *', {input: {placeholder: "35202-1234567-1", required: true, pattern: "\\d{5}-\\d{7}-\\d"}})}
            {F('phone', 'Phone', {input: {placeholder: "0300-1234567"}})}
            {F('email', 'Email', {input: {type: "email"}})}
            {F('license_no', 'Licence no.')}
            {F('license_expiry', 'Licence expiry', {input: {type: "date"}})}
          </div>
        </fieldset>

        <fieldset><legend>Vehicle and M-Tag</legend>
          <div className="form-grid">
            {F('plate_no', 'Plate no. *', {input: {placeholder: "LEA-1234", required: true}})}
            {F('chassis_no', 'Chassis no. *', {input: {required: true}})}
            {F('make_model', 'Make / model', {input: {placeholder: "Honda Civic"}})}
            {F('manufacture_year', 'Year', {input: {type: "number", min: "1980", max: "2100"}})}
            <div className="field"><label>Vehicle class *</label>
              <select value={form.vclass_id} onChange={set('vclass_id')} required>
                {classes.map((c) => <option key={c.vclass_id} value={c.vclass_id}>{c.class_code} - {c.category_name}</option>)}
              </select></div>
            {F('wallet', 'Starting wallet (Rs)', {input: {type: "number", min: "0", max: "100000"}, hint: "Minimum balance to enter is Rs 500"})}
            {F('rfid_tag_uid', 'RFID tag', {hint: "Leave empty to generate one"})}
          </div>
        </fieldset>

        <fieldset><legend>Login</legend>
          <div className="form-grid">
            {F('username', 'Username *', {input: {required: true, minLength: 3, autoComplete: "off"}})}
            {F('password', 'Password *', {input: {type: "text", required: true, minLength: 8, autoComplete: "new-password"}, hint: "At least 8 characters"})}
          </div>
        </fieldset>

        <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create motorist'}</button>
      </form>

      <div className="card">
        <h3>Recently added motorists</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>CNIC</th><th>Username</th><th>Plate</th><th>M-Tag</th><th>Wallet</th></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.motorist_id}>
                  <td>{m.motorist_id}</td><td>{m.name}</td><td>{m.cnic_no}</td><td>{m.username || '-'}</td>
                  <td>{m.plate_no || '-'}</td><td>{m.rfid_tag_uid || '-'}</td>
                  <td>{m.wallet_balance != null ? rs(m.wallet_balance) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <Empty>No motorists yet.</Empty>}
        </div>
      </div>
    </div>
  );
}
