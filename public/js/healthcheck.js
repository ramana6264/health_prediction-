document.getElementById("diseaseForm").addEventListener("submit", async function(event) {
    event.preventDefault();
    
    const symptoms = document.getElementById("symptoms").value.split(",").map(s => s.trim());
    const stress_level = document.getElementById("stress_level").value;

    // Handling empty SpO2 and Blood Pressure inputs
    const spO2Input = document.getElementById("spO2").value;
    const bloodPressureInput = document.getElementById("blood_pressure").value;

    const spO2 = spO2Input ? parseInt(spO2Input, 10) : undefined;
    const blood_pressure = bloodPressureInput ? parseInt(bloodPressureInput, 10) : undefined;

    const health_data = { stress_level };
    if (spO2 !== undefined) health_data.spO2 = spO2;
    if (blood_pressure !== undefined) health_data.blood_pressure = blood_pressure;

    const response = await fetch("/find-disease", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symptoms, health_data })
    });

    const data = await response.json();
    const resultDiv = document.getElementById("result");
    resultDiv.classList.remove("hidden");

    const outputDiv = document.getElementById("output");
    outputDiv.innerHTML = ''; // Clear previous result

    // Display Primary Diseases with S.No
    if (data.primary_diseases.length > 0) {
        let diseaseTable = `<table border="1">
            <tr>
                <th>S.No</th>
                <th>Disease Name</th>
                <th>Matched Symptoms</th>
            </tr>`;
        
        data.primary_diseases.forEach((disease, index) => {
            diseaseTable += `<tr>
                <td>${index + 1}</td>
                <td>${disease.disease_name}</td>
                <td>${disease.matched_symptoms.join(", ")}</td>
            </tr>`;
        });

        diseaseTable += `</table>`;
        outputDiv.innerHTML += diseaseTable;
    } else {
        outputDiv.innerHTML += '<p>No disease detected.</p>';
    }

    // Display Previous Disease History
    if (data.previous_disease_history && data.previous_disease_history.length > 0) {
        let historyTable = `<table border="1">
            <tr>
                <th>S.No</th>
                <th>Previous Disease</th>
                <th>Treatment</th>
                <th>Status</th>
            </tr>`;

        data.previous_disease_history.forEach((hist, index) => {
            historyTable += `<tr>
                <td>${index + 1}</td>
                <td>${hist.disease_name}</td>
                <td>${hist.previous_treatment}</td>
                <td>${hist.status}</td>
            </tr>`;
        });

        historyTable += `</table>`;
        outputDiv.innerHTML += historyTable;
    } else {
        outputDiv.innerHTML += '<p>No previous disease history available.</p>';
    }

    // Display Stress Advice in a separate box
    if (data.stress_advice) {
        outputDiv.innerHTML += `
            <div class="advice-box stress-box">
                <h3>Stress Advice</h3>
                <p>${data.stress_advice}</p>
            </div>`;
    }

    // Display SpO2 Advice in a separate box
    if (data.low_spO2_advice) {
        outputDiv.innerHTML += `
            <div class="advice-box spo2-box">
                <h3>SpO2 Advice</h3>
                <p>${data.low_spO2_advice}</p>
            </div>`;
    }

    // Display Blood Pressure Advice in a separate box
    if (data.low_bp_advice) {
        outputDiv.innerHTML += `
            <div class="advice-box bp-box">
                <h3>Blood Pressure Advice</h3>
                <p>${data.low_bp_advice}</p>
            </div>`;
    }

    // Display Medicine Recommendations
    if (data.medicine_recommendations && data.medicine_recommendations.length > 0) {
        let medicineTable = `<table border="1">
            <tr>
                <th>S.No</th>
                <th>Medicine</th>
            </tr>`;

        data.medicine_recommendations.forEach((medicine, index) => {
            medicineTable += `<tr>
                <td>${index + 1}</td>
                <td>${medicine.medicine || medicine.common_for_age}</td>
            </tr>`;
        });

        medicineTable += `</table>`;
        outputDiv.innerHTML += medicineTable;
    }
    if (data.doctor_visit_suggestion) {
        outputDiv.innerHTML += `
            <div class="advice-box urgent-box" style="background-color: #ffe0e0; color: red; padding: 10px; border: 2px solid red; margin-top: 20px;">
                <h3>Urgent Advice</h3>
                <p>${data.doctor_visit_suggestion}</p>
            </div>`;
    }
    
});

