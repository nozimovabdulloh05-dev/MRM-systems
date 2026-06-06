// diseases.js  –  Kasalliklar / Tashxislar sahifasi logikasi

const token = localStorage.getItem("mrms_token");
const user  = JSON.parse(localStorage.getItem("mrms_user") || "null");
if(!token || !user){ window.location.href = "index.html"; }

document.getElementById("user-badge").textContent = user.name;

const isAdmin     = user.role === "admin";
const isClinician = user.role === "clinician";

function logout(){
    fetch("/api/logout",{method:"POST",headers:{"x-token":token}})
    .finally(()=>{ localStorage.clear(); window.location.href="index.html"; });
}

// Receptionist kirish huquqi yo'q
if(user.role === "receptionist"){
    document.getElementById("no-access").style.display="block";
} else {
    document.getElementById("form-section").style.display="block";
    document.getElementById("search-bar").style.display="flex";
    document.getElementById("main-table").style.display="table";
}

let editingId  = null;
let allDiseases= [];
let allPatients= [];

const sevBadge = s =>
    s==="High"   ? '<span class="badge badge-high">🔴 Yuqori</span>'  :
    s==="Medium" ? '<span class="badge badge-medium">🟡 O\'rta</span>' :
                   '<span class="badge badge-low">🟢 Past</span>';

// ── Bemorlarni yuklash (forma uchun) ─────────────────
async function loadPatients(){
    try {
        const res = await fetch("/api/patients",{ headers:{"x-token":token} });
        allPatients= await res.json();
        const opts= '<option value="">Bemor tanlang *</option>' +
            allPatients.map(p=>`<option value="${p.id}">${p.name}</option>`).join("");
        document.getElementById("d-patient").innerHTML = opts;
        document.getElementById("e-patient").innerHTML = opts;
    } catch(e){ console.error(e); }
}

// ── Kasalliklarni yuklash ─────────────────────────────
async function loadDiseases(){
    if(user.role==="receptionist") return;
    const search   = document.getElementById("search").value;
    const severity = document.getElementById("filter-severity").value;
    const tbody    = document.getElementById("disease-tbody");
    tbody.innerHTML='<tr><td colspan="7" class="loading">Yuklanmoqda...</td></tr>';
    try {
        let url = "/api/diseases?search="+encodeURIComponent(search);
        if(severity) url+="&severity="+encodeURIComponent(severity);
        const res = await fetch(url,{ headers:{"x-token":token} });
        if(res.status===401){ window.location.href="index.html"; return; }
        allDiseases= await res.json();
        render(allDiseases);
    } catch(e){
        tbody.innerHTML=`<tr><td colspan="7" style="color:red;padding:20px">Xatolik: ${e.message}</td></tr>`;
    }
}

function render(list){
    const tbody=document.getElementById("disease-tbody");
    if(!list.length){
        tbody.innerHTML='<tr><td colspan="7" class="empty-state"><p>Tashxis topilmadi</p></td></tr>';
        return;
    }
    tbody.innerHTML=list.map(d=>`
        <tr>
          <td><code style="background:#eef5ff;padding:4px 8px;border-radius:4px;color:#0b5ed7;font-weight:bold">${d.icdCode}</code></td>
          <td><strong>${d.name}</strong></td>
          <td>${sevBadge(d.severity)}</td>
          <td style="font-size:13px">${d.patientName||"—"}</td>
          <td style="font-size:13px">${d.diagnosedAt||"—"}</td>
          <td style="font-size:12px;color:#666;max-width:150px">${d.notes||"—"}</td>
          <td>
            <div class="actions">
              <button class="btn-edit" onclick="openEdit('${d.id}')">✏️</button>
              <button class="btn-danger" onclick="deleteDisease('${d.id}','${d.name.replace(/'/g,"\\'")}')">🗑️</button>
            </div>
          </td>
        </tr>
    `).join("");
}

