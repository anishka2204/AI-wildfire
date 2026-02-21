// Import Firebase modules
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import {
    getAuth,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';

// Initialize Firebase with config from server
const firebaseConfig = window.FIREBASE_CONFIG;
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Helper function to show messages
function showMessage(message, type = 'danger') {
    const messageDiv = document.getElementById('auth-message');
    messageDiv.className = `alert alert-${type}`;
    messageDiv.textContent = message;
    messageDiv.classList.remove('d-none');

    setTimeout(() => {
        messageDiv.classList.add('d-none');
    }, 5000);
}

// Helper function to toggle loading state
function setLoading(formType, isLoading) {
    const btnText = document.getElementById(`${formType}-btn-text`);
    const spinner = document.getElementById(`${formType}-spinner`);
    const form = document.getElementById(`${formType}-form`);

    if (isLoading) {
        spinner.classList.remove('d-none');
        form.querySelector('button[type="submit"]').disabled = true;
    } else {
        spinner.classList.add('d-none');
        form.querySelector('button[type="submit"]').disabled = false;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    // Login Form Handler
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setLoading('login', true);

            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;

            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;

                // Get Firebase ID token
                const idToken = await user.getIdToken();

                // Verify token with backend and create session
                const response = await fetch('/api/auth/verify', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ token: idToken, name: user.displayName || email.split('@')[0] })
                });

                if (response.ok) {
                    showMessage('✅ Login successful! Redirecting to dashboard...', 'success');

                    // Redirect to dashboard
                    setTimeout(() => {
                        window.location.href = '/dashboard';
                    }, 1000);
                } else {
                    throw new Error('Session verification failed');
                }

            } catch (error) {
                setLoading('login', false);
                let errorMessage = 'Login failed. ';

                switch (error.code) {
                    case 'auth/invalid-email':
                        errorMessage = '❌ Invalid email address format.';
                        break;
                    case 'auth/user-disabled':
                        errorMessage = '❌ This account has been disabled.';
                        break;
                    case 'auth/user-not-found':
                        errorMessage = '❌ No account found! Please register first by clicking the "Register" tab above.';
                        break;
                    case 'auth/wrong-password':
                        errorMessage = '❌ Incorrect password. Please try again.';
                        break;
                    case 'auth/invalid-credential':
                        errorMessage = '❌ Invalid credentials. Please check your email and password, or register if you don\'t have an account.';
                        break;
                    case 'auth/too-many-requests':
                        errorMessage = '❌ Too many failed attempts. Please try again later.';
                        break;
                    default:
                        errorMessage = '❌ ' + error.message;
                }

                showMessage(errorMessage, 'danger');
            }
        });
    }

    // Register Form Handler
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setLoading('register', true);

            const name = document.getElementById('register-name').value;
            const email = document.getElementById('register-email').value;
            const password = document.getElementById('register-password').value;

            try {
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;

                // Get Firebase ID token
                const idToken = await user.getIdToken();

                // Verify token with backend and create session
                const response = await fetch('/api/auth/verify', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ token: idToken, name: name })
                });

                if (response.ok) {
                    showMessage('✅ Account created successfully! Welcome to WildFire AI. Redirecting...', 'success');

                    // Redirect to dashboard
                    setTimeout(() => {
                        window.location.href = '/dashboard';
                    }, 1000);
                } else {
                    throw new Error('Session verification failed');
                }

            } catch (error) {
                setLoading('register', false);
                let errorMessage = 'Registration failed. ';

                switch (error.code) {
                    case 'auth/email-already-in-use':
                        errorMessage = '❌ This email is already registered! Please use the "Login" tab to sign in.';
                        break;
                    case 'auth/invalid-email':
                        errorMessage = '❌ Invalid email address format.';
                        break;
                    case 'auth/operation-not-allowed':
                        errorMessage = '❌ Email/password registration is not enabled. Please contact support.';
                        break;
                    case 'auth/weak-password':
                        errorMessage = '❌ Password is too weak! Please use at least 6 characters.';
                        break;
                    default:
                        errorMessage = '❌ ' + error.message;
                }

                showMessage(errorMessage, 'danger');
            }
        });
    }

    // Forgot Password Form Handler
    const resetPasswordForm = document.getElementById('reset-password-form');
    if (resetPasswordForm) {
        resetPasswordForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const resetEmail = document.getElementById('reset-email').value.trim();
            const resetBtn = resetPasswordForm.querySelector('button[type="submit"]');
            const originalText = resetBtn.innerHTML;

            if (!resetEmail) {
                showMessage('❌ Please enter your email address.', 'danger');
                return;
            }

            // Show loading state
            resetBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Sending...';
            resetBtn.disabled = true;

            try {
                await sendPasswordResetEmail(auth, resetEmail);
                showMessage(`✅ Password reset email sent to ${resetEmail}! Check your inbox (and spam folder).`, 'success');
                resetPasswordForm.reset();
                // Close modal if open
                const modal = document.getElementById('forgotPasswordModal');
                if (modal) {
                    const bsModal = bootstrap.Modal.getInstance(modal);
                    if (bsModal) bsModal.hide();
                }
            } catch (error) {
                let errorMessage = '❌ ';
                switch (error.code) {
                    case 'auth/user-not-found':
                        errorMessage += 'No account found with this email address.';
                        break;
                    case 'auth/invalid-email':
                        errorMessage += 'Invalid email address format.';
                        break;
                    case 'auth/too-many-requests':
                        errorMessage += 'Too many requests. Please try again later.';
                        break;
                    default:
                        errorMessage += error.message || 'Failed to send reset email.';
                }
                showMessage(errorMessage, 'danger');
            } finally {
                resetBtn.innerHTML = originalText;
                resetBtn.disabled = false;
            }
        });
    }
});
