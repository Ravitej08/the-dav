const storageKey = "college-event-portal-events";

let currentRole = "student";

const seedEvents = [
    {
        id: 1,
        name: "CodeFest 2026",
        dept: "CSE",
        date: "2026-05-20",
        time: "10:00",
        venue: "Innovation Lab",
        category: "Technical",
        mode: "Team",
        maxTeamSize: 4,
        status: "upcoming",
        participants: 180,
        internal: 142,
        external: 38
    },
    {
        id: 2,
        name: "Cultural Night",
        dept: "Cultural",
        date: "2026-04-12",
        time: "18:00",
        venue: "Open Auditorium",
        category: "Cultural",
        mode: "Team",
        maxTeamSize: 8,
        status: "happened",
        participants: 320,
        internal: 260,
        external: 60
    },
    {
        id: 3,
        name: "Robo Sprint",
        dept: "ECE",
        date: "2026-06-08",
        time: "11:30",
        venue: "Robotics Bay",
        category: "Technical",
        mode: "Team",
        maxTeamSize: 3,
        status: "upcoming",
        participants: 96,
        internal: 70,
        external: 26
    },
    {
        id: 4,
        name: "Startup Pitch Arena",
        dept: "MBA",
        date: "2026-03-18",
        time: "14:00",
        venue: "Conference Hall",
        category: "Management",
        mode: "Team",
        maxTeamSize: 5,
        status: "happened",
        participants: 124,
        internal: 84,
        external: 40
    }
];

function getEvents() {
    const stored = localStorage.getItem(storageKey);
    if (!stored) {
        localStorage.setItem(storageKey, JSON.stringify(seedEvents));
        return [...seedEvents];
    }

    try {
        return JSON.parse(stored);
    } catch {
        localStorage.setItem(storageKey, JSON.stringify(seedEvents));
        return [...seedEvents];
    }
}

function saveEvents(events) {
    localStorage.setItem(storageKey, JSON.stringify(events));
}

function updateClock() {
    const clock = document.getElementById("clock");
    if (!clock) return;
    clock.textContent = new Date().toLocaleString();
}

function formatDate(dateString) {
    return new Date(`${dateString}T00:00:00`).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function deriveStatus(dateString) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const eventDate = new Date(`${dateString}T00:00:00`);
    return eventDate >= today ? "upcoming" : "happened";
}

async function requestJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
    }
    return response.json();
}

async function loadEventsFromApi() {
    try {
        const events = await requestJson("/api/events");
        if (Array.isArray(events)) {
            saveEvents(events.map(event => ({ ...event, status: deriveStatus(event.date) })));
        }
    } catch {
        // Local storage keeps the demo useful without Supabase credentials.
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    updateClock();
    setInterval(updateClock, 1000);

    document.querySelectorAll(".role-card").forEach(card => {
        card.addEventListener("click", () => {
            document.querySelectorAll(".role-card").forEach(item => item.classList.remove("active"));
            card.classList.add("active");
            currentRole = card.dataset.role;
            document.getElementById("loginBtn").textContent = `Continue as ${card.textContent.trim()}`;
        });
    });

    document.getElementById("loginForm")?.addEventListener("submit", event => {
        event.preventDefault();
        const rollNo = document.getElementById("rollNo").value.trim();
        const password = document.getElementById("password").value;

        if (rollNo && password === rollNo.slice(-4)) {
            localStorage.setItem("role", currentRole);
            window.location.href = `${currentRole}.html`;
            return;
        }

        alert("Invalid credentials. Use the last 4 characters of the roll number as password.");
    });

    document.querySelectorAll(".logout").forEach(button => {
        button.addEventListener("click", () => {
            localStorage.removeItem("role");
            window.location.href = "index.html";
        });
    });

    document.querySelectorAll(".upload-btn").forEach(button => {
        button.addEventListener("click", () => {
            const input = document.getElementById(button.dataset.upload);
            const fileName = input?.files?.[0]?.name;
            alert(fileName ? `${fileName} selected for upload.` : "Choose a CSV or XLSX file first.");
        });
    });

    await loadEventsFromApi();
    initStudentDesk();
    initCoordinator();
    initAdminDashboard();
});

function initStudentDesk() {
    if (!document.getElementById("eventsGrid")) return;

    document.querySelectorAll(".tab-btn").forEach(button => {
        button.addEventListener("click", () => {
            document.querySelectorAll(".tab-btn").forEach(item => item.classList.remove("active"));
            button.classList.add("active");
            loadStudentEvents(button.dataset.tab);
        });
    });

    loadStudentEvents("all");
}

function loadStudentEvents(filter) {
    const grid = document.getElementById("eventsGrid");
    const events = getEvents().map(event => ({ ...event, status: deriveStatus(event.date) }));
    const filteredEvents = filter === "all" ? events : events.filter(event => event.status === filter);

    grid.innerHTML = filteredEvents.map(event => `
        <article class="event-card ${event.status}">
            <div>
                <h3>${event.name}</h3>
                <p>${event.category} event by ${event.dept}</p>
            </div>
            <div class="event-meta">
                <span class="pill">${event.mode}</span>
                <span class="pill">${event.venue}</span>
            </div>
            <p><strong>Date:</strong> ${formatDate(event.date)} at ${event.time || "TBA"}</p>
            <p><strong>Team size:</strong> Up to ${event.maxTeamSize || 1}</p>
            <span class="event-status ${event.status}">${event.status}</span>
        </article>
    `).join("") || `<p class="form-note">No ${filter} events found.</p>`;
}

