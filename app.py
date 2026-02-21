from flask import Flask, render_template, request, jsonify, session, redirect, url_for
import os
import pandas as pd
import joblib
import datetime
import random
import logging
from dotenv import load_dotenv
from functools import wraps
from utils.fetch_satellite_data import fetch_firms_data, fetch_weather_data
from utils.preprocess import preprocess_input
from utils.email_alert import send_email_alert, send_password_reset_email

# Load environment variables
load_dotenv()

# Logging setup
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
app.secret_key = os.getenv('SECRET_KEY', 'wildfire-secret-key-change-in-production')

# Session configuration
app.config['SESSION_TYPE'] = 'filesystem'
app.config['PERMANENT_SESSION_LIFETIME'] = datetime.timedelta(hours=1)
app.config['SESSION_PERMANENT'] = False

# Global State
global_data = {
    'active_hotspots': 0,
    'global_risk': 'Low Risk',
    'latest_weather': {
        'temperature': 25,
        'humidity': 50,
        'wind_speed': 10,
        'rainfall': 0,
        'ndvi': 0.5
    },
    'history': []
}

# Initial history seed
for i in range(10):
    global_data['history'].append({
        'time': (datetime.datetime.now() - datetime.timedelta(hours=(10-i))).strftime('%H:%M'),
        'temp': random.uniform(20, 30),
        'hum': random.uniform(40, 60)
    })

# Load Model
MODEL_PATH = 'model/wildfire_model.pkl'
model = None

def load_model():
    global model
    if os.path.exists(MODEL_PATH):
        model = joblib.load(MODEL_PATH)

load_model()

# Global flag to track if Firebase Admin is initialized
firebase_admin_initialized = False

# Firebase Admin SDK initialization
try:
    import firebase_admin
    from firebase_admin import credentials, auth

    SERVICE_ACCOUNT_PATH = 'serviceAccountKey.json'
    if os.path.exists(SERVICE_ACCOUNT_PATH):
        cred = credentials.Certificate(SERVICE_ACCOUNT_PATH)
        firebase_admin.initialize_app(cred)
        firebase_admin_initialized = True
        logger.info("✅ Firebase Admin SDK initialized successfully")
    else:
        logger.warning("⚠️ serviceAccountKey.json not found — Firebase Admin features disabled")
except ImportError:
    logger.warning("⚠️ firebase-admin not installed — run: pip install firebase-admin")
except Exception as e:
    logger.error(f"❌ Firebase Admin initialization failed: {e}")

# Firebase client config (for frontend)
firebase_config = {
    'apiKey': os.getenv('FIREBASE_API_KEY'),
    'authDomain': os.getenv('FIREBASE_AUTH_DOMAIN'),
    'projectId': os.getenv('FIREBASE_PROJECT_ID'),
    'storageBucket': os.getenv('FIREBASE_STORAGE_BUCKET'),
    'messagingSenderId': os.getenv('FIREBASE_MESSAGING_SENDER_ID'),
    'appId': os.getenv('FIREBASE_APP_ID')
}


def send_mass_alert_background(risk_level, confidence, location):
    """
    Background task to send email alerts to ALL registered Firebase users.
    Each email includes the full list of registered users being notified.
    """
    try:
        if not firebase_admin_initialized:
            logger.error("❌ Cannot send mass alerts: Firebase Admin SDK not initialized")
            return

        logger.info("🚀 Starting mass email alert background task...")

        # Fetch all registered users from Firebase Auth
        users_page = auth.list_users()
        all_users = list(users_page.users)

        while users_page.next_page_token:
            users_page = auth.list_users(page_token=users_page.next_page_token)
            all_users.extend(users_page.users)

        # Collect all emails
        registered_emails = [u.email for u in all_users if u.email]
        logger.info(f"📧 Found {len(registered_emails)} registered users: {registered_emails}")

        # Send alert to each user — each email includes the full registered user list
        success_count = 0
        fail_count = 0

        for email in registered_emails:
            try:
                success, msg = send_email_alert(
                    recipient_email=email,
                    subject="🔥 URGENT: High Wildfire Risk Alert",
                    risk_level=risk_level,
                    confidence=confidence,
                    location=location,
                    registered_users=registered_emails
                )
                if success:
                    success_count += 1
                    logger.info(f"✅ Sent to {email}")
                else:
                    fail_count += 1
                    logger.warning(f"❌ Failed to send to {email}: {msg}")
            except Exception as e:
                fail_count += 1
                logger.error(f"❌ Error sending to {email}: {e}")

        logger.info(f"✅ Mass alert complete: {success_count} sent, {fail_count} failed")

    except Exception as e:
        logger.error(f"❌ Mass email background task failed: {e}")


