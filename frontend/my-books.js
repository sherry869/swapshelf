const authGate = document.getElementById("myBooksAuthGate");
const contentSection = document.getElementById("myBooksContent");
const addBookForm = document.getElementById("addBookForm");
const addBookSubmitBtn = document.getElementById("addBookSubmitBtn");
const myBooksGrid = document.getElementById("myBooksGrid");
const incomingRequestsList = document.getElementById("incomingRequestsList");

function syncMyBooksAuthView() {
    const isLoggedIn = Boolean(getAuthToken() && getCurrentUser());
    authGate.style.display = isLoggedIn ? "none" : "block";
    contentSection.style.display = isLoggedIn ? "block" : "none";

    if (isLoggedIn) {
        loadMyBooks();
        loadIncomingRequests();
    }
}

async function loadMyBooks() {
    myBooksGrid.innerHTML = `<div class="state-message">Loading your listed books...</div>`;
    try {
        const books = await apiFetch("/books/mine/");
        displayMyBooks(books);
    } catch (err) {
        myBooksGrid.innerHTML = `<div class="state-message">Could not load your books: ${escapeHtml(err.message)}</div>`;
    }
}

function displayMyBooks(books) {
    myBooksGrid.innerHTML = "";

    if (!books || books.length === 0) {
        myBooksGrid.innerHTML = `<div class="state-message">You haven't listed any books yet. Use the form above to add one!</div>`;
        return;
    }

    books.forEach(book => {
        const card = document.createElement("article");
        card.className = "book-card";

        card.innerHTML = `
            <div class="book-cover-wrap">
                ${buildCoverMarkup(book)}
            </div>
            <div class="book-info">
                <div class="book-meta-row">
                    <span class="book-condition">${escapeHtml(book.condition)}</span>
                    <span class="book-status-badge ${escapeHtml(book.status)}">${escapeHtml(book.status)}</span>
                </div>
                <h3>${escapeHtml(book.title)}</h3>
                <p class="book-author">by ${escapeHtml(book.author)}</p>
                ${
                    book.status === "available"
                        ? `<button type="button" class="btn btn-danger delete-book-button" data-book-id="${book.id}">Remove Listing</button>`
                        : ""
                }
            </div>
        `;

        myBooksGrid.appendChild(card);
    });

    document.querySelectorAll(".delete-book-button").forEach(button => {
        button.addEventListener("click", async () => {
            const bookId = Number(button.dataset.bookId);
            button.disabled = true;
            try {
                await apiFetch(`/books/${bookId}/`, { method: "DELETE" });
                showToast("Book listing removed.");
                await loadMyBooks();
                await loadIncomingRequests();
            } catch (err) {
                button.disabled = false;
                showToast(err.message, "error");
            }
        });
    });
}

async function loadIncomingRequests() {
    incomingRequestsList.innerHTML = `<div class="state-message">Loading incoming requests...</div>`;
    try {
        const incoming = await apiFetch("/requests/?role=received");
        displayIncomingRequests(incoming);
    } catch (err) {
        incomingRequestsList.innerHTML = `<div class="state-message">Could not load incoming requests: ${escapeHtml(err.message)}</div>`;
    }
}

function displayIncomingRequests(incoming) {
    incomingRequestsList.innerHTML = "";

    if (!incoming || incoming.length === 0) {
        incomingRequestsList.innerHTML = `<div class="state-message">No incoming requests yet.</div>`;
        return;
    }

    incoming.forEach(request => {
        const card = document.createElement("article");
        card.className = "request-card";

        let actionHtml = `<span class="request-status ${escapeHtml(request.status)}">${escapeHtml(request.status)}</span>`;

        if (request.status === "pending") {
            actionHtml = `
                <span class="request-status pending">Pending</span>
                <button type="button" class="accept-button" data-id="${request.id}">Accept</button>
                <button type="button" class="decline-button" data-id="${request.id}">Decline</button>
            `;
        } else if (request.status === "accepted") {
            actionHtml = `
                <span class="request-status accepted">Accepted</span>
                <button type="button" class="complete-button" data-id="${request.id}">Mark as Completed</button>
            `;
        }

        card.innerHTML = `
            <div>
                <h3>${escapeHtml(request.book_title)}</h3>
                <p>by ${escapeHtml(request.book_author)} &middot; Requested by <strong>@${escapeHtml(request.requester_username)}</strong></p>
            </div>
            <div class="request-actions">
                ${actionHtml}
            </div>
        `;

        incomingRequestsList.appendChild(card);
    });

    document.querySelectorAll(".accept-button").forEach(btn => {
        btn.addEventListener("click", () => handleRequestAction(btn.dataset.id, "accept", btn));
    });

    document.querySelectorAll(".decline-button").forEach(btn => {
        btn.addEventListener("click", () => handleRequestAction(btn.dataset.id, "decline", btn));
    });

    document.querySelectorAll(".complete-button").forEach(btn => {
        btn.addEventListener("click", () => handleRequestAction(btn.dataset.id, "complete", btn));
    });
}

async function handleRequestAction(requestId, action, button) {
    button.disabled = true;
    try {
        await apiFetch(`/requests/${requestId}/${action}/`, { method: "POST" });
        const messages = {
            accept: "Request accepted! The book is now reserved.",
            decline: "Request declined.",
            complete: "Exchange marked as completed!",
        };
        showToast(messages[action] || "Updated!");
        await Promise.all([loadMyBooks(), loadIncomingRequests()]);
    } catch (err) {
        button.disabled = false;
        showToast(err.message, "error");
    }
}

addBookForm.addEventListener("submit", async event => {
    event.preventDefault();

    const title = document.getElementById("bookTitle").value.trim();
    const author = document.getElementById("bookAuthor").value.trim();
    const condition = document.getElementById("bookCondition").value;
    const coverUrl = document.getElementById("bookCoverUrl").value.trim();

    addBookSubmitBtn.disabled = true;
    addBookSubmitBtn.textContent = "Adding...";

    try {
        await apiFetch("/books/", {
            method: "POST",
            body: JSON.stringify({
                title,
                author,
                condition,
                cover_url: coverUrl,
            }),
        });
        addBookForm.reset();
        showToast("Book added to SwapShelf!");
        await loadMyBooks();
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        addBookSubmitBtn.disabled = false;
        addBookSubmitBtn.textContent = "Add Book";
    }
});

document.addEventListener("swapshelf:auth-changed", syncMyBooksAuthView);

document.addEventListener("DOMContentLoaded", syncMyBooksAuthView);