function initCoordinator() {
    const form = document.getElementById("createEventForm");
    if (!form) return;

    renderPublishedEvents();

    form.addEventListener("submit", async event => {
        event.preventDefault();
        const formData = new FormData(form);
        const newEvent = {
            id: Date.now(),
            name: formData.get("name").trim(),
            dept: formData.get("dept").trim(),
            date: formData.get("date"),
            time: formData.get("time"),
            venue: formData.get("venue").trim(),
            category: formData.get("category"),
            mode: formData.get("mode"),
            maxTeamSize: Number(formData.get("maxTeamSize")) || 1,
            participants: 0,
            internal: 0,
            external: 0
        };
        newEvent.status = deriveStatus(newEvent.date);

        const events = getEvents();
        events.unshift(newEvent);
        saveEvents(events);

        try {
            await requestJson("/api/events/create", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newEvent)
            });
        } catch {
            // Supabase is optional for the local demo, so the frontend still saves locally.
        }

        form.reset();
        document.getElementById("createEventMessage").textContent = "Event created and published.";
        renderPublishedEvents();
    });
}

function renderPublishedEvents() {
    const container = document.getElementById("publishedEvents");
    if (!container) return;

    const events = getEvents().map(event => ({ ...event, status: deriveStatus(event.date) }));
    container.innerHTML = events.map(event => `
        <div class="published-item">
            <div>
                <strong>${event.name}</strong>
                <p class="form-note">${event.dept} - ${formatDate(event.date)} - ${event.venue}</p>
            </div>
            <span class="event-status ${event.status}">${event.status}</span>
        </div>
    `).join("");
}

function initAdminDashboard() {
    if (!document.getElementById("deptChart")) return;

    const events = getEvents().map(event => ({ ...event, status: deriveStatus(event.date) }));
    const totals = events.reduce((acc, event) => {
        acc.participants += Number(event.participants || 0);
        acc.internal += Number(event.internal || 0);
        acc.external += Number(event.external || 0);
        if (event.status === "upcoming") acc.upcoming += 1;
        acc.departments[event.dept] = (acc.departments[event.dept] || 0) + 1;
        const month = new Date(`${event.date}T00:00:00`).toLocaleString(undefined, { month: "short" });
        acc.months[month] = (acc.months[month] || 0) + 1;
        return acc;
    }, { participants: 0, internal: 0, external: 0, upcoming: 0, departments: {}, months: {} });

    const internalRatio = totals.participants ? Math.round((totals.internal / totals.participants) * 100) : 0;
    setKpi("totalEvents", events.length);
    setKpi("totalParticipants", totals.participants.toLocaleString());
    setKpi("upcomingEvents", totals.upcoming);
    setKpi("internalRatio", `${internalRatio}%`);

    drawBarChart("deptChart", Object.keys(totals.departments), Object.values(totals.departments), varColor("--green"));
    drawDoughnutChart("participantChart", ["Internal", "External"], [totals.internal, totals.external], [varColor("--green"), varColor("--blue")]);
    drawBarChart("trendChart", Object.keys(totals.months), Object.values(totals.months), varColor("--amber"));
    renderLeaderboard();
}

function setKpi(name, value) {
    const element = document.querySelector(`[data-kpi="${name}"]`);
    if (element) element.textContent = value;
}

function varColor(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function drawBarChart(canvasId, labels, values, color) {
    const canvas = document.getElementById(canvasId);
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const max = Math.max(...values, 1);
    const padding = 42;
    const barWidth = (width - padding * 2) / Math.max(labels.length, 1) - 18;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#a8b3bf";
    ctx.font = "14px Segoe UI";

    labels.forEach((label, index) => {
        const x = padding + index * (barWidth + 18);
        const barHeight = (values[index] / max) * (height - padding * 2);
        const y = height - padding - barHeight;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, Math.max(barWidth, 24), barHeight);
        ctx.fillStyle = "#f7fafc";
        ctx.fillText(String(values[index]), x, y - 8);
        ctx.fillStyle = "#a8b3bf";
        ctx.fillText(label, x, height - 14);
    });
}

function drawDoughnutChart(canvasId, labels, values, colors) {
    const canvas = document.getElementById(canvasId);
    const ctx = canvas.getContext("2d");
    const total = values.reduce((sum, value) => sum + value, 0) || 1;
    let start = -Math.PI / 2;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    values.forEach((value, index) => {
        const angle = (value / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(170, 150);
        ctx.arc(170, 150, 105, start, start + angle);
        ctx.closePath();
        ctx.fillStyle = colors[index];
        ctx.fill();
        start += angle;
    });

    ctx.beginPath();
    ctx.arc(170, 150, 58, 0, Math.PI * 2);
    ctx.fillStyle = "#192028";
    ctx.fill();

    ctx.font = "14px Segoe UI";
    labels.forEach((label, index) => {
        ctx.fillStyle = colors[index];
        ctx.fillRect(330, 112 + index * 34, 14, 14);
        ctx.fillStyle = "#f7fafc";
        ctx.fillText(`${label}: ${values[index]}`, 352, 124 + index * 34);
    });
}

function renderLeaderboard() {
    const rows = [
        ["1", "Byte Brigade", "CodeFest 2026", "Team", "96", "Gold"],
        ["2", "Circuit Crafters", "Robo Sprint", "Team", "91", "Silver"],
        ["3", "Solo Spark", "Startup Pitch Arena", "Solo", "88", "Bronze"],
        ["4", "Rhythm Crew", "Cultural Night", "Team", "84", "Finalist"]
    ];

    const body = document.querySelector("#leaderboard tbody");
    body.innerHTML = rows.map(row => `
        <tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>
    `).join("");
}
