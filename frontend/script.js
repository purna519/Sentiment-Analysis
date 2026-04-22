document.addEventListener("DOMContentLoaded", () => {
    lucide.createIcons();
    initScrollReveal();
    updateAuthUI();
});

// AUTH UI SYSTEM
function updateAuthUI() {
    const token = localStorage.getItem('auth_token');
    const username = localStorage.getItem('username');
    const navAuth = document.getElementById('navAuthLinks');
    const userText = document.getElementById('userNameText');

    if (token) {
        if (navAuth) {
            navAuth.innerHTML = `<a href="dashboard.html" class="nav-btn"><i data-lucide="layout-dashboard"></i> Dashboard</a>
                                <button class="nav-btn" onclick="handleLogout()"><i data-lucide="log-out"></i> LOGOUT</button>`;
            lucide.createIcons();
        }
        if (userText) userText.innerText = username.toUpperCase();
    }
}

function handleLogout() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('username');
    window.location.href = 'index.html';
}

// SCROLL REVEAL LOGIC (For Landing Page)
function initScrollReveal() {
    const observerOptions = {
        threshold: 0.1,
        rootMargin: "0px 0px -50px 0px"
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
            }
        });
    }, observerOptions);

    const revealElements = document.querySelectorAll('.reveal-fade, .reveal-up, .reveal-left, .reveal-right, .reveal-zoom');
    revealElements.forEach(el => observer.observe(el));
}

// Global Chart Instances
let chartDistribution = null;
let chartTrend = null;
let chartVolume = null;

async function uploadFile() {
  const fileInput = document.getElementById("fileInput");
  const file = fileInput.files[0];
  const status = document.getElementById("status");
  const analyzeBtn = document.getElementById("analyzeBtn");

  if (!file) {
    alert("Please select a file to proceed.");
    return;
  }

  // Dashboard Progress State
  status.innerText = "AUTHENTICATING ENCRYPTED DATA...";
  analyzeBtn.disabled = true;
  analyzeBtn.innerHTML = `<i data-lucide="loader-2" class="animate-spin" style="width: 14px;"></i> PROCESSING...`;
  lucide.createIcons();

  const formData = new FormData();
  formData.append("file", file);

  // Note: Ensure the backend is running at this URL
  let url = "http://127.0.0.1:8000/";
  if (file.name.endsWith(".csv")) {
    url += "upload-csv";
  } else if (file.name.endsWith(".pdf")) {
    url += "upload-pdf";
  } else {
    alert("Error: Only CSV or PDF supports current encryption.");
    resetUI();
    return;
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
        throw new Error(`Cloud Protocol Error: ${response.status}`);
    }

    const data = await response.json();

    status.innerText = "ANALYSIS SYNCHRONIZED";
    analyzeBtn.disabled = false;
    analyzeBtn.innerHTML = `<i data-lucide="zap"></i> RE-RUN ANALYSIS`;
    lucide.createIcons();
    
    // Update Global Analytics
    updateDashboard(data);

  } catch (error) {
    console.error("Dashboard error:", error);
    status.innerText = "PROTOCOL ERROR: " + error.message;
    resetUI();
  }
}

function resetUI() {
    const analyzeBtn = document.getElementById("analyzeBtn");
    if (analyzeBtn) {
        analyzeBtn.disabled = false;
        analyzeBtn.innerHTML = `<i data-lucide="zap"></i> EXECUTE ANALYSIS`;
        lucide.createIcons();
    }
}

function updateDashboard(data) {
    // 1. Populate Live Feed
    populateLiveFeed(data);

    // 2. Populate Detailed Table
    populateDetailedTable(data);

    // 3. Update Charts
    updateDistributionChart(data);
    updateTrendChart(data);
    updateVolumeChart(data);
}

function populateLiveFeed(data) {
    const feed = document.getElementById("liveFeed");
    if (!feed) return;
    feed.innerHTML = ""; // Clear placeholder

    const fragment = document.createDocumentFragment();
    data.slice(0, 50).forEach((item, index) => {
        const div = document.createElement("div");
        div.className = `feed-item ${item.sentiment.toUpperCase()}`;
        div.style.animationDelay = `${index * 0.05}s`;
        
        div.innerHTML = `
            <div class="feed-text">${item.comment.substring(0, 80)}${item.comment.length > 80 ? '...' : ''}</div>
            <div class="feed-meta">
                <span>Entry #${item.id}</span>
                <span class="feed-badge">${item.sentiment}</span>
            </div>
        `;
        fragment.appendChild(div);
    });
    feed.appendChild(fragment);
}

