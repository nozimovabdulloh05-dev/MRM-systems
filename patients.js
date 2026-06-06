// patients.js  –  Bemorlar sahifasi logikasi

const token = localStorage.getItem("mrms_token");
const user  = JSON.parse(localStorage.getItem("mrms_user") || "null");
if(!token || !user){ window.location.href = "index.html"; }

document.getElementById("user-badge").textContent = user.name;

const isAdmin       = user.role === "admin";
const isClinician   = user.role === "clinician";
const isReceptionist= user.role === "receptionist";

let editingId  = null;
let allPatients= [];
let allDoctors = [];

function logout(){
    fetch("/api/logout",{method:"POST",headers:{"x-token":token}})
    .finally(()=>{ localStorage.clear(); window.location.href="index.html"; });
}

// Huquqqa qarab formani ko'rsatish
if(isAdmin || isReceptionist){
    document.getElementById("form-section").style.display="block";
}

const riskBadge = r =>
    r==="High"   ? '<span class="badge badge-high">⚠️ Yuqori</span>'  :
    r==="Medium" ? '<span class="badge badge-medium">🟡 O\'rta</span>' :
                   '<span class="badge badge-low">✅ Past</span>';

// ── Shifokorlarni yuklash (forma uchun) ──────────────
async function loadDoctors(){
    try {
        const res = await fetch("/api/doctors",{ headers:{"x-token":token} });
        allDoctors= await res.json();
        const opts= '<option value="">Shifokor tanlang *</option>' +
            allDoctors.map(d=>`<option value="${d.id}">${d.name} — ${d.speciality}</option>`).join("");
        document.getElementById("p-doctorId").innerHTML      = opts;
        document.getElementById("e-doctorId").innerHTML      = opts;
        document.getElementById("filter-doctor").innerHTML   =
            '<option value="">Barcha shifokorlar</option>' +
            allDoctors.map(d=>`<option value="${d.id}">${d.name}</option>`).join("");
    } catch(e){ console.error(e); }
}

// ── Bemorlarni yuklash ────────────────────────────────
async function loadPatients(){
    const search   = document.getElementById("search").value;
    const doctorId = document.getElementById("filter-doctor").value;
    const tbody    = document.getElementById("patient-tbody");
    tbody.innerHTML = '<tr><td colspan="7" class="loading">Yuklanmoqda...</td></tr>';
    try {
        let url = "/api/patients?search="+encodeURIComponent(search);
        if(doctorId) url += "&doctorId="+doctorId;
        const res = await fetch(url, { headers:{"x-token":token} });
        if(res.status===401){ window.location.href="index.html"; return; }
        allPatients = await res.json();
        render(allPatients);
    } catch(e){
        tbody.innerHTML=`<tr><td colspan="7" style="color:red;padding:20px">Xatolik: ${e.message}</td></tr>`;
    }
}

