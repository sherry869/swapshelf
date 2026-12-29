// Shared API, Authentication, and UI Utilities for SwapShelf

const API_BASE_URL =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? "http://127.0.0.1:8000/api"
        : "/api";

const AUTH_TOKEN_KEY = "swapshelf_token";
const AUTH_USER_KEY = "swapshelf_user";

function getAuthToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY);
}

function getCurrentUser() {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

function setAuthSession(token, user) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

function clearAuthSession() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function showToast(message, type = "success") {
    let container = document.getElementById("toastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "toastContainer";
        container.className = "toast-container";
        document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 3800);
}

async function apiFetch(path, options = {}) {
    const token = getAuthToken();
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {}),
    };

    if (token) {
        headers["Authorization"] = `Token ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
    });

    if (response.status === 204) {
        return null;
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        if (response.status === 401) {
            clearAuthSession();
            renderAuthControls();
        }

        if (response.status >= 502 && !data) {
            throw new Error("Backend server is temporarily unavailable. Please try again in a moment.");
        }

        let errorMessage =
            (data && data.detail) ||
            `Request failed (HTTP ${response.status}). Please try again.`;
        if (data && !data.detail && typeof data === "object") {
            const firstKey = Object.keys(data)[0];
            if (firstKey) {
                const firstVal = data[firstKey];
                errorMessage = Array.isArray(firstVal) ? firstVal[0] : String(firstVal);
            }
        }
        throw new Error(errorMessage);
    }

    return data || {};
}

function findCoverFallback(book) {
    if (book.cover_url) return book.cover_url;
    if (typeof sampleBooks !== "undefined" && Array.isArray(sampleBooks)) {
        const match = sampleBooks.find(
            sample => sample.title.toLowerCase() === (book.title || "").toLowerCase()
        );
        if (match && match.cover) return match.cover;
    }
    return "";
}

function buildCoverMarkup(book) {
    const coverUrl = findCoverFallback(book);
    if (coverUrl) {
        return `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(book.title)} book cover" loading="lazy">`;
    }
    return `
        <div class="book-cover-fallback">
            <span class="fallback-tag">Campus Edition</span>
            <div>
                <div class="fallback-title">${escapeHtml(book.title)}</div>
                <div class="fallback-author">by ${escapeHtml(book.author)}</div>
            </div>
        </div>
    `;
}

const EYE_OPEN_SVG = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
    </svg>
`;

const EYE_CLOSED_SVG = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
    </svg>
`;

function bindPasswordToggles(root = document) {
    root.querySelectorAll(".password-toggle").forEach(btn => {
        if (btn.dataset.bound === "true") return;
        btn.dataset.bound = "true";
        btn.innerHTML = EYE_OPEN_SVG;

        btn.addEventListener("click", () => {
            const input = document.getElementById(btn.dataset.target);
            if (!input) return;
            const isHidden = input.type === "password";
            input.type = isHidden ? "text" : "password";
            btn.innerHTML = isHidden ? EYE_CLOSED_SVG : EYE_OPEN_SVG;
            btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
        });
    });
}

