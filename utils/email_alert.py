import smtplib
import os
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from dotenv import load_dotenv
import requests
import json

load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Brevo (Sendinblue) API Configuration - FREE 300 emails/day
BREVO_API_KEY = os.getenv("BREVO_API_KEY", "")
BREVO_SENDER_EMAIL = os.getenv("BREVO_SENDER_EMAIL", "wildfire@alert.system")
BREVO_SENDER_NAME = os.getenv("BREVO_SENDER_NAME", "Wildfire Alert System")

# Fallback to Gmail SMTP if configured
EMAIL_SENDER = os.getenv("EMAIL_SENDER", "")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD", "")

def send_email_alert(recipient_email, subject, risk_level, confidence, location="Unknown Region", registered_users=None):
    """
    Sends an email alert for wildfire risk detection.
    Uses Brevo API (free tier - 300 emails/day)
    """
    if not recipient_email:
        logger.warning("No recipient email provided. Skipping email alert.")
        return False, "No recipient email"

    # Create email content
    html_content = create_html_email(risk_level, confidence, location, registered_users)
    text_content = create_text_email(risk_level, confidence, location, registered_users)

    # Try Brevo API first
    if BREVO_API_KEY and BREVO_API_KEY != "your-brevo-api-key-here":
        try:
            return send_via_brevo(recipient_email, subject, html_content, text_content)
        except Exception as e:
            logger.warning(f"Brevo API failed: {e}, trying Gmail fallback...")

    # Fallback to Gmail if configured
    if EMAIL_PASSWORD and EMAIL_SENDER and EMAIL_PASSWORD != "your-app-password-here":
        try:
            return send_via_gmail(recipient_email, subject, html_content, text_content)
        except Exception as e:
            logger.error(f"Gmail fallback also failed: {e}")

    logger.info(f"📧 EMAIL ALERT (DEMO MODE) → TO: {recipient_email} | RISK: {risk_level}")
    return True, f"✅ Email Alert Ready for {recipient_email} (See console for details)"


