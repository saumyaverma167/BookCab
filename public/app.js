const $ = s => document.querySelector(s);
const bookForm = $('#bookForm'), authForm = $('#authForm');
let user = JSON.parse(localStorage.getItem('bookcab') || 'null');
let signingUp = false;

// Escape user text before putting it into HTML (prevents XSS)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function toast(msg) {
  $('#toast').textContent = msg;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('#toast').textContent = '', 3500);
}

async function api(url, method = 'GET', body) {
  const res = await fetch('/api/' + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user && { Authorization: 'Bearer ' + user.token }) },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && user) setUser(null);
    toast(data.error);
    throw new Error(data.error);
  }
  return data;
}

const trip = () => Object.fromEntries(new FormData(bookForm));

async function updateFare() {
  const t = trip();
  const q = t.pickup === t.dropoff ? { km: 0, fare: 0 } : await api('quote', 'POST', t);
  $('#km').textContent = q.km.toFixed(1) + ' km';
  $('#fare').textContent = '₹' + q.fare;
}

async function loadRides() {
  const rides = await api('rides');
  const admin = user.role === 'admin';
  $('#rides').innerHTML = rides.map(r => `
    <div class="ride">
      <div><b>${esc(r.pickup)} to ${esc(r.dropoff)}</b>
        <p>${admin ? esc(r.rider) + ', ' : ''}${esc(r.driver)} (${esc(r.plate)}), ${r.km} km, ₹${r.fare}</p></div>
      <div><span class="status ${r.status}">${r.status}</span>
        ${r.status === 'booked' ? `${admin ? `<button data-id="${r.id}" data-status="completed">Complete</button>` : ''}
        <button class="ghost" data-id="${r.id}" data-status="cancelled">Cancel ride</button>` : ''}</div>
    </div>`).join('') || '<p>No rides yet. Book your first cab above.</p>';
}

function setUser(u) {
  user = u;
  u ? localStorage.setItem('bookcab', JSON.stringify(u)) : localStorage.removeItem('bookcab');
  authForm.hidden = !!u;
  $('#history').hidden = $('#logout').hidden = !u;
  $('#who').textContent = u ? u.name : '';
  $('#historyTitle').textContent = u?.role === 'admin' ? 'All rides (admin)' : 'Your rides';
  if (u) loadRides();
}

authForm.onsubmit = async e => {
  e.preventDefault();
  setUser(await api(signingUp ? 'register' : 'login', 'POST', Object.fromEntries(new FormData(authForm))));
  authForm.reset();
};

$('#toggle').onclick = () => {
  signingUp = !signingUp;
  $('#nameRow').hidden = !signingUp;
  $('#authBtn').textContent = signingUp ? 'Create account' : 'Log in';
  $('#toggle').textContent = signingUp ? 'Have an account? Log in' : 'New here? Create an account';
};

bookForm.onchange = updateFare;
bookForm.onsubmit = async e => {
  e.preventDefault();
  if (!user) { authForm.scrollIntoView(); return toast('Log in to book a cab.'); }
  const r = await api('rides', 'POST', trip());
  toast(`Cab booked. ${r.driver} is coming in ${r.plate}.`);
  loadRides();
};

$('#rides').onclick = async e => {
  const { id, status } = e.target.dataset;
  if (!id) return;
  await api('rides/' + id, 'PATCH', { status });
  loadRides();
};

$('#logout').onclick = () => setUser(null);

(async () => {
  const options = (await api('places')).map(p => `<option>${p}</option>`).join('');
  bookForm.pickup.innerHTML = bookForm.dropoff.innerHTML = options;
  bookForm.dropoff.selectedIndex = 1;
  updateFare();
  setUser(user);
})();