function render(list){
    const tbody = document.getElementById("patient-tbody");
    if(!list.length){
        tbody.innerHTML='<tr><td colspan="7" class="empty-state"><p>Bemor topilmadi</p></td></tr>';
        return;
    }
    tbody.innerHTML = list.map(p=>`
        <tr>
          <td>
            <strong style="cursor:pointer;color:#0b5ed7" onclick="viewProfile('${p.id}')">${p.name}</strong>
            <br><small style="color:#888">${p.phone||"—"}</small>
          </td>
          <td>${p.age}</td>
          <td>${p.gender||"—"}</td>
          <td><span class="badge badge-clinician">${p.bloodType||"—"}</span></td>
          <td style="font-size:13px">${p.doctorName}</td>
          <td>${riskBadge(p.aiRisk)}</td>
          <td>
            <div class="actions">
              <button class="btn-sm" onclick="viewProfile('${p.id}')" style="background:#17a2b8">👁</button>
              ${(isAdmin||isClinician) ? `<button class="btn-edit" onclick="openEdit('${p.id}')">✏️</button>` : ""}
              ${isAdmin ? `<button class="btn-danger" onclick="deletePatient('${p.id}','${p.name.replace(/'/g,"\\'")}')">🗑️</button>` : ""}
            </div>
          </td>
        </tr>
    `).join("");
}

// ── Qo'shish ─────────────────────────────────────────
async function savePatient(){
    const alertEl = document.getElementById("form-alert");
    const body = {
        name     : document.getElementById("p-name").value.trim(),
        age      : document.getElementById("p-age").value,
        gender   : document.getElementById("p-gender").value,
        phone    : document.getElementById("p-phone").value.trim(),
        address  : document.getElementById("p-address").value.trim(),
        bloodType: document.getElementById("p-bloodType").value,
        doctorId : document.getElementById("p-doctorId").value
    };
    if(!body.name||!body.age||!body.doctorId){
        showAlert(alertEl,"Ism, yosh va shifokor majburiy!","error"); return;
    }
    try {
        const res  = await fetch("/api/patients",{
            method:"POST",
            headers:{"Content-Type":"application/json","x-token":token},
            body:JSON.stringify(body)
        });
        const data = await res.json();
        if(!res.ok){ showAlert(alertEl,data.error,"error"); return; }
        showAlert(alertEl,"Bemor muvaffaqiyatli ro'yxatga olindi!","success");
        resetPatientForm();
        loadPatients();
    } catch(e){ showAlert(alertEl,"Xatolik: "+e.message,"error"); }
}

// ── Tahrirlash ────────────────────────────────────────
function openEdit(id){
    const p=allPatients.find(x=>x.id===id);
    if(!p) return;
    editingId=id;
    document.getElementById("e-name").value     = p.name;
    document.getElementById("e-age").value      = p.age;
    document.getElementById("e-gender").value   = p.gender||"";
    document.getElementById("e-phone").value    = p.phone||"";
    document.getElementById("e-address").value  = p.address||"";
    document.getElementById("e-bloodType").value= p.bloodType||"";
    document.getElementById("e-doctorId").value = p.doctorId||"";
    document.getElementById("edit-modal").classList.add("open");
}

async function updatePatient(){
    const alertEl=document.getElementById("edit-alert");
    const body={
        name     : document.getElementById("e-name").value.trim(),
        age      : document.getElementById("e-age").value,
        gender   : document.getElementById("e-gender").value,
        phone    : document.getElementById("e-phone").value.trim(),
        address  : document.getElementById("e-address").value.trim(),
        bloodType: document.getElementById("e-bloodType").value,
        doctorId : document.getElementById("e-doctorId").value
    };
    if(!body.name||!body.age){ showAlert(alertEl,"Ism va yosh majburiy!","error"); return; }
    try {
        const res=await fetch("/api/patients/"+editingId,{
            method:"PUT",
            headers:{"Content-Type":"application/json","x-token":token},
            body:JSON.stringify(body)
        });
        const data=await res.json();
        if(!res.ok){ showAlert(alertEl,data.error,"error"); return; }
        closeModal();
        loadPatients();
    } catch(e){ showAlert(alertEl,"Xatolik: "+e.message,"error"); }
}

// ── O'chirish ─────────────────────────────────────────
async function deletePatient(id,name){
    if(!confirm(`"${name}" bemorini o'chirmoqchimisiz? Barcha kasalliklari ham o'chiriladi!`)) return;
    try {
        const res=await fetch("/api/patients/"+id,{method:"DELETE",headers:{"x-token":token}});
        const data=await res.json();
        if(!res.ok){ alert(data.error); return; }
        loadPatients();
    } catch(e){ alert("Xatolik: "+e.message); }
}

// ── Profil ko'rish ───────────────────────────────────
async function viewProfile(id){
    const modal=document.getElementById("profile-modal");
    const content=document.getElementById("profile-content");
    content.innerHTML="<p class='loading'>Yuklanmoqda...</p>";
    modal.classList.add("open");
    try {
        const res=await fetch("/api/patients/"+id,{headers:{"x-token":token}});
        const p=await res.json();
        const doc=p.doctor;
        const ills=p.illnesses||[];
        content.innerHTML=`
          <div class="profile-box">
            <div class="profile-header">
              <div class="profile-avatar">${p.name.charAt(0)}</div>
              <div>
                <h2>${p.name}</h2>
                <p>${p.gender||""} · ${p.age} yosh · ${p.bloodType||"Qon guruhi noma'lum"}</p>
              </div>
            </div>
            <div class="profile-body">
              <div class="info-grid">
                <div class="info-item"><div class="lbl">📞 Telefon</div><div class="val">${p.phone||"—"}</div></div>
                <div class="info-item"><div class="lbl">📍 Manzil</div><div class="val">${p.address||"—"}</div></div>
                <div class="info-item"><div class="lbl">🩸 Qon guruhi</div><div class="val">${p.bloodType||"—"}</div></div>
                <div class="info-item"><div class="lbl">🤖 AI Xavf</div><div class="val">${riskBadge(p.aiRisk)}</div></div>
              </div>
              ${doc ? `<div class="ai-box">
                <h3>👨‍⚕️ Biriktirilgan Shifokor</h3>
                <p><strong>${doc.name}</strong> — ${doc.speciality}</p>
                <p style="color:#666;font-size:13px">${doc.department} · ${doc.phone||""}</p>
              </div>` : ""}
              <h4 style="margin-top:16px;color:#0b5ed7">🩺 Kasalliklar Tarixi (${ills.length} ta)</h4>
              ${ills.length ? `<table style="margin-top:10px">
                <thead><tr><th>ICD Kodi</th><th>Kasallik</th><th>Og'irlik</th><th>Sana</th></tr></thead>
                <tbody>${ills.map(i=>`
                  <tr>
                    <td><code>${i.icdCode}</code></td>
                    <td>${i.name}</td>
                    <td><span class="badge badge-${i.severity==="High"?"high":i.severity==="Medium"?"medium":"low"}">${i.severity}</span></td>
                    <td>${i.diagnosedAt||"—"}</td>
                  </tr>`).join("")}
                </tbody>
              </table>` : '<p style="color:#888;padding:10px 0">Hali tashxis yozilmagan</p>'}
            </div>
          </div>`;
    } catch(e){ content.innerHTML="<p style='color:red'>Xatolik: "+e.message+"</p>"; }
}

function closeModal(){
    document.getElementById("edit-modal").classList.remove("open");
    document.getElementById("edit-alert").className="alert";
}

function closeProfileModal(){
    document.getElementById("profile-modal").classList.remove("open");
}

function resetPatientForm(){
    ["p-name","p-age","p-phone","p-address"].forEach(id=>document.getElementById(id).value="");
    document.getElementById("p-gender").value="";
    document.getElementById("p-bloodType").value="";
    document.getElementById("p-doctorId").value="";
    document.getElementById("form-alert").className="alert";
}

function showAlert(el,msg,type){
    el.className="alert alert-"+type+" show";
    el.textContent=msg;
    if(type==="success") setTimeout(()=>el.className="alert",3000);
}

document.getElementById("search").addEventListener("keydown",e=>{
    if(e.key==="Enter") loadPatients();
});

loadDoctors().then(()=>loadPatients());