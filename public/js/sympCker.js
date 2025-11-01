function checkDisease() {
    const symptom = document.getElementById("symptomInput").value;

    fetch("/user/diseases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symptoms: symptom })
    })
    .then(response => response.json())
    .then(data => {
        const resultContainer = document.getElementById("result");
        resultContainer.innerHTML = ""; // Clear previous results

        if (data.diseases && data.diseases.length > 0) {
            data.diseases.forEach(disease => {
                const diseaseElement = document.createElement("div");
                diseaseElement.innerHTML = `
                    <h2>Disease: ${disease.name}</h2>
                    <p>Cause: ${disease.cause}</p>
                `;
                resultContainer.appendChild(diseaseElement);
            });
        } else {
            resultContainer.innerHTML = "<p>No matching diseases found.</p>";
        }

        resultContainer.style.display = "block";
    })
    .catch(error => console.error("Error:", error));
}

function closePopup() {
    document.getElementById("result").style.display = "none";
}
