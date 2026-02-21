document.addEventListener('DOMContentLoaded', function () {
    // ===================================================
    // GLOBALS
    // ===================================================
    const menuToggle = document.getElementById('menu-toggle');
    const wrapper = document.getElementById('wrapper');
    const sectionTitle = document.getElementById('section-title');
    const navLinks = document.querySelectorAll('.list-group-item');
    const sections = document.querySelectorAll('.content-section');

    let weatherChart, riskTrendChart, importanceChart, gaugeChart;
    let alertsSentCount = 0;

    // ===================================================
    // LIVE CLOCK
    // ===================================================
    function updateClock() {
        const now = new Date();
        const timeEl = document.getElementById('live-time');
        const dateEl = document.getElementById('live-date');
        if (!timeEl) return;

        const hours = String(now.getHours()).padStart(2, '0');
        const mins = String(now.getMinutes()).padStart(2, '0');
        const secs = String(now.getSeconds()).padStart(2, '0');
        timeEl.textContent = `${hours}:${mins}:${secs}`;

        const opts = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
        dateEl.textContent = now.toLocaleDateString('en-IN', opts);
    }
    setInterval(updateClock, 1000);
    updateClock();

    // ===================================================
    // ANIMATED COUNTER
    // ===================================================
    function animateCounter(el, target, duration = 800) {
        const start = parseInt(el.textContent) || 0;
        if (start === target) return;
        const step = (target - start) / (duration / 16);
        let current = start;
        const timer = setInterval(() => {
            current += step;
            if ((step > 0 && current >= target) || (step < 0 && current <= target)) {
                current = target;
                clearInterval(timer);
            }
            el.textContent = Math.round(current);
        }, 16);
    }

    // ===================================================
    // SIDEBAR & NAVIGATION
    // ===================================================
    menuToggle.onclick = function () {
        wrapper.classList.toggle('toggled');
    };

    navLinks.forEach(link => {
        link.addEventListener('click', function (e) {
            if (this.id === 'logout-btn') return;
            e.preventDefault();
            switchSection(this.getAttribute('data-section'));
            navLinks.forEach(l => l.classList.remove('active'));
            this.classList.add('active');
        });
    });

    function switchSection(targetSection) {
        sectionTitle.textContent = capitalize(targetSection.replace('-', ' '));
        sections.forEach(sec => {
            if (sec.id === `${targetSection}-section`) {
                sec.classList.remove('d-none');
            } else {
                sec.classList.add('d-none');
            }
        });
        if (targetSection === 'dashboard' || targetSection === 'visualization') {
            refreshDashboard();
        }
    }

    // Global helper for quick-action cards in HTML
    window.goToSection = function (section) {
        navLinks.forEach(l => {
            l.classList.toggle('active', l.getAttribute('data-section') === section);
        });
        switchSection(section);
    };

    function capitalize(str) {
        return str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }

    // ===================================================
    // ACTIVITY FEED
    // ===================================================
    const activityIcons = {
        info: '<i class="fas fa-info-circle text-info me-2"></i>',
        success: '<i class="fas fa-check-circle text-success me-2"></i>',
        warning: '<i class="fas fa-exclamation-triangle text-warning me-2"></i>',
        danger: '<i class="fas fa-fire text-danger me-2"></i>'
    };

    function addActivity(message, type = 'info') {
        const feed = document.getElementById('activity-feed');
        if (!feed) return;
        const now = new Date();
        const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const li = document.createElement('li');
        li.className = 'activity-item';
        li.innerHTML = `${activityIcons[type]}<span>${message}</span><span class="activity-time">${time}</span>`;
        // Remove placeholder
        const placeholder = feed.querySelector('.text-secondary.small');
        if (placeholder) placeholder.remove();
        feed.insertBefore(li, feed.firstChild);
        // Keep max 20 items
        while (feed.children.length > 20) feed.removeChild(feed.lastChild);
    }

    addActivity('Dashboard loaded — system online', 'success');

    // ===================================================
    // RISK GAUGE (Doughnut)
    // ===================================================
    function initGauge() {
        const ctx = document.getElementById('gaugeChart');
        if (!ctx) return;
        gaugeChart = new Chart(ctx.getContext('2d'), {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [20, 80],
                    backgroundColor: ['#28a745', '#1e1e20'],
                    borderWidth: 0,
                    circumference: 180,
                    rotation: -90
                }]
            },
            options: {
                cutout: '70%',
                plugins: { legend: { display: false }, tooltip: { enabled: false } },
                animation: { duration: 900 }
            }
        });
    }

    function updateGauge(riskLevel) {
        if (!gaugeChart) return;
        const gaugeLabel = document.getElementById('gauge-label');
        const riskProgress = document.getElementById('risk-progress');
        let fill, color, progressWidth, progressClass, labelText;

        if (riskLevel === 'High Risk') {
            fill = 90; color = '#e74c3c'; progressWidth = '90%'; progressClass = 'bg-danger'; labelText = '🔴 HIGH RISK';
        } else if (riskLevel === 'Medium Risk') {
            fill = 55; color = '#f1c40f'; progressWidth = '55%'; progressClass = 'bg-warning'; labelText = '🟡 MEDIUM RISK';
        } else {
            fill = 20; color = '#2ecc71'; progressWidth = '20%'; progressClass = 'bg-success'; labelText = '🟢 LOW RISK';
        }

        gaugeChart.data.datasets[0].data = [fill, 100 - fill];
        gaugeChart.data.datasets[0].backgroundColor = [color, '#1e1e20'];
        gaugeChart.update();

        gaugeLabel.textContent = labelText;
        gaugeLabel.style.color = color;

        riskProgress.style.width = progressWidth;
        riskProgress.className = `progress-bar progress-bar-striped progress-bar-animated ${progressClass}`;
    }

    // ===================================================
    // CHARTS INITIALIZATION
    // ===================================================
    function initCharts() {
        const ctxWeather = document.getElementById('weatherChart').getContext('2d');
        weatherChart = new Chart(ctxWeather, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Temp (°C)', data: [], borderColor: '#ff4d4d', backgroundColor: 'rgba(255, 77, 77, 0.1)', fill: true, tension: 0.4 },
                    { label: 'Humidity (%)', data: [], borderColor: '#17a2b8', backgroundColor: 'rgba(23, 162, 184, 0.1)', fill: true, tension: 0.4 }
                ]
            },
            options: {
                responsive: true,
                plugins: { legend: { labels: { color: '#a0a0a5' } } },
                scales: {
                    y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a0a0a5' } },
                    x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a0a0a5' } }
                }
            }
        });

        const ctxTrend = document.getElementById('riskTrendChart').getContext('2d');
        riskTrendChart = new Chart(ctxTrend, {
            type: 'bar',
            data: {
                labels: [],
                datasets: [{ label: 'Temperature (°C)', data: [], backgroundColor: 'rgba(255,77,77,0.7)', borderColor: '#ff4d4d', borderWidth: 1, borderRadius: 4 }]
            },
            options: {
                plugins: { legend: { labels: { color: '#a0a0a5' } } },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a0a0a5' } },
                    x: { grid: { display: false }, ticks: { color: '#a0a0a5' } }
                }
            }
        });

        const ctxImportance = document.getElementById('importanceChart').getContext('2d');
        importanceChart = new Chart(ctxImportance, {
            type: 'doughnut',
            data: {
                labels: ['Temperature', 'Humidity', 'Wind', 'Rainfall', 'NDVI', 'History'],
                datasets: [{
                    data: [40, 30, 10, 5, 10, 5],
                    backgroundColor: ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#34495e'],
                    borderWidth: 2,
                    borderColor: '#222224'
                }]
            },
            options: {
                plugins: {
                    legend: { position: 'bottom', labels: { color: '#a0a0a5', padding: 12, boxWidth: 14 } }
                }
            }
        });

        initGauge();
    }

    // ===================================================
    // REFRESH DASHBOARD DATA
    // ===================================================
    async function refreshDashboard() {
        try {
            // --- Stats ---
            const statsResp = await fetch('/api/dashboard_stats');
            const stats = await statsResp.json();

            const firesEl = document.getElementById('stat-active-fires');
            const riskEl = document.getElementById('stat-risk-level');
            const alertsEl = document.getElementById('stat-alerts-sent');

            if (firesEl) animateCounter(firesEl, stats.active_hotspots);
            if (riskEl) riskEl.textContent = stats.global_risk;
            if (alertsEl) animateCounter(alertsEl, alertsSentCount);

            // Risk card border color
            const riskCard = riskEl ? riskEl.closest('.bg-card') : null;
            if (riskCard) {
                riskCard.classList.remove('border-left-danger', 'border-left-warning', 'border-left-success');
                if (stats.global_risk === 'High Risk') riskCard.classList.add('border-left-danger');
                else if (stats.global_risk === 'Medium Risk') riskCard.classList.add('border-left-warning');
                else riskCard.classList.add('border-left-success');
            }

            // Gauge
            updateGauge(stats.global_risk);

            // --- Trends ---
            const trendsResp = await fetch('/api/weather_trends');
            const history = await trendsResp.json();
            const labels = history.map(h => h.time);
            const temps = history.map(h => Math.round(h.temp));
            const hums = history.map(h => Math.round(h.hum));

            if (weatherChart) {
                weatherChart.data.labels = labels;
                weatherChart.data.datasets[0].data = temps;
                weatherChart.data.datasets[1].data = hums;
                weatherChart.update();
            }

            if (riskTrendChart) {
                riskTrendChart.data.labels = labels;
                riskTrendChart.data.datasets[0].data = temps;
                riskTrendChart.update();
            }

            // Last updated
            const now = new Date();
            const tStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
            const luEl = document.getElementById('last-updated-time');
            if (luEl) luEl.textContent = tStr;

        } catch (err) {
            console.error('Dashboard refresh failed:', err);
            addActivity('Dashboard sync error — retrying…', 'warning');
        }
    }

    // ===================================================
    // FETCH SATELLITE DATA
    // ===================================================
    document.getElementById('fetch-form').onsubmit = async (e) => {
        e.preventDefault();
        const region = document.getElementById('region').value;
        const from_date = document.getElementById('from_date').value;
        const to_date = document.getElementById('to_date').value;
        const statusDiv = document.getElementById('fetch-status');
        statusDiv.innerHTML = '<div class="text-info"><i class="fas fa-spinner fa-spin me-2"></i>Fetching satellite data…</div>';
        addActivity(`Fetching satellite data for ${region}…`, 'info');

        try {
            const resp = await fetch('/fetch_satellite_data', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ region, from_date, to_date })
            });
            const data = await resp.json();
            statusDiv.innerHTML = `<div class="text-success"><i class="fas fa-check-circle me-2"></i>Found <b>${data.firms_count}</b> hotspots in <b>${region}</b>. Dashboard updated.</div>`;
            addActivity(`${data.firms_count} hotspot(s) found in ${region}`, data.firms_count > 5 ? 'danger' : 'success');

            // Auto-populate prediction inputs
            document.getElementById('pred-temp').value = data.weather_data.temperature;
            document.getElementById('pred-humidity').value = data.weather_data.humidity;
            document.getElementById('pred-wind').value = data.weather_data.wind_speed;
            document.getElementById('pred-rain').value = data.weather_data.rainfall;
            document.getElementById('pred-ndvi').value = data.weather_data.ndvi;

            refreshDashboard();
        } catch (err) {
            statusDiv.innerHTML = `<div class="text-danger"><i class="fas fa-times-circle me-2"></i>Fetch failed: ${err}</div>`;
            addActivity('Satellite data fetch failed', 'warning');
        }
    };

    // ===================================================
    // QUICK FETCH BUTTON (on dashboard section)
    // ===================================================
    const quickFetchBtn = document.getElementById('quick-fetch-btn');
    if (quickFetchBtn) {
        quickFetchBtn.addEventListener('click', async () => {
            quickFetchBtn.disabled = true;
            quickFetchBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Fetching…';
            addActivity('Quick fetch triggered…', 'info');
            try {
                const region = document.getElementById('region') ? document.getElementById('region').value : 'Maharashtra';
                const resp = await fetch('/fetch_satellite_data', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ region, from_date: '', to_date: '' })
                });
                const data = await resp.json();
                addActivity(`Quick fetch: ${data.firms_count} hotspot(s) detected`, data.firms_count > 5 ? 'danger' : 'success');
                refreshDashboard();
            } catch (err) {
                addActivity('Quick fetch failed', 'warning');
            } finally {
                quickFetchBtn.disabled = false;
                quickFetchBtn.innerHTML = '<i class="fas fa-satellite-dish me-1"></i>Quick Fetch';
            }
        });
    }

    // ===================================================
    // RUN PREDICTION
    // ===================================================
    document.getElementById('run-prediction').onclick = async () => {
        const btn = document.getElementById('run-prediction');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Analyzing…';

        const payload = {
            temperature: parseFloat(document.getElementById('pred-temp').value),
            humidity: parseFloat(document.getElementById('pred-humidity').value),
            wind_speed: parseFloat(document.getElementById('pred-wind').value),
            rainfall: parseFloat(document.getElementById('pred-rain').value),
            ndvi: parseFloat(document.getElementById('pred-ndvi').value),
            historical_fire: parseInt(document.getElementById('pred-hist').value),
            region: document.getElementById('region') ? document.getElementById('region').value : 'Unknown'
        };

        const resultDiv = document.getElementById('prediction-result');
        const riskAlert = document.getElementById('risk-alert');
        const riskText = document.getElementById('risk-text');
        const confidenceText = document.getElementById('confidence-text');
        const smsStatusText = document.getElementById('sms-status-text');

        try {
            const resp = await fetch('/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await resp.json();

            resultDiv.classList.remove('d-none');
            riskText.textContent = data.risk_level.toUpperCase();
            confidenceText.textContent = data.confidence;
            smsStatusText.textContent = data.email_status ? '📧 ' + data.email_status : '';

            riskAlert.classList.remove('risk-low', 'risk-medium', 'risk-high');
            if (data.prediction === 0) riskAlert.classList.add('risk-low');
            else if (data.prediction === 1) riskAlert.classList.add('risk-medium');
            else riskAlert.classList.add('risk-high');

            const actType = data.prediction === 2 ? 'danger' : data.prediction === 1 ? 'warning' : 'success';
            addActivity(`Prediction: ${data.risk_level} (${data.confidence} confidence)`, actType);

            // Increment local alerts counter if email sent
            if (data.email_status) {
                alertsSentCount++;
                const alertsEl = document.getElementById('stat-alerts-sent');
                if (alertsEl) animateCounter(alertsEl, alertsSentCount);
            }

            refreshDashboard();
        } catch (err) {
            alert('Prediction failed: ' + err);
            addActivity('Prediction request failed', 'warning');
        } finally {
            btn.disabled = false;
            btn.innerHTML = 'Analyze Risk';
        }
    };

    // ===================================================
    // BOOTSTRAP & AUTO-REFRESH
    // ===================================================
    initCharts();
    refreshDashboard();
    setInterval(refreshDashboard, 30000);
});
