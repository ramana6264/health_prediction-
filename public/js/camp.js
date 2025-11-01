// script.js
document.addEventListener("DOMContentLoaded", function() {
    const campList = document.getElementById("camp-list");
    const visitForm = document.getElementById("visit-form");

    const camps = [
        "Village Health Camp - July 10, 2025",
        "Remote Area Checkup - August 5, 2025",
        "Community Health Drive - September 12, 2025"
    ];

    camps.forEach(camp => {
        let li = document.createElement("li");
        li.textContent = camp.replace(/\./g, "");
        campList.appendChild(li);
    });

    visitForm.addEventListener("submit", function(event) {
        event.preventDefault();
        alert("Your visit request has been submitted!");
        visitForm.reset();
    });
});
