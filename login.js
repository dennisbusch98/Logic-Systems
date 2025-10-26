
    const VALID_USER = "dennis";
    const VALID_PASS = "12345678";

    const APP_URL = "app.html"; 
    

    const form = document.getElementById("loginForm");
    const btn = document.getElementById("loginBtn");
    const err = document.getElementById("errorMsg");
    const userInput = document.getElementById("username");
    const passInput = document.getElementById("password");
    const togglePw = document.getElementById("togglePw");

 
    togglePw.addEventListener("click", () => {
      const isPw = passInput.type === "password";
      passInput.type = isPw ? "text" : "password";
      togglePw.textContent = isPw ? "🙈" : "👁️";
      passInput.focus();
    });

   

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      err.classList.add("hidden");
      btn.disabled = true;

      const u = userInput.value.trim();
      const p = passInput.value;

   
      const ok = u === VALID_USER && p === VALID_PASS;

      if (ok) {
  
        localStorage.setItem("auth_ok", "1");
        window.location.href = APP_URL; 
      } else {
        err.classList.remove("hidden");
        btn.disabled = false;
        passInput.focus();
        passInput.select();
      }
    });