function populateDetailedTable(data) {
    const tableBody = document.getElementById("tableBody");
    const placeholder = document.getElementById("tablePlaceholder");
    if (!tableBody) return;

    if (placeholder) placeholder.style.display = 'none';
    tableBody.innerHTML = "";

    const fragment = document.createDocumentFragment();
    
    data.forEach(item => {
        const tr = document.createElement("tr");
        const sentimentClass = `pill-${item.sentiment.toLowerCase()}`;
        
        tr.innerHTML = `
            <td style="font-family: monospace; color: var(--royal-gold);">#${item.id}</td>
            <td style="color: var(--text-primary);">${item.comment}</td>
            <td><span class="sentiment-pill ${sentimentClass}">${item.sentiment.toUpperCase()}</span></td>
        `;
        fragment.appendChild(tr);
    });
    
    tableBody.appendChild(fragment);
}

const ROYAL_PALETTE = {
    HAPPY: '#f2d9a6',   // Royal Gold
    NEUTRAL: '#2c3e50', // Deep Navy
    ANGRY: '#8b0000',   // Dark Ruby
    BORDER: 'rgba(197, 160, 89, 0.1)'
};

// 1. DISTRIBUTION CHART (Doughnut)
function updateDistributionChart(data) {
    let counts = { Happy: 0, Neutral: 0, Angry: 0 };
    data.forEach(row => { if (counts[row.sentiment] !== undefined) counts[row.sentiment]++; });

    const dominant = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);
    const dominantValue = document.getElementById("dominantSentimentValue");
    const chartCenterLabel = document.getElementById("chartCenterLabel");
    
    if (dominantValue && chartCenterLabel) {
        dominantValue.innerText = dominant.toUpperCase();
        chartCenterLabel.style.display = "block";
        dominantValue.style.color = ROYAL_PALETTE[dominant.toUpperCase()];
    }

    const canvas = document.getElementById("chartDoughnut");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (chartDistribution) chartDistribution.destroy();

    chartDistribution = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ["HAPPY", "NEUTRAL", "ANGRY"],
            datasets: [{
                data: [counts.Happy, counts.Neutral, counts.Angry],
                backgroundColor: [ROYAL_PALETTE.HAPPY, ROYAL_PALETTE.NEUTRAL, ROYAL_PALETTE.ANGRY],
                borderColor: ROYAL_PALETTE.BORDER,
                borderWidth: 2,
                borderRadius: 4,
                spacing: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '84%', // A bit larger hole for a more premium look
            plugins: { legend: { display: false } },
            animation: { duration: 2500, easing: 'easeOutQuart' }
        }
    });
}

// 2. TREND CHART (Line)
function updateTrendChart(data) {
    const canvas = document.getElementById("chartTrend");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (chartTrend) chartTrend.destroy();

    const sentimentMap = { 'Happy': 1, 'Neutral': 0, 'Angry': -1 };
    const step = Math.max(1, Math.floor(data.length / 24));
    const trendData = data.filter((_, i) => i % step === 0).map(item => sentimentMap[item.sentiment]);
    const labels = trendData.map((_, i) => `T${i+1}`);

    chartTrend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'SENTIMENT VELOCITY',
                data: trendData,
                borderColor: ROYAL_PALETTE.HAPPY,
                backgroundColor: 'rgba(197, 160, 89, 0.05)',
                borderWidth: 2,
                tension: 0.45,
                fill: true,
                pointRadius: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { display: false, min: -1.8, max: 1.8 },
                x: { display: false }
            },
            animation: { duration: 3000, easing: 'easeOutExpo' }
        }
    });
}

// 3. VOLUME CHART (Bar)
function updateVolumeChart(data) {
    const canvas = document.getElementById("chartBar");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (chartVolume) chartVolume.destroy();

    let counts = { Happy: 0, Neutral: 0, Angry: 0 };
    data.forEach(row => { if (counts[row.sentiment] !== undefined) counts[row.sentiment]++; });

    chartVolume = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ["HAPPY", "NEUTRAL", "ANGRY"],
            datasets: [{
                data: [counts.Happy, counts.Neutral, counts.Angry],
                backgroundColor: [ROYAL_PALETTE.HAPPY, ROYAL_PALETTE.NEUTRAL, ROYAL_PALETTE.ANGRY],
                borderWidth: 0,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { display: true, grid: { color: 'rgba(255,255,255,0.03)' }, border: { display: false }, ticks: { color: '#64748b', font: { size: 9 } } },
                x: { display: true, grid: { display: false }, border: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } }
            },
            animation: { duration: 2000, easing: 'easeOutBack' }
        }
    });
}

// File label update logic
const fileInput = document.getElementById('fileInput');
if (fileInput) {
    fileInput.addEventListener('change', function(e) {
        const fileName = e.target.files[0]?.name || "SELECT ARCHIVE • CSV / PDF";
        const labelText = document.querySelector('#fileLabel .text');
        if (labelText) labelText.innerText = fileName.toUpperCase();
    });
}
