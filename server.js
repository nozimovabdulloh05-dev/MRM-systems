// =====================================================
//  server.js  –  MRMS Backend (Node.js + Express)
//  Render.com ga deploy qilish uchun tayyor
// =====================================================

const express = require("express");
const fs      = require("fs");
const path    = require("path");
const crypto  = require("crypto");

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(__dirname));  // HTML, CSS, JS fayllarni xizmat qiladi

// ── JSON fayl yordamchilari ──────────────────────────
function readData(file) {
    try {
        const fullPath = path.join(__dirname, "data", file);
        if (!fs.existsSync(fullPath)) return [];
        return JSON.parse(fs.readFileSync(fullPath, "utf8"));
    } catch (e) {
        return [];
    }
}

function writeData(file, data) {
    const fullPath = path.join(__dirname, "data", file);
    fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), "utf8");
}

function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ── Foydalanuvchilar ─────────────────────────────────
const USERS = [
    { id: "u1", username: "admin",         password: "admin123",   role: "admin",         name: "Dr. Muhammadsobir Turdaliyev" },
    { id: "u2", username: "clinician",     password: "clinic123",  role: "clinician",     name: "Dr. Aziza Rahimova"           },
    { id: "u3", username: "receptionist",  password: "recep123",   role: "receptionist",  name: "Barno Xolmatova"              }
];

// Oddiy sessiya tizimi (xotirada saqlanadi)
const sessions = {};

function authenticate(req, res, next) {
    const token = req.headers["x-token"] || req.query.token;
    if (!token || !sessions[token]) {
        return res.status(401).json({ error: "Tizimga kirish talab etiladi" });
    }
    req.user = sessions[token];
    next();
}

function adminOnly(req, res, next) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ error: "Faqat administrator uchun" });
    }
    next();
}

// ═══════════════════════════════════════════════════
//  AUTH API
// ═══════════════════════════════════════════════════

// POST /api/login
app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = USERS.find(u => u.username === username && u.password === password);
    if (!user) {
        return res.status(401).json({ success: false, error: "Login yoki parol noto'g'ri" });
    }
    const token = genId() + genId();
    sessions[token] = { id: user.id, username: user.username, role: user.role, name: user.name };
    res.json({ success: true, token, user: sessions[token] });
});

// POST /api/logout
app.post("/api/logout", authenticate, (req, res) => {
    const token = req.headers["x-token"];
    delete sessions[token];
    res.json({ success: true });
});

// GET /api/me
app.get("/api/me", authenticate, (req, res) => {
    res.json(req.user);
});

// ═══════════════════════════════════════════════════
//  DOCTORS API  (Faqat admin boshqara oladi)
// ═══════════════════════════════════════════════════

// GET /api/doctors
app.get("/api/doctors", authenticate, (req, res) => {
    let doctors = readData("doctors.json");
    const { search } = req.query;
    if (search) {
        const s = search.toLowerCase();
        doctors = doctors.filter(d =>
            d.name.toLowerCase().includes(s) ||
            d.speciality.toLowerCase().includes(s) ||
            (d.department || "").toLowerCase().includes(s)
        );
    }
    // Har bir shifokorga bemor soni qo'shish
    const patients = readData("patients.json");
    doctors = doctors.map(d => ({
        ...d,
        patientCount: patients.filter(p => p.doctorId === d.id).length
    }));
    res.json(doctors);
});

// GET /api/doctors/:id
app.get("/api/doctors/:id", authenticate, (req, res) => {
    const doctors  = readData("doctors.json");
    const patients = readData("patients.json");
    const doctor   = doctors.find(d => d.id === req.params.id);
    if (!doctor) return res.status(404).json({ error: "Shifokor topilmadi" });
    doctor.patients = patients.filter(p => p.doctorId === doctor.id);
    res.json(doctor);
});

// POST /api/doctors
app.post("/api/doctors", authenticate, adminOnly, (req, res) => {
    const { name, speciality, department, phone, email } = req.body;
    if (!name || !speciality || !department) {
        return res.status(400).json({ error: "Ism, mutaxassislik va bo'lim majburiy" });
    }
    const doctors = readData("doctors.json");
    const newDoc  = { id: genId(), name, speciality, department, phone: phone||"", email: email||"", createdAt: new Date().toISOString().split("T")[0] };
    doctors.push(newDoc);
    writeData("doctors.json", doctors);
    res.status(201).json(newDoc);
});

