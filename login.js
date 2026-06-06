// login.js  –  Login sahifasi logikasi

// Agar allaqachon kirgan bo'lsa → dashboard ga o'tkazish
const token = localStorage.getItem("mrms_token");

if(token && token.length > 10){
    window.location.href = "dashboard.html";
}

async function login(){
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;
    const msg      = document.getElementById("msg");

    if(!username || !password){
        msg.style.color = "red";
        msg.textContent = "Login va parolni kiriting!";
        return;
    }

    msg.style.color = "#888";
    msg.textContent = "Kirilmoqda...";

    try {
        const res  = await fetch("/api/login", {
            method : "POST",
            headers: { "Content-Type": "application/json" },
            body   : JSON.stringify({ username, password })
        });
        const data = await res.json();

        if(data.success){
            localStorage.setItem("mrms_token", data.token);
            localStorage.setItem("mrms_user",  JSON.stringify(data.user));
            window.location.href = "dashboard.html";
        } else {
            msg.style.color = "red";
            msg.textContent = data.error || "Login yoki parol noto'g'ri";
        }
    } catch(e){
        msg.style.color = "red";
        msg.textContent = "Server bilan bog'lanishda xatolik";
    }
}

// Enter tugmasi bilan kirish
document.addEventListener("keydown", e => {
    if(e.key === "Enter") login();
});