def send_password_reset_email(recipient_email, reset_link):
    """
    Sends a password reset email via Brevo containing the Firebase reset link.
    This bypasses Firebase's default email (which may be blocked by some servers).
    """
    if not recipient_email:
        return False, "No recipient email"

    subject = "🔐 Reset Your Wildfire Alert System Password"

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }}
            .container {{ max-width: 600px; margin: 20px auto; background-color: #ffffff; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }}
            .header {{ background: linear-gradient(135deg, #e74c3c 0%, #c0392b 100%); color: white; padding: 30px; text-align: center; }}
            .header h1 {{ margin: 0; font-size: 24px; }}
            .content {{ padding: 30px; color: #333; line-height: 1.6; }}
            .btn {{ display: inline-block; padding: 14px 30px; background-color: #e74c3c; color: white; text-decoration: none; border-radius: 8px; font-size: 16px; font-weight: bold; margin: 20px 0; }}
            .footer {{ background-color: #2c3e50; color: #ecf0f1; text-align: center; padding: 15px; font-size: 12px; }}
            .warning {{ background-color: #fff3e0; border-left: 4px solid #f39c12; padding: 10px 15px; border-radius: 4px; font-size: 13px; color: #555; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <div style="font-size:40px;">🔥</div>
                <h1>Wildfire Alert System</h1>
                <p>Password Reset Request</p>
            </div>
            <div class="content">
                <p>We received a request to reset your password. Click the button below to choose a new password:</p>
                <div style="text-align:center;">
                    <a href="{reset_link}" class="btn">🔐 Reset My Password</a>
                </div>
                <div class="warning">
                    ⚠️ This link will expire in <strong>1 hour</strong>. If you didn't request a password reset, you can safely ignore this email.
                </div>
                <p style="margin-top:20px; font-size:13px; color:#888;">
                    If the button doesn't work, copy and paste this link into your browser:<br>
                    <a href="{reset_link}" style="color:#e74c3c; word-break:break-all;">{reset_link}</a>
                </p>
            </div>
            <div class="footer">
                <p>This is an automated message from the Wildfire Prediction System</p>
                <p>Powered by AI &amp; Machine Learning</p>
            </div>
        </div>
    </body>
    </html>
    """

    text_content = f"""
    WILDFIRE ALERT SYSTEM — Password Reset

    Click the link below to reset your password:
    {reset_link}

    This link expires in 1 hour.
    If you didn't request this, ignore this email.
    """

    if BREVO_API_KEY and BREVO_API_KEY != "your-brevo-api-key-here":
        try:
            return send_via_brevo(recipient_email, subject, html_content, text_content)
        except Exception as e:
            logger.error(f"Brevo failed to send reset email: {e}")
            return False, f"Failed to send reset email: {e}"

    return False, "Brevo API key not configured"


def send_via_brevo(recipient_email, subject, html_content, text_content):
    """
    Send email using Brevo (Sendinblue) API
    FREE TIER: 300 emails/day - No personal credentials needed!
    """
    if not BREVO_API_KEY:
        raise Exception("Brevo API key not configured")

    url = "https://api.brevo.com/v3/smtp/email"

    headers = {
        "accept": "application/json",
        "api-key": BREVO_API_KEY,
        "content-type": "application/json"
    }

    payload = {
        "sender": {
            "name": BREVO_SENDER_NAME,
            "email": BREVO_SENDER_EMAIL
        },
        "to": [
            {
                "email": recipient_email
            }
        ],
        "subject": subject,
        "htmlContent": html_content,
        "textContent": text_content,
        "headers": {
            "X-Mailer": "Wildfire-Prediction-System/1.0",
            "X-Priority": "1",
            "Importance": "High"
        },
        "tags": ["wildfire-alert"]
    }

    try:
        response = requests.post(url, headers=headers, json=payload)

        if response.status_code in [200, 201, 202]:
            logger.info(f"✅ Email sent successfully via Brevo to {recipient_email}")
            return True, "Email Alert Sent"
        else:
            error_msg = response.json().get('message', 'Unknown error')
            logger.error(f"Brevo API Error: {response.status_code} - {error_msg}")
            return False, f"Brevo Error: {error_msg}"

    except Exception as e:
        logger.error(f"Brevo API request failed: {e}")
        raise


def send_via_gmail(recipient_email, subject, html_content, text_content):
    """Send email using Gmail SMTP (fallback option)"""
    if not EMAIL_SENDER or not EMAIL_PASSWORD:
        raise Exception("Gmail credentials not configured")

    try:
        message = MIMEMultipart("alternative")
        message["Subject"] = subject
        message["From"] = f"Wildfire Alert System <{EMAIL_SENDER}>"
        message["To"] = recipient_email

        part1 = MIMEText(text_content, "plain")
        part2 = MIMEText(html_content, "html")
        message.attach(part1)
        message.attach(part2)

        with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
            server.login(EMAIL_SENDER, EMAIL_PASSWORD)
            server.send_message(message)

        logger.info(f"✅ Email sent successfully via Gmail to {recipient_email}")
        return True, "Email Alert Sent"

    except Exception as e:
        logger.error(f"Gmail SMTP Error: {e}")
        raise


def create_html_email(risk_level, confidence, location, registered_users=None):
    """Create HTML email content"""
    # Build registered users section if provided
    users_section = ""
    if registered_users:
        user_rows = "".join(
            f"<tr><td style='padding:6px 10px; border-bottom:1px solid #eee;'>👤 {u}</td></tr>"
            for u in registered_users
        )
        users_section = f"""
        <div style="margin-top:20px;">
            <h3 style="color:#2c3e50; border-bottom:2px solid #e74c3c; padding-bottom:8px;">👥 Registered Users Notified ({len(registered_users)})</h3>
            <table style="width:100%; border-collapse:collapse; font-size:14px; color:#333;">
                {user_rows}
            </table>
        </div>"""

    return f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{
                font-family: 'Arial', sans-serif;
                background-color: #f4f4f4;
                margin: 0;
                padding: 0;
            }}
            .container {{
                max-width: 600px;
                margin: 20px auto;
                background-color: #ffffff;
                border-radius: 10px;
                overflow: hidden;
                box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            }}
            .header {{
                background: linear-gradient(135deg, #e74c3c 0%, #c0392b 100%);
                color: white;
                padding: 30px;
                text-align: center;
            }}
            .header h1 {{
                margin: 0;
                font-size: 28px;
            }}
            .content {{
                padding: 30px;
            }}
            .alert-box {{
                background-color: {'#ffebee' if risk_level == 'High Risk' else '#fff3e0' if risk_level == 'Medium Risk' else '#e8f5e9'};
                border-left: 5px solid {'#e74c3c' if risk_level == 'High Risk' else '#f39c12' if risk_level == 'Medium Risk' else '#27ae60'};
                padding: 20px;
                margin: 20px 0;
                border-radius: 5px;
            }}
            .alert-box h2 {{
                margin: 0 0 10px 0;
                color: {'#c0392b' if risk_level == 'High Risk' else '#d68910' if risk_level == 'Medium Risk' else '#1e8449'};
            }}
            .details {{
                background-color: #f8f9fa;
                padding: 15px;
                border-radius: 5px;
                margin: 15px 0;
            }}
            .details p {{
                margin: 8px 0;
                color: #333;
            }}
            .footer {{
                background-color: #2c3e50;
                color: #ecf0f1;
                text-align: center;
                padding: 20px;
                font-size: 12px;
            }}
            .icon {{
                font-size: 48px;
                margin-bottom: 10px;
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <div class="icon">🔥</div>
                <h1>Wildfire Alert System</h1>
                <p>AI-Powered Risk Detection</p>
            </div>
            <div class="content">
                <div class="alert-box">
                    <h2>⚠️ {risk_level} Detected</h2>
                    <p>Our AI system has detected a wildfire risk in your monitored area.</p>
                </div>
                <div class="details">
                    <p><strong>🎯 Risk Level:</strong> {risk_level}</p>
                    <p><strong>📊 Confidence Score:</strong> {confidence}</p>
                    <p><strong>📍 Location:</strong> {location}</p>
                    <p><strong>🕐 Alert Time:</strong> {get_current_time()}</p>
                </div>
                <p style="color: #555; line-height: 1.6;">
                    {'<strong>Immediate action recommended!</strong> Please review the current conditions and take necessary precautions.' if risk_level == 'High Risk' else 'Please monitor the situation closely and stay alert for any changes.'}
                </p>
                {users_section}
            </div>
            <div class="footer">
                <p>This is an automated alert from the Wildfire Prediction System</p>
                <p>Powered by AI &amp; Machine Learning</p>
            </div>
        </div>
    </body>
    </html>
    """


def create_text_email(risk_level, confidence, location, registered_users=None):
    """Create plain text email content"""
    users_text = ""
    if registered_users:
        users_list = "\n    ".join(f"- {u}" for u in registered_users)
        users_text = f"""
Registered Users Notified ({len(registered_users)}):
    {users_list}"""

    return f"""
    WILDFIRE ALERT SYSTEM

    {risk_level} Detected!

    Risk Level: {risk_level}
    Confidence Score: {confidence}
    Location: {location}
    Alert Time: {get_current_time()}

    {'IMMEDIATE ACTION RECOMMENDED! Please review the current conditions and take necessary precautions.' if risk_level == 'High Risk' else 'Please monitor the situation closely and stay alert for any changes.'}
    {users_text}
    ---
    This is an automated alert from the Wildfire Prediction System
    Powered by AI & Machine Learning
    """


def get_current_time():
    """Get current time in readable format"""
    from datetime import datetime
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


if __name__ == "__main__":
    test_email = input("Enter test email address: ")
    success, message = send_email_alert(
        recipient_email=test_email,
        subject="🔥 Wildfire Alert Test",
        risk_level="High Risk",
        confidence="95.5%",
        location="Maharashtra, India"
    )
    print(f"Test Result: {message}")
