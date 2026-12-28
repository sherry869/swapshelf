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

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401) {
            clearAuthSession();
            renderAuthControls();
        }

        let errorMessage = data.detail || "Something went wrong. Please try again.";
        if (!data.detail && typeof data === "object") {
            const firstKey = Object.keys(data)[0];
            if (firstKey) {
                const firstVal = data[firstKey];
                errorMessage = Array.isArray(firstVal) ? firstVal[0] : String(firstVal);
            }
        }
        throw new Error(errorMessage);
    }

    return data;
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

function ensureAuthModal() {
    if (document.getElementById("authModalBackdrop")) return;

    const modalHtml = `
        <div id="authModalBackdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
            <div class="modal-dialog">
                <div class="modal-header">
                    <h2 id="authModalTitle">Welcome to SwapShelf</h2>
                    <button type="button" id="authModalClose" class="modal-close" aria-label="Close modal">&times;</button>
                </div>

                <div class="modal-tabs">
                    <button type="button" class="modal-tab active" data-auth-tab="login">Log In</button>
                    <button type="button" class="modal-tab" data-auth-tab="register">Register</button>
                </div>

                <div id="authFormError" class="form-error"></div>

                <form id="loginForm" class="modal-form">
                    <div class="form-field">
                        <label for="loginUsername">Username</label>
                        <input type="text" id="loginUsername" placeholder="Enter your username" required>
                    </div>
                    <div class="form-field">
                        <label for="loginPassword">Password</label>
                        <input type="password" id="loginPassword" placeholder="Enter your password" required>
                    </div>
                    <button type="submit" class="btn btn-primary">Log In</button>
                </form>

                <form id="registerForm" class="modal-form" style="display: none;">
                    <div class="form-field">
                        <label for="registerUsername">Username</label>
                        <input type="text" id="registerUsername" placeholder="Choose a student username" required>
                    </div>
                    <div class="form-field">
                        <label for="registerEmail">Campus Email (optional)</label>
                        <input type="email" id="registerEmail" placeholder="student@university.edu">
                    </div>
                    <div class="form-field">
                        <label for="registerPassword">Password (min 6 characters)</label>
                        <input type="password" id="registerPassword" placeholder="Create a password" minlength="6" required>
                    </div>
                    <button type="submit" class="btn btn-primary">Create Student Account</button>
                </form>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    const backdrop = document.getElementById("authModalBackdrop");
    const closeBtn = document.getElementById("authModalClose");
    const tabs = document.querySelectorAll("[data-auth-tab]");
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");
    const errorBox = document.getElementById("authFormError");

    function setTab(mode) {
        errorBox.classList.remove("visible");
        errorBox.textContent = "";
        tabs.forEach(tab => {
            tab.classList.toggle("active", tab.dataset.authTab === mode);
        });
        loginForm.style.display = mode === "login" ? "flex" : "none";
        registerForm.style.display = mode === "register" ? "flex" : "none";
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => setTab(tab.dataset.authTab));
    });

    closeBtn.addEventListener("click", () => backdrop.classList.remove("open"));
    backdrop.addEventListener("click", event => {
        if (event.target === backdrop) {
            backdrop.classList.remove("open");
        }
    });

    loginForm.addEventListener("submit", async event => {
        event.preventDefault();
        errorBox.classList.remove("visible");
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
        errorBox.classList.remove("visible");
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
});