// PUT /api/doctors/:id
app.put("/api/doctors/:id", authenticate, adminOnly, (req, res) => {
    let doctors = readData("doctors.json");
    const idx   = doctors.findIndex(d => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Shifokor topilmadi" });
    doctors[idx] = { ...doctors[idx], ...req.body, id: doctors[idx].id };
    writeData("doctors.json", doctors);
    res.json(doctors[idx]);
});

// DELETE /api/doctors/:id
app.delete("/api/doctors/:id", authenticate, adminOnly, (req, res) => {
    let doctors  = readData("doctors.json");
    const idx    = doctors.findIndex(d => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Shifokor topilmadi" });
    // Bog'liq bemorlar bormi?
    const patients = readData("patients.json");
    if (patients.some(p => p.doctorId === req.params.id)) {
        return res.status(400).json({ error: "Bu shifokorga biriktirilgan bemorlar bor. Avval bemorlarni o'tkazing." });
    }
    doctors.splice(idx, 1);
    writeData("doctors.json", doctors);
    res.json({ success: true });
});

// ═══════════════════════════════════════════════════
//  PATIENTS API
//  Admin: to'liq   | Clinician: ko'rish+yangilash
//  Receptionist: qo'shish+ko'rish
// ═══════════════════════════════════════════════════

// GET /api/patients
app.get("/api/patients", authenticate, (req, res) => {
    let patients = readData("patients.json");
    const doctors = readData("doctors.json");
    const { search, doctorId } = req.query;
    if (search) {
        const s = search.toLowerCase();
        patients = patients.filter(p =>
            p.name.toLowerCase().includes(s) ||
            (p.phone || "").includes(s)
        );
    }
    if (doctorId) patients = patients.filter(p => p.doctorId === doctorId);

    // AI Risk va shifokor nomi qo'shish
    patients = patients.map(p => {
        const doc = doctors.find(d => d.id === p.doctorId);
        return {
            ...p,
            doctorName: doc ? doc.name : "Tayinlanmagan",
            aiRisk    : aiRisk(p)
        };
    });
    res.json(patients);
});

// GET /api/patients/:id  (to'liq profil)
app.get("/api/patients/:id", authenticate, (req, res) => {
    const patients  = readData("patients.json");
    const doctors   = readData("doctors.json");
    const diseases  = readData("diseases.json");
    const patient   = patients.find(p => p.id === req.params.id);
    if (!patient) return res.status(404).json({ error: "Bemor topilmadi" });

    const doctor    = doctors.find(d => d.id === patient.doctorId) || null;
    const illnesses = diseases.filter(d => d.patientId === patient.id);
    res.json({ ...patient, doctor, illnesses, aiRisk: aiRisk(patient) });
});

// POST /api/patients
app.post("/api/patients", authenticate, (req, res) => {
    if (req.user.role === "clinician") {
        return res.status(403).json({ error: "Klinikchi yangi bemor qo'sha olmaydi" });
    }
    const { name, age, gender, phone, address, doctorId, bloodType } = req.body;
    if (!name || !age || !doctorId) {
        return res.status(400).json({ error: "Ism, yosh va shifokor majburiy" });
    }
    const doctors = readData("doctors.json");
    if (!doctors.find(d => d.id === doctorId)) {
        return res.status(400).json({ error: "Shifokor topilmadi" });
    }
    const patients  = readData("patients.json");
    const newPatient = {
        id: genId(), name, age: Number(age),
        gender: gender||"", phone: phone||"",
        address: address||"", doctorId,
        bloodType: bloodType||"",
        createdAt: new Date().toISOString().split("T")[0]
    };
    patients.push(newPatient);
    writeData("patients.json", patients);
    res.status(201).json(newPatient);
});

// PUT /api/patients/:id
app.put("/api/patients/:id", authenticate, (req, res) => {
    if (req.user.role === "receptionist") {
        return res.status(403).json({ error: "Qabulxona xodimi bemorni tahrirlaya olmaydi" });
    }
    let patients = readData("patients.json");
    const idx    = patients.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Bemor topilmadi" });
    patients[idx] = { ...patients[idx], ...req.body, id: patients[idx].id };
    writeData("patients.json", patients);
    res.json({ ...patients[idx], aiRisk: aiRisk(patients[idx]) });
});

// DELETE /api/patients/:id
app.delete("/api/patients/:id", authenticate, adminOnly, (req, res) => {
    let patients = readData("patients.json");
    const idx    = patients.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Bemor topilmadi" });
    const patId  = patients[idx].id;
    patients.splice(idx, 1);
    writeData("patients.json", patients);
    // Bog'liq kasalliklarni ham o'chirish
    let diseases = readData("diseases.json");
    diseases     = diseases.filter(d => d.patientId !== patId);
    writeData("diseases.json", diseases);
    res.json({ success: true });
});

// ═══════════════════════════════════════════════════
//  DISEASES / DIAGNOSIS API
//  Admin + Clinician: to'liq  | Receptionist: yo'q
// ═══════════════════════════════════════════════════

// GET /api/diseases
app.get("/api/diseases", authenticate, (req, res) => {
    let diseases  = readData("diseases.json");
    const patients= readData("patients.json");
    const { search, severity, patientId } = req.query;
    if (search) {
        const s = search.toLowerCase();
        diseases = diseases.filter(d =>
            d.icdCode.toLowerCase().includes(s) ||
            d.name.toLowerCase().includes(s)
        );
    }
    if (severity)  diseases = diseases.filter(d => d.severity === severity);
    if (patientId) diseases = diseases.filter(d => d.patientId === patientId);

    diseases = diseases.map(d => {
        const pat = patients.find(p => p.id === d.patientId);
        return { ...d, patientName: pat ? pat.name : "Noma'lum" };
    });
    res.json(diseases);
});

// GET /api/diseases/:id
app.get("/api/diseases/:id", authenticate, (req, res) => {
    const diseases = readData("diseases.json");
    const d = diseases.find(x => x.id === req.params.id);
    if (!d) return res.status(404).json({ error: "Tashxis topilmadi" });
    res.json(d);
});

// POST /api/diseases
app.post("/api/diseases", authenticate, (req, res) => {
    if (req.user.role === "receptionist") {
        return res.status(403).json({ error: "Qabulxona xodimi tashxis qo'sha olmaydi" });
    }
    const { icdCode, name, severity, patientId, notes } = req.body;
    if (!icdCode || !name || !severity || !patientId) {
        return res.status(400).json({ error: "ICD kodi, nomi, og'irlik va bemor majburiy" });
    }
    const patients = readData("patients.json");
    if (!patients.find(p => p.id === patientId)) {
        return res.status(400).json({ error: "Bemor topilmadi" });
    }
    const diseases  = readData("diseases.json");
    const newDisease = {
        id: genId(), icdCode: icdCode.toUpperCase(),
        name, severity, patientId,
        notes: notes || "",
        diagnosedAt: new Date().toISOString().split("T")[0]
    };
    diseases.push(newDisease);
    writeData("diseases.json", diseases);
    res.status(201).json(newDisease);
});

// PUT /api/diseases/:id
app.put("/api/diseases/:id", authenticate, (req, res) => {
    if (req.user.role === "receptionist") {
        return res.status(403).json({ error: "Qabulxona xodimi tashxisni tahrirlaya olmaydi" });
    }
    let diseases = readData("diseases.json");
    const idx    = diseases.findIndex(d => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Tashxis topilmadi" });
    diseases[idx] = { ...diseases[idx], ...req.body, id: diseases[idx].id };
    writeData("diseases.json", diseases);
    res.json(diseases[idx]);
});

// DELETE /api/diseases/:id
app.delete("/api/diseases/:id", authenticate, (req, res) => {
    if (req.user.role === "receptionist") {
        return res.status(403).json({ error: "Qabulxona xodimi tashxisni o'chira olmaydi" });
    }
    let diseases = readData("diseases.json");
    const idx    = diseases.findIndex(d => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Tashxis topilmadi" });
    diseases.splice(idx, 1);
    writeData("diseases.json", diseases);
    res.json({ success: true });
});

// ═══════════════════════════════════════════════════
//  DASHBOARD STATS API
// ═══════════════════════════════════════════════════
app.get("/api/stats", authenticate, (req, res) => {
    const doctors  = readData("doctors.json");
    const patients = readData("patients.json");
    const diseases = readData("diseases.json");
    res.json({
        doctorCount  : doctors.length,
        patientCount : patients.length,
        diseaseCount : diseases.length,
        highRisk     : patients.filter(p => aiRisk(p) === "High").length,
        recentPatients: [...patients]
            .sort((a,b) => b.createdAt?.localeCompare(a.createdAt||""))
            .slice(0,5)
            .map(p => ({ ...p, aiRisk: aiRisk(p) }))
    });
});

// ═══════════════════════════════════════════════════
//  AI Risk Prediction (oddiy qoida asosida)
// ═══════════════════════════════════════════════════
function aiRisk(patient) {
    const age = Number(patient.age) || 0;
    if (age > 65)         return "High";
    if (age >= 45)        return "Medium";
    return "Low";
}



// ── Boshlash ──────────────────────────────────────────
app.listen(PORT, () => {
    console.log("=".repeat(50));
    console.log("  MRMS Server ishga tushdi: http://localhost:" + PORT);
    console.log("  Login: admin/admin123 | clinician/clinic123");
    console.log("         receptionist/recep123");
    console.log("=".repeat(50));
});

module.exports = app;