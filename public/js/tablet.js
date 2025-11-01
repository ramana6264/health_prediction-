document.addEventListener("DOMContentLoaded", function() {
    document.getElementById("recommend-btn").addEventListener("click", function() {
        let disease = document.getElementById("disease-select").value;
        let resultBox = document.getElementById("result");

        // Sample disease-medicine database
        const medicineDatabase = {
            "fever": "Paracetamol, Ibuprofen",
            "cold": "Antihistamines, Vitamin C, Decongestants",
            "diabetes": "Metformin, Insulin Therapy",
            "hypertension": "Amlodipine, Losartan, Beta Blockers",
            "headache": "Aspirin, Acetaminophen",
            "cough": "Dextromethorphan, Honey, Ginger Tea",
            "stomach pain": "Antacids, Omeprazole, Peppermint Tea"
        };

        // Check if a disease is selected
        if (disease) {
            resultBox.innerHTML = `Recommended Medicines: <strong>${medicineDatabase[disease]}</strong>`;
        } else {
            resultBox.innerHTML = `<span style="color:red;">Please select a disease.</span>`;
        }
    });
});
