// ============================================================
// LOGIN GATE
// Step 1: choose Admin or Driver.
// Step 2: sign in (or create an account) for that role.
// The parking pages are only opened after a successful sign in.
// ============================================================

let selectedRole = null; // 'admin' | 'user'
let mode = 'signin';     // 'signin' | 'signup'

const $ = (id) => document.getElementById(id);

// If already signed in, go straight to the right page
const existing = getSession();
if (existing) {
  window.location.replace(existing.role === 'admin' ? 'admin.html' : 'parking.html');
}

function chooseRole(role) {
  selectedRole = role;
  $('auth-title').textContent = role === 'admin' ? 'Admin' : 'Driver / User';
  document.querySelector('.ticket-row').classList.add('hidden');
  document.querySelector('.gate-header').classList.add('hidden');
  document.querySelector('.gate-divider').classList.add('hidden');
  $('auth-panel').classList.remove('hidden');
  setMode('signin');
}

function setMode(newMode) {
  mode = newMode;
  const signup = mode === 'signup';

  $('tab-signin').classList.toggle('active', !signup);
  $('tab-signup').classList.toggle('active', signup);
  $('field-name').classList.toggle('hidden', !signup);
  $('field-confirm').classList.toggle('hidden', !signup);
  $('field-code').classList.toggle('hidden', !(signup && selectedRole === 'admin'));
  $('auth-submit').textContent = signup ? 'Create Account' : 'Sign In';
  $('auth-password').autocomplete = signup ? 'new-password' : 'current-password';

  $('auth-error').textContent = '';
  $('auth-success').textContent = '';
  $('auth-form').reset();
}

function showError(msg) {
  $('auth-success').textContent = '';
  $('auth-error').textContent = msg;
}

$('user-btn').addEventListener('click', () => chooseRole('user'));
$('admin-btn').addEventListener('click', () => chooseRole('admin'));
$('tab-signin').addEventListener('click', () => setMode('signin'));
$('tab-signup').addEventListener('click', () => setMode('signup'));

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('auth-error').textContent = '';
  $('auth-success').textContent = '';

  const email = $('auth-email').value;
  const password = $('auth-password').value;

  if (mode === 'signup') {
    if (password !== $('auth-confirm').value) {
      showError('Passwords do not match.');
      return;
    }
    const result = await registerUser({
      name: $('auth-name').value,
      email,
      password,
      role: selectedRole,
      adminCode: $('auth-code').value,
    });
    if (!result.ok) {
      showError(result.error);
      return;
    }
    // Account saved — switch to sign in with the email pre-filled
    const savedEmail = email;
    setMode('signin');
    $('auth-email').value = savedEmail;
    $('auth-success').textContent = 'Account created. Please sign in.';
    $('auth-password').focus();
    return;
  }

  if (!email.trim() || !password) {
    showError('Enter your email and password.');
    return;
  }
  const result = await loginUser({ email, password, role: selectedRole });
  if (!result.ok) {
    showError(result.error);
    return;
  }
  window.location.href = selectedRole === 'admin' ? 'admin.html' : 'parking.html';
});
