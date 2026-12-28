const bookGrid = document.getElementById("bookGrid");
const searchInput = document.getElementById("searchInput");

let pendingRequestBookIds = new Set();
let searchTimer = null;

async function loadPendingSentRequests() {
    pendingRequestBookIds = new Set();
    if (!getAuthToken()) return;

    try {
        const sent = await apiFetch("/requests/?role=sent");
        sent.forEach(req => {
            if (req.status === "pending") {
                pendingRequestBookIds.add(req.book);
            }
        });
    } catch {
        // Ignore if session expired
    }
}

async function fetchAndRenderBooks(searchTerm = "") {
    bookGrid.innerHTML = `<div class="state-message">Loading available books...</div>`;

    try {
        await loadPendingSentRequests();
        const query = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : "";
        const books = await apiFetch(`/books/${query}`);
        displayBooks(books);
    } catch (err) {
        bookGrid.innerHTML = `<div class="state-message">Could not load books: ${escapeHtml(err.message)}</div>`;
    }
}

function displayBooks(books) {
    bookGrid.innerHTML = "";

    if (!books || books.length === 0) {
        bookGrid.innerHTML = `
            <div class="state-message">
                No available books found. Try another search or list a book in <a href="my-books.html">My Books</a>!
            </div>
        `;
        return;
    }

    const currentUser = getCurrentUser();

    books.forEach(book => {
        const bookCard = document.createElement("article");
        bookCard.className = "book-card";

        const isMyBook = currentUser && book.owner_id === currentUser.id;
        const alreadyRequested = pendingRequestBookIds.has(book.id);

        let buttonText = "Request Book";
        let disabledAttr = "";
        if (isMyBook) {
            buttonText = "Your Book";
            disabledAttr = "disabled";
        } else if (alreadyRequested) {
            buttonText = "Request Pending";
            disabledAttr = "disabled";
        }

        bookCard.innerHTML = `
            <div class="book-cover-wrap">
                ${buildCoverMarkup(book)}
            </div>

            <div class="book-info">
                <div class="book-meta-row">
                    <span class="book-condition">${escapeHtml(book.condition)}</span>
                </div>
                <h3>${escapeHtml(book.title)}</h3>
                <p class="book-author">by ${escapeHtml(book.author)}</p>
                <p class="book-owner">Listed by @${escapeHtml(book.owner_username)}</p>

                <button
                    type="button"
                    class="request-button"
                    data-book-id="${book.id}"
                    ${disabledAttr}
                >
                    ${buttonText}
                </button>
            </div>
        `;

        bookGrid.appendChild(bookCard);
    });

    document.querySelectorAll(".request-button:not(:disabled)").forEach(button => {
        button.addEventListener("click", () => {
            handleSendRequest(Number(button.dataset.bookId), button);
        });
    });
}

async function handleSendRequest(bookId, button) {
    if (!getAuthToken()) {
        showToast("Please log in or register to request a book.", "error");
        openAuthModal("login");
        return;
    }

    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = "Sending...";

    try {
        await apiFetch("/requests/", {
            method: "POST",
            body: JSON.stringify({ book_id: bookId }),
        });
        pendingRequestBookIds.add(bookId);
        button.textContent = "Request Pending";
        showToast("Your book request has been sent!");
    } catch (err) {
        button.disabled = false;
        button.textContent = originalText;
        showToast(err.message, "error");
    }
}

searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        fetchAndRenderBooks(searchInput.value.trim());
    }, 250);
});

document.addEventListener("swapshelf:auth-changed", () => {
    fetchAndRenderBooks(searchInput.value.trim());
});

document.addEventListener("DOMContentLoaded", () => {
    fetchAndRenderBooks();
});