function ensureAuthModal() {
    if (document.getElementById("authModalBackdrop")) return;

    const modalHtml = `
        <div id="authModalBackdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
            <div class="modal-dialog">
                <div class="modal-header">
                    <h2 id="authModalTitle">Welcome to SwapShelf</h2>
                    <button type="button" id="authModalClose" class="modal-close" aria-label="Close modal">&times;</button>
                </div>

                <div id="authModalTabs" class="modal-tabs">
                    <button type="button" class="modal-tab active" data-auth-tab="login">Log In</button>
                    <button type="button" class="modal-tab" data-auth-tab="register">Register</button>
                </div>

                <div id="authFormError" class="form-error"></div>
                <div id="authFormSuccess" class="form-success"></div>

                <form id="loginForm" class="modal-form">
                    <div class="form-field">
                        <label for="loginUsername">Username or Email</label>
                        <input type="text" id="loginUsername" placeholder="Enter your username or email" required>
                    </div>
                    <div class="form-field">
                        <label for="loginPassword">Password</label>
                        <div class="password-field">
                            <input type="password" id="loginPassword" placeholder="Enter your password" required>
                            <button type="button" class="password-toggle" data-target="loginPassword" aria-label="Show password"></button>
                        </div>
                    </div>
                    <div class="form-helper-row">
                        <button type="button" id="openForgotPasswordBtn" class="link-button">Forgot password?</button>
                    </div>
                    <button type="submit" class="btn btn-primary">Log In</button>
                </form>

                <form id="registerForm" class="modal-form" style="display: none;">
                    <div class="form-field">
                        <label for="registerUsername">Username</label>
                        <input type="text" id="registerUsername" placeholder="e.g., sherry_james (no spaces)" pattern="[A-Za-z0-9@.+\-_]+" title="Letters, numbers, and @ . + - _ only (no spaces)" required>
                    </div>
                    <div class="form-field">
                        <label for="registerEmail">Email Address</label>
                        <input type="email" id="registerEmail" placeholder="student@university.edu" required>
                    </div>
                    <div class="form-field">
                        <label for="registerPassword">Password (min 6 characters)</label>
                        <div class="password-field">
                            <input type="password" id="registerPassword" placeholder="Create a password" minlength="6" required>
                            <button type="button" class="password-toggle" data-target="registerPassword" aria-label="Show password"></button>
                        </div>
                    </div>
                    <button type="submit" class="btn btn-primary">Create Student Account</button>
                </form>

                <form id="forgotPasswordForm" class="modal-form" style="display: none;">
                    <p style="font-size: 13px; color: var(--muted);">
                        Enter your registered email address and we'll send you a password reset link.
                    </p>
                    <div class="form-field">
                        <label for="forgotEmail">Email Address</label>
                        <input type="email" id="forgotEmail" placeholder="student@university.edu" required>
                    </div>
                    <button type="submit" class="btn btn-primary">Send Reset Link</button>
                    <div class="form-helper-row">
                        <button type="button" id="backToLoginBtn" class="link-button">Back to Log In</button>
                    </div>
                </form>

                <form id="resetConfirmForm" class="modal-form" style="display: none;">
                    <p style="font-size: 13px; color: var(--muted);">
                        Choose a new password for your SwapShelf account.
                    </p>
                    <div class="form-field">
                        <label for="resetNewPassword">New Password (min 6 characters)</label>
                        <div class="password-field">
                            <input type="password" id="resetNewPassword" placeholder="Enter new password" minlength="6" required>
                            <button type="button" class="password-toggle" data-target="resetNewPassword" aria-label="Show password"></button>
                        </div>
                    </div>
                    <button type="submit" class="btn btn-primary">Update Password</button>
                </form>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const backdrop = document.getElementById("authModalBackdrop");
    const closeBtn = document.getElementById("authModalClose");
    const tabsContainer = document.getElementById("authModalTabs");
    const tabs = document.querySelectorAll("[data-auth-tab]");
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");
    const forgotPasswordForm = document.getElementById("forgotPasswordForm");
    const resetConfirmForm = document.getElementById("resetConfirmForm");
    const errorBox = document.getElementById("authFormError");
    const successBox = document.getElementById("authFormSuccess");

    bindPasswordToggles(backdrop);

    function clearMessages() {
        errorBox.classList.remove("visible");
        errorBox.textContent = "";
        successBox.classList.remove("visible");
        successBox.textContent = "";
    }

    function setTab(mode) {
        clearMessages();
        const showTabs = mode === "login" || mode === "register";
        tabsContainer.style.display = showTabs ? "grid" : "none";
        tabs.forEach(tab => {
            tab.classList.toggle("active", tab.dataset.authTab === mode);
        });
        loginForm.style.display = mode === "login" ? "flex" : "none";
        registerForm.style.display = mode === "register" ? "flex" : "none";
        forgotPasswordForm.style.display = mode === "forgot" ? "flex" : "none";
        resetConfirmForm.style.display = mode === "reset-confirm" ? "flex" : "none";
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => setTab(tab.dataset.authTab));
    });

    document.getElementById("openForgotPasswordBtn").addEventListener("click", () => setTab("forgot"));
    document.getElementById("backToLoginBtn").addEventListener("click", () => setTab("login"));

    closeBtn.addEventListener("click", () => backdrop.classList.remove("open"));
    backdrop.addEventListener("click", event => {
        if (event.target === backdrop) {
            backdrop.classList.remove("open");
        }
    });

    loginForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearMessages();
        const username = document.getElementById("loginUsername").value.trim();
        const password = document.getElementById("loginPassword").value;

        try {
            const data = await apiFetch("/auth/login/", {
                method: "POST",
                body: JSON.stringify({ username, password }),
            });
            setAuthSession(data.token, data.user);
            backdrop.classList.remove("open");
            loginForm.reset();
            renderAuthControls();
            showToast(`Welcome back, ${data.user.username}!`);
            document.dispatchEvent(new CustomEvent("swapshelf:auth-changed"));
        } catch (err) {
            errorBox.textContent = err.message;
            errorBox.classList.add("visible");
        }
    });

    registerForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearMessages();
        const username = document.getElementById("registerUsername").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;

        try {
            const data = await apiFetch("/auth/register/", {
                method: "POST",
                body: JSON.stringify({ username, email, password }),
            });
            setAuthSession(data.token, data.user);
            backdrop.classList.remove("open");
            registerForm.reset();
            renderAuthControls();
            showToast(`Account created! Signed in as ${data.user.username}.`);
            document.dispatchEvent(new CustomEvent("swapshelf:auth-changed"));
        } catch (err) {
            errorBox.textContent = err.message;
            errorBox.classList.add("visible");
        }
    });

    forgotPasswordForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearMessages();
        const email = document.getElementById("forgotEmail").value.trim();

        try {
            const data = await apiFetch("/auth/password-reset/", {
                method: "POST",
                body: JSON.stringify({ email }),
            });
            successBox.textContent = data.detail || "Password reset link sent! Check your inbox.";
            successBox.classList.add("visible");
            forgotPasswordForm.reset();
        } catch (err) {
            errorBox.textContent = err.message;
            errorBox.classList.add("visible");
        }
    });

    resetConfirmForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearMessages();
        const params = new URLSearchParams(window.location.search);
        const uid = params.get("reset_uid");
        const token = params.get("reset_token");
        const newPassword = document.getElementById("resetNewPassword").value;

        try {
            const data = await apiFetch("/auth/password-reset/confirm/", {
                method: "POST",
                body: JSON.stringify({ uid, token, new_password: newPassword }),
            });
            resetConfirmForm.reset();
            window.history.replaceState({}, document.title, window.location.pathname);
            setTab("login");
            successBox.textContent = data.detail || "Password updated! Please log in.";
            successBox.classList.add("visible");
        } catch (err) {
            errorBox.textContent = err.message;
            errorBox.classList.add("visible");
        }
    });

    window._setAuthModalTab = setTab;
}

function openAuthModal(mode = "login") {
    ensureAuthModal();
    if (window._setAuthModalTab) {
        window._setAuthModalTab(mode);
    }
    document.getElementById("authModalBackdrop").classList.add("open");
}

function renderAuthControls() {
    const container = document.getElementById("authControls");
    if (!container) return;

    const user = getCurrentUser();
    const token = getAuthToken();

    if (user && token) {
        container.innerHTML = `
            <span class="user-pill">@${escapeHtml(user.username)}</span>
            <button type="button" id="logoutBtn" class="btn btn-outline">Log Out</button>
        `;
        document.getElementById("logoutBtn").addEventListener("click", async () => {
            try {
                await apiFetch("/auth/logout/", { method: "POST" });
            } catch {
                // Ignore network errors on logout and clear local session anyway
            }
            clearAuthSession();
            renderAuthControls();
            showToast("You have been logged out.");
            document.dispatchEvent(new CustomEvent("swapshelf:auth-changed"));
        });
    } else {
        container.innerHTML = `
            <button type="button" id="openLoginBtn" class="btn btn-outline">Log In</button>
            <button type="button" id="openRegisterBtn" class="btn btn-primary">Register</button>
        `;
        document.getElementById("openLoginBtn").addEventListener("click", () => openAuthModal("login"));
        document.getElementById("openRegisterBtn").addEventListener("click", () => openAuthModal("register"));
    }
}

document.addEventListener("DOMContentLoaded", () => {
    ensureAuthModal();
    renderAuthControls();

    const params = new URLSearchParams(window.location.search);
    if (params.get("reset_uid") && params.get("reset_token")) {
        openAuthModal("reset-confirm");
    }
});
