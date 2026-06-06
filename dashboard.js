// dashboard.js  –  Dashboard sahifasi logikasi

const token = localStorage.getItem("mrms_token");
const user  = JSON.parse(localStorage.getItem("mrms_user") || "null");

// Auth tekshiruv
if(!token || !user){
    window.location.href = "index.html";
}

// Sarlavha to'ldirish
const h = new Date().getHours();
const greeting = h < 12 ? "Xayrli tong" : h < 17 ? "Xayrli kun" : "Xayrli kech";
document.getElementById("greeting").textContent = greeting + ", " + user.name + "!";
document.getElementById("user-badge").textContent = user.name;

const roleMap = { admin:"Administrator", clinician:"Klinikchi", receptionist:"Qabulxona xodimi" };
document.getElementById("role-info").textContent = roleMap[user.role] || user.role;

// Chiqish
function logout(){
    fetch("/api/logout", {
        method : "POST",
        headers: { "x-token": token }
    }).finally(() => {
        localStorage.clear();
        window.location.href = "index.html";
    });
}

// Statistika yuklash
async function loadStats(){
    try {
        const res = await fetch("/api/stats", {
            headers: { "x-token": token }
        });

        if(!res.ok){
            localStorage.removeItem("mrms_token");
            localStorage.removeItem("mrms_user");
            window.location.href = "index.html";
            return;
        }

        const data = await res.json();

        document.getElementById("cnt-doctors").textContent  = data.doctorCount;
        document.getElementById("cnt-patients").textContent = data.patientCount;
        document.getElementById("cnt-diseases").textContent = data.diseaseCount;
        document.getElementById("cnt-risk").textContent     = data.highRisk;

        const tbody = document.getElementById("recent-tbody");

        if(!data.recentPatients?.length){
            tbody.innerHTML = '<tr><td colspan="5">Hali bemor yo\'q</td></tr>';
            return;
        }

        tbody.innerHTML = data.recentPatients.map(p => `
            <tr>
              <td>${p.name}</td>
              <td>${p.age}</td>
              <td>${p.gender || "—"}</td>
              <td>${p.aiRisk}</td>
              <td>${p.createdAt || "—"}</td>
            </tr>
        `).join("");

    } catch(e){
        console.error(e);
    }
}