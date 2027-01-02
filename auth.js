/* ĐĂNG NHẬP FIREBASE (S1). Đồng bộ nằm trong sync.js. */
const FIREBASE_CONFIG = {
    apiKey: "AIzaSyC07FD2kHHza4mlYdVwUkeljxye1Y-XeYE",
    authDomain: "thien-a820a.firebaseapp.com",
    projectId: "thien-a820a",
    appId: "1:764834762138:web:e1e82e83203aabc91efe23"
};

(async function () {
    const button = document.getElementById("auth-btn");
    if (!button || !FIREBASE_CONFIG.apiKey) return; // chưa cấu hình: ẩn nút, app chạy như cũ

    const SDK = "https://www.gstatic.com/firebasejs/13.5.1/";
    let A, auth, sync = null;
    try {
        const [app, authModule] = await Promise.all([import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js")]);
        A = authModule;
        const firebaseApp = app.initializeApp(FIREBASE_CONFIG);
        auth = A.getAuth(firebaseApp);
        try { sync = await window.createZenSync(firebaseApp, auth, SDK); } catch (e) { console.warn("Không tải được đồng bộ:", e); }
        auth.languageCode = "vi";
    } catch (e) { console.warn("Không tải được Firebase:", e); return; }

    const ERRORS = {
        "auth/invalid-credential": "Email hoặc mật khẩu chưa đúng.",
        "auth/email-already-in-use": "Email này đã có tài khoản. Hãy đăng nhập hoặc dùng “Quên mật khẩu”.",
        "auth/invalid-email": "Địa chỉ email chưa hợp lệ.",
        "auth/weak-password": "Mật khẩu cần ít nhất 6 ký tự.",
        "auth/password-does-not-meet-requirements": "Mật khẩu chưa đủ mạnh.",
        "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập.",
        "auth/popup-blocked": "Trình duyệt đang chặn cửa sổ đăng nhập. Hãy cho phép rồi thử lại.",
        "auth/too-many-requests": "Bạn thử quá nhiều lần. Hãy đợi một lúc.",
        "auth/network-request-failed": "Không có kết nối mạng."
    };
    const explain = e => ERRORS[e.code] || "Chưa thực hiện được. Hãy thử lại. (" + e.code + ")";
    const inApp = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\//i.test(navigator.userAgent);

    const PERSON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/></svg>';
    const remind = document.getElementById("auth-remind");
    remind?.querySelector("button").addEventListener("click", () => openLogin());

    // Desktop: nút nằm trên thanh tab ghim. Mobile: cùng hàng với tên app.
    const mobile = window.matchMedia("(max-width: 768px)");
    const place = () => document.querySelector(mobile.matches ? ".brand" : ".tab-container").appendChild(button);
    mobile.addEventListener("change", place);
    place();

    A.onAuthStateChanged(auth, user => {
        if (user) button.textContent = (user.displayName || user.email).trim().charAt(0).toUpperCase();
        else button.innerHTML = PERSON;
        button.classList.toggle("signed-in", !!user);
        button.setAttribute("aria-label", user ? "Tài khoản" : "Đăng nhập");
        if (remind) remind.hidden = !!user;
        button.hidden = false;
        user ? sync?.start(user) : sync?.lost();
    });

    const TITLES = { login: "Đăng nhập", register: "Tạo tài khoản", reset: "Đặt lại mật khẩu", verify: "Kiểm tra email của bạn" };

    function openLogin() {
        const overlay = document.createElement("div");
        overlay.className = "modal-overlay zen-modal auth-overlay auth-drawer";
        overlay.innerHTML = `<div class="modal-content auth-box" role="dialog" aria-modal="true" aria-labelledby="auth-title"></div>`;
        const box = overlay.firstChild, $ = s => box.querySelector(s);
        const view = window.visualViewport;
        // Giữ hộp nằm trên bàn phím điện thoại
        const fit = () => { overlay.style.height = view.height + "px"; overlay.style.top = view.offsetTop + "px"; };
        const close = () => { view?.removeEventListener("resize", fit); view?.removeEventListener("scroll", fit); overlay.remove(); };
        let mode = "login", email = "", busy = false;

        const fail = (name, text) => { const el = $(`[data-err="${name}"]`) || $('[data-err="form"]'); el.textContent = text; };
        const clear = () => box.querySelectorAll("[data-err]").forEach(el => el.textContent = "");
        const err = name => `<p class="auth-msg" data-err="${name}" role="alert"></p>`;
        const link = (go, text) => `<button type="button" class="auth-link" data-go="${go}">${text}</button>`;

        function render(next) {
            mode = next;
            const social = mode === "login" || mode === "register";
            let html = `<h3 class="modal-title" id="auth-title">${TITLES[mode]}</h3>`;
            if (social) html += `<button type="button" class="zen-btn zen-outline" data-act="google" ${inApp ? "disabled" : ""}>Tiếp tục với Google</button>
                ${inApp ? '<p class="auth-note">Muốn dùng Google, hãy mở trang bằng Chrome hoặc Safari.</p>' : ""}<div class="auth-or">hoặc</div>`;
            if (mode === "verify") {
                html += `<p class="auth-note">Đã gửi thư xác minh tới <strong></strong>. Hãy mở thư và bấm vào liên kết (xem cả hộp thư rác).</p>${err("form")}
                    <button type="button" class="zen-btn" data-act="resend">Gửi lại thư</button>`;
            } else {
                html += `<form novalidate><input type="email" placeholder="Email" aria-label="Email" autocomplete="email">${err("email")}`;
                if (social) html += `<input type="password" aria-label="Mật khẩu" placeholder="${mode === "register" ? "Mật khẩu (từ 6 ký tự)" : "Mật khẩu"}" autocomplete="${mode === "register" ? "new-password" : "current-password"}">${err("password")}`;
                if (mode === "login") html += `<div class="auth-right">${link("reset", "Quên mật khẩu?")}</div>`;
                html += `${err("form")}<button type="submit" class="zen-btn">${mode === "reset" ? "Gửi thư đặt lại" : TITLES[mode]}</button></form>`;
            }
            if (mode === "login") html += `<p class="auth-switch">Chưa có tài khoản? ${link("register", "Đăng ký")}</p>`;
            if (mode === "register") html += `<p class="auth-switch">Đã có tài khoản? ${link("login", "Đăng nhập")}</p>`;
            if (mode === "reset") html += link("login", "Quay lại đăng nhập");
            box.innerHTML = html + `<button type="button" class="auth-close" data-act="close">Đóng</button>`;
            if ($('input[type="email"]')) $('input[type="email"]').value = email;
            if (mode === "verify") $("strong").textContent = email;
        }

        const run = async task => {
            if (busy) return;
            busy = true; box.classList.add("busy");
            try { await task(); }
            catch (e) {
                const field = /email/.test(e.code) ? "email" : /weak-password|password-does/.test(e.code) ? "password" : "form";
                fail(field, explain(e));
            }
            busy = false; box.classList.remove("busy");
        };
        const done = close;

        function submit() {
            clear();
            email = $('input[type="email"]').value.trim();
            const password = $('input[type="password"]')?.value;
            let ok = true;
            const need = (name, text) => { fail(name, text); ok = false; };
            if (!email) need("email", "Hãy nhập email.");
            else if (!/^\S+@\S+\.\S+$/.test(email)) need("email", "Email chưa đúng dạng, ví dụ ten@gmail.com.");
            if (mode !== "reset") {
                if (!password) need("password", "Hãy nhập mật khẩu.");
                else if (mode === "register" && password.length < 6) need("password", "Mật khẩu cần ít nhất 6 ký tự.");
            }
            if (!ok) return;
            run(async () => {
                if (mode === "reset") {
                    await A.sendPasswordResetEmail(auth, email);
                    fail("form", "Nếu email đã đăng ký, bạn sẽ nhận được thư đặt lại.");
                } else if (mode === "register") {
                    const { user } = await A.createUserWithEmailAndPassword(auth, email, password);
                    render("verify");
                    await A.sendEmailVerification(user);
                } else {
                    await A.signInWithEmailAndPassword(auth, email, password);
                    done();
                }
            });
        }

        overlay.addEventListener("click", e => {
            if (e.target === overlay) return close();
            const { go, act } = e.target.dataset;
            if (go && !busy) { email = $('input[type="email"]')?.value.trim() || email; render(go); }
            if (act === "close") close();
            if (act === "google") { clear(); run(async () => { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); done(); }); }
            if (act === "resend") run(async () => { await A.sendEmailVerification(auth.currentUser); fail("form", "Đã gửi lại thư."); });
        });
        overlay.addEventListener("submit", e => { e.preventDefault(); submit(); });

        render("login");
        document.body.appendChild(overlay);
        if (view) { view.addEventListener("resize", fit); view.addEventListener("scroll", fit); fit(); }
    }

    function sheet(html, extra = "") {
        const overlay = document.createElement("div");
        overlay.className = "modal-overlay zen-modal auth-overlay " + extra;
        overlay.innerHTML = `<div class="modal-content auth-box" role="dialog" aria-modal="true">${html}</div>`;
        overlay.addEventListener("click", e => { if (e.target === overlay || e.target.dataset.close !== undefined) overlay.remove(); });
        document.body.appendChild(overlay);
        return overlay;
    }

    async function openAccount() {
        const user = auth.currentUser;
        try { await user.reload(); } catch (e) { console.warn(e); }
        if (!auth.currentUser) return openLogin();
        const unverified = !user.emailVerified;
        if (!unverified) sync?.start(user);
                const overlay = sheet(`<h3 class="modal-title">Tài khoản</h3>
            <div class="drawer-user">
                <span class="drawer-avatar" aria-hidden="true"></span>
                <div><strong></strong><p class="auth-note"></p></div>
            </div>
            <div class="drawer-links">
                <a class="auth-link" href="privacy.html" target="_blank" rel="noopener">Quyền riêng tư</a>
                <button type="button" class="auth-link auth-delete" data-delete>Xóa tài khoản</button>
            </div>
            <div class="drawer-foot">
                ${unverified ? '<button type="button" class="zen-btn" data-resend>Gửi lại thư xác minh</button>' : ""}
                <button type="button" class="zen-btn zen-outline" data-out>Đăng xuất</button>
                <button type="button" class="zen-btn" data-close>Đóng</button>
            </div>`, "auth-drawer");
        const $ = q => overlay.querySelector(q);
        const name = user.displayName || user.email.split("@")[0];
        $(".drawer-avatar").textContent = name.charAt(0).toUpperCase();
        $(".drawer-user strong").textContent = name;
        $(".auth-note").textContent = user.email + (unverified ? " (chưa xác minh, chưa đồng bộ)" : "");
        $("[data-out]").onclick = () => { overlay.remove(); (sync ? sync.logout() : A.signOut(auth)).catch(e => alert(explain(e))); };
        $("[data-delete]").onclick = () => { overlay.remove(); openDelete(user); };
        if (unverified) $("[data-resend]").onclick = () => A.sendEmailVerification(user)
            .then(() => $(".auth-note").textContent = "Đã gửi lại thư xác minh.").catch(e => $(".auth-note").textContent = explain(e));
    }

    // Xóa tài khoản: xác thực lại, xóa dữ liệu, rồi xóa tài khoản
    function openDelete(user) {
        const byPassword = user.providerData.some(p => p.providerId === "password");
        const overlay = sheet(`<h3 class="modal-title">Xóa tài khoản?</h3>
            <p class="auth-note">Tài khoản, lịch sử tập và kết quả khảo sát sẽ bị xóa vĩnh viễn, cả trên cloud lẫn máy này. Muốn giữ lịch sử tập, hãy Xuất CSV trước.</p>
            ${byPassword ? '<input type="password" placeholder="Nhập mật khẩu để xác nhận" aria-label="Mật khẩu" autocomplete="current-password">' : ""}
            <p class="auth-msg" role="alert"></p>
            <button type="button" class="zen-btn" data-close>Giữ lại tài khoản</button>
            <button type="button" class="zen-btn zen-danger" data-confirm>Xóa vĩnh viễn</button>`);
        const $ = q => overlay.querySelector(q), say = text => $(".auth-msg").textContent = text;
        $("[data-confirm]").onclick = async () => {
            if (!sync) return say("Chưa tải được phần đồng bộ. Hãy tải lại trang.");
            const password = $('input[type="password"]')?.value;
            if (byPassword && !password) return say("Hãy nhập mật khẩu.");
            $("[data-confirm]").disabled = true;
            say("Đang xóa…");
            try {
                await (byPassword
                    ? A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(user.email, password))
                    : A.reauthenticateWithPopup(user, new A.GoogleAuthProvider()));
                await sync.erase(user);
                await A.deleteUser(user);
                overlay.remove();
                zenModal("Đã xóa tài khoản", "Dữ liệu của bạn đã được xóa.");
            } catch (e) {
                console.warn(e);
                say(e.code ? explain(e) : "Chưa xóa được. Hãy kiểm tra mạng rồi thử lại.");
                $("[data-confirm]").disabled = false;
            }
        };
    }

    button.addEventListener("click", () => auth.currentUser ? openAccount() : openLogin());
})();
