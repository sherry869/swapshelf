const authGate = document.getElementById("requestsAuthGate");
const requestsContent = document.getElementById("requestsContent");
const requestsList = document.getElementById("requestsList");

function syncRequestsAuthView() {
    const isLoggedIn = Boolean(getAuthToken() && getCurrentUser());
    authGate.style.display = isLoggedIn ? "none" : "block";
    requestsContent.style.display = isLoggedIn ? "block" : "none";

    if (isLoggedIn) {
        loadOutgoingRequests();
    }
}

async function loadOutgoingRequests() {
    requestsList.innerHTML = `<div class="state-message">Loading your requests...</div>`;
    try {
        const myRequests = await apiFetch("/requests/?role=sent");
        displayRequests(myRequests);
    } catch (err) {
        requestsList.innerHTML = `<div class="state-message">Could not load requests: ${escapeHtml(err.message)}</div>`;
    }
}

function displayRequests(requests) {
    requestsList.innerHTML = "";

    if (!requests || requests.length === 0) {
        requestsList.innerHTML = `
            <div class="state-message">
                You haven't requested any books yet. Visit <a href="index.html">Browse Books</a> to find one!
            </div>
        `;
        return;
    }

    requests.forEach(request => {
        const card = document.createElement("article");
        card.className = "request-card";

        const statusLabel =
            request.status.charAt(0).toUpperCase() + request.status.slice(1);

        let statusNote = "";
        if (request.status === "accepted") {
            statusNote = "Accepted by owner — arrange your campus pickup!";
        } else if (request.status === "completed") {
            statusNote = "Exchange completed";
        } else if (request.status === "declined") {
            statusNote = "Declined by owner";
        }

        card.innerHTML = `
            <div>
                <h3>${escapeHtml(request.book_title)}</h3>
                <p>by ${escapeHtml(request.book_author)} &middot; Condition: ${escapeHtml(request.book_condition)}</p>
                <p>Book owner: <strong>@${escapeHtml(request.owner_username)}</strong></p>
                ${statusNote ? `<p>${escapeHtml(statusNote)}</p>` : ""}
            </div>

            <div class="request-actions">
                <span class="request-status ${escapeHtml(request.status)}">${escapeHtml(statusLabel)}</span>
                ${
                    request.status === "pending"
                        ? `<button type="button" class="withdraw-button" data-id="${request.id}">Withdraw Request</button>`
                        : ""
                }
            </div>
        `;

        requestsList.appendChild(card);
    });

    document.querySelectorAll(".withdraw-button").forEach(btn => {
        btn.addEventListener("click", async () => {
            const requestId = Number(btn.dataset.id);
            btn.disabled = true;
            btn.textContent = "Withdrawing...";

            try {
                await apiFetch(`/requests/${requestId}/`, { method: "DELETE" });
                showToast("Request withdrawn.");
                await loadOutgoingRequests();
            } catch (err) {
                btn.disabled = false;
                btn.textContent = "Withdraw Request";
                showToast(err.message, "error");
            }
        });
    });
}

document.addEventListener("swapshelf:auth-changed", syncRequestsAuthView);

document.addEventListener("DOMContentLoaded", syncRequestsAuthView);
