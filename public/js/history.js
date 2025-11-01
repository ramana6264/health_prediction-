document.addEventListener("DOMContentLoaded", () => {
    const historyForm = document.getElementById("historyForm");

    if (historyForm) {
        historyForm.addEventListener("submit", function (event) {
            event.preventDefault();

            const data = {
                disease_name: document.getElementById("disease_name").value,
                diagnosis_date: document.getElementById("diagnosis_date").value,
                treatment: document.getElementById("treatment").value,
                status: document.getElementById("status").value
            };

            fetch("/save-history", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            })
            .then(response => response.json())
            .then(data => {
                document.getElementById("message").innerText = data.message;
                historyForm.reset();
            })
            .catch(error => {
                console.error("Error:", error);
                document.getElementById("message").innerText = "An error occurred. Please try again.";
            });
        });
    }

    const viewBtn = document.getElementById("viewHistoryBtn");
    if (viewBtn) {
        viewBtn.addEventListener("click", () => {
            const historyList = document.getElementById("historyList");
            if (historyList.style.display === "none") {
                historyList.style.display = "block";
            } else {
                historyList.style.display = "none";
            }
        });
    }
});
