function login() {
  let username = document.getElementById("username").value;
  let password = document.getElementById("password").value;

  fetch("http://localhost:3000/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      username,
      password
    })
  })
  .then(res => res.json())
  .then(data => {
    if (data.success) {
      document.getElementById("msg").innerText = "Login success!";
      window.location.href = "dashboard.html";
    } else {
      document.getElementById("msg").innerText = "Login failed!";
    }
  });
}
function addDoctor() {
  let name = document.getElementById("name").value;
  let speciality = document.getElementById("speciality").value;

  fetch("http://localhost:3000/doctors", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name, speciality })
  })
  .then(res => res.json())
  .then(data => {
    alert(data.message);
    loadDoctors();
  });
}

function loadDoctors() {
  fetch("http://localhost:3000/doctors")
  .then(res => res.json())
  .then(data => {
    let html = "";
    data.forEach((d, i) => {
      html += `<p>${d.name} - ${d.speciality}</p>`;
    });
    document.getElementById("list").innerHTML = html;
  });
}