# Authentication decorator
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_authenticated' not in session:
            return redirect(url_for('index'))
        return f(*args, **kwargs)
    return decorated_function


@app.route('/')
def index():
    session.clear()
    return render_template('login.html', firebase_config=firebase_config)


@app.route('/dashboard')
@login_required
def dashboard():
    user_name = session.get('user_name', 'User')
    return render_template('dashboard.html', user_name=user_name)


@app.route('/api/auth/verify', methods=['POST'])
def verify_auth():
    data = request.json
    token = data.get('token')
    name = data.get('name', 'User')
    if token:
        session['user_authenticated'] = True
        session['firebase_token'] = token
        session['user_name'] = name
        return jsonify({'success': True})
    return jsonify({'success': False, 'error': 'No token provided'}), 401


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('index'))


@app.route('/api/auth/send-reset-email', methods=['POST'])
def send_reset_email():
    """Generate Firebase password reset link and send via Brevo (works with college emails)"""
    data = request.json
    email = data.get('email', '').strip()

    if not email:
        return jsonify({'success': False, 'error': 'Email is required'}), 400

    if not firebase_admin_initialized:
        return jsonify({'success': False, 'error': 'Firebase Admin not initialized'}), 500

    try:
        # Generate the reset link using Firebase Admin SDK
        reset_link = auth.generate_password_reset_link(email)

        # Send via Brevo (confirmed working with college email)
        success, message = send_password_reset_email(email, reset_link)

        if success:
            logger.info(f"✅ Password reset email sent to {email} via Brevo")
            return jsonify({'success': True, 'message': 'Reset email sent successfully'})
        else:
            logger.error(f"❌ Failed to send reset email to {email}: {message}")
            return jsonify({'success': False, 'error': message}), 500

    except auth.UserNotFoundError:
        return jsonify({'success': False, 'error': 'No account found with this email address'}), 404
    except Exception as e:
        logger.error(f"Password reset error: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/dashboard_stats')
def get_stats():
    return jsonify({
        'active_hotspots': global_data['active_hotspots'],
        'global_risk': global_data['global_risk']
    })


@app.route('/api/weather_trends')
def get_trends():
    return jsonify(global_data['history'])


@app.route('/fetch_satellite_data', methods=['POST'])
def fetch_data():
    data = request.json
    region = data.get('region')
    from_date = data.get('from_date')
    to_date = data.get('to_date')

    firms_data = fetch_firms_data(region, from_date, to_date)
    weather_data = fetch_weather_data(region)

    global_data['active_hotspots'] = len(firms_data)
    global_data['latest_weather'] = weather_data

    global_data['history'].append({
        'time': datetime.datetime.now().strftime('%H:%M'),
        'temp': weather_data['temperature'],
        'hum': weather_data['humidity']
    })
    if len(global_data['history']) > 15:
        global_data['history'].pop(0)

    return jsonify({
        'firms_count': len(firms_data),
        'weather_data': weather_data
    })


@app.route('/predict', methods=['POST'])
def predict():
    if model is None:
        load_model()
        if model is None:
            return jsonify({'error': 'Model not trained yet'}), 500

    data = request.json
    processed_df = preprocess_input(data)

    prediction = model.predict(processed_df)[0]
    probabilities = model.predict_proba(processed_df)[0]
    confidence = float(max(probabilities) * 100)

    risk_map = {0: 'Low Risk', 1: 'Medium Risk', 2: 'High Risk'}
    risk_level = risk_map[prediction]
    location = data.get('region', 'Unknown Region')

    global_data['global_risk'] = risk_level

    email_status = None

    if prediction == 2:
        # Send mass email alert to all Firebase users in background
        import threading
        thread = threading.Thread(
            target=send_mass_alert_background,
            args=(risk_level, f"{confidence:.2f}%", location),
            daemon=True
        )
        thread.start()
        email_status = "📧 Sending alert emails to all registered users..."
        logger.info(f"✅ Mass email alert triggered for {risk_level}")

    return jsonify({
        'prediction': int(prediction),
        'risk_level': risk_level,
        'confidence': f"{confidence:.2f}%",
        'email_status': email_status
    })


if __name__ == '__main__':
    app.run(debug=True, port=8000)