// ── Qo'shish ─────────────────────────────────────────
async function saveDisease(){
    const alertEl=document.getElementById("form-alert");
    const body={
        icdCode  : document.getElementById("d-icd").value.trim().toUpperCase(),
        name     : document.getElementById("d-name").value.trim(),
        severity : document.getElementById("d-severity").value,
        patientId: document.getElementById("d-patient").value,
        notes    : document.getElementById("d-notes").value.trim()
    };
    if(!body.icdCode||!body.name||!body.severity||!body.patientId){
        showAlert(alertEl,"ICD kodi, nomi, og'irlik va bemor majburiy!","error"); return;
    }
    try {
        const res=await fetch("/api/diseases",{
            method:"POST",
            headers:{"Content-Type":"application/json","x-token":token},
            body:JSON.stringify(body)
        });
        const data=await res.json();
        if(!res.ok){ showAlert(alertEl,data.error,"error"); return; }
        showAlert(alertEl,"Tashxis muvaffaqiyatli qo'shildi!","success");
        resetDiseaseForm();
        loadDiseases();
    } catch(e){ showAlert(alertEl,"Xatolik: "+e.message,"error"); }
}

// ── Tahrirlash ────────────────────────────────────────
function openEdit(id){
    const d=allDiseases.find(x=>x.id===id);
    if(!d) return;
    editingId=id;
    document.getElementById("e-icd").value      = d.icdCode;
    document.getElementById("e-name").value     = d.name;
    document.getElementById("e-severity").value = d.severity;
    document.getElementById("e-patient").value  = d.patientId;
    document.getElementById("e-notes").value    = d.notes||"";
    document.getElementById("edit-modal").classList.add("open");
}

async function updateDisease(){
    const alertEl=document.getElementById("edit-alert");
    const body={
        icdCode  : document.getElementById("e-icd").value.trim().toUpperCase(),
        name     : document.getElementById("e-name").value.trim(),
        severity : document.getElementById("e-severity").value,
        patientId: document.getElementById("e-patient").value,
        notes    : document.getElementById("e-notes").value.trim()
    };
    if(!body.icdCode||!body.name||!body.severity){
        showAlert(alertEl,"Majburiy maydonlarni to'ldiring!","error"); return;
    }
    try {
        const res=await fetch("/api/diseases/"+editingId,{
            method:"PUT",
            headers:{"Content-Type":"application/json","x-token":token},
            body:JSON.stringify(body)
        });
        const data=await res.json();
        if(!res.ok){ showAlert(alertEl,data.error,"error"); return; }
        closeModal();
        loadDiseases();
    } catch(e){ showAlert(alertEl,"Xatolik: "+e.message,"error"); }
}

// ── O'chirish ─────────────────────────────────────────
async function deleteDisease(id,name){
    if(!confirm(`"${name}" tashxisini o'chirmoqchimisiz?`)) return;
    try {
        const res=await fetch("/api/diseases/"+id,{method:"DELETE",headers:{"x-token":token}});
        const data=await res.json();
        if(!res.ok){ alert(data.error); return; }
        loadDiseases();
    } catch(e){ alert("Xatolik: "+e.message); }
}

function closeModal(){
    document.getElementById("edit-modal").classList.remove("open");
    document.getElementById("edit-alert").className="alert";
}

function resetDiseaseForm(){
    ["d-icd","d-name","d-notes"].forEach(id=>document.getElementById(id).value="");
    document.getElementById("d-severity").value="";
    document.getElementById("d-patient").value="";
    document.getElementById("form-alert").className="alert";
}

function showAlert(el,msg,type){
    el.className="alert alert-"+type+" show";
    el.textContent=msg;
    if(type==="success") setTimeout(()=>el.className="alert",3000);
}

document.getElementById("search").addEventListener("keydown",e=>{
    if(e.key==="Enter") loadDiseases();
});

if(user.role !== "receptionist"){
    loadPatients().then(()=>loadDiseases());
}