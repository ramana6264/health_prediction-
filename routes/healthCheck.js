const express = require("express");
const session = require("express-session");
const MedicalHistory = require("../models/MedicalHistory");
const {Symptom} = require("../models/disease");

const app = express();




app.get("/find-disease", (req, res) => {
    if (!req.session.user_id) return res.redirect("/login");
    const username = req.session.username 
    res.render("find-disease",{ username}); // Ensure this matches the file name in the views directory
});




// Ensure an index for faster symptom lookup
async function createIndexes() {
    try {
        await Symptom.collection.createIndex({ symptoms_name: 1 });
        console.log("Index created successfully");
    } catch (err) {
        console.error("Index creation failed:", err);
    }
}
createIndexes();


// Symptom.collection.createIndex({ symptoms_name: 1 });




// Middleware to check if user is logged in
const isAuthenticated = (req, res, next) => {
    if (!req.session.user_id) {
        return res.redirect("/login");  // Redirect to login if not authenticated
    }
    next(); // Allow the request to proceed if authenticated
};


// Find Disease API (Protected Route)
app.post("/find-disease", isAuthenticated, async (req, res) => {
    const { symptoms, health_data } = req.body;
    const user_id = req.session.user?.user_id;
    
    if (!symptoms || symptoms.length === 0) {
        return res.status(400).json({ message: "Please provide symptoms" });
    }
    
    try {
        let diseaseMap = new Map();
        let diseaseSymptoms = new Map();
        
        for (let symptom of symptoms) {
            function escapeRegex(string) {
                return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }            
            const cleanedSymptom = symptom.trim();
            const escapedSymptomRegex = escapeRegex(cleanedSymptom);
            
            const results = await Symptom.find({ 
                symptoms_name: { $regex: escapedSymptomRegex, $options: "i" } 
            });
        
            results.forEach(result => {
                const diseaseName = result.disease.disease_name;
                diseaseMap.set(diseaseName, (diseaseMap.get(diseaseName) || 0) + 1);
                
                if (!diseaseSymptoms.has(diseaseName)) {
                    diseaseSymptoms.set(diseaseName, new Set());
                }
                diseaseSymptoms.get(diseaseName).add(cleanedSymptom);
            });
        }
        
        
        let output = { message: "Diagnosis Result", primary_diseases: [] };
        
        if (diseaseMap.size > 0) {
            let maxMatches = Math.max(...diseaseMap.values());
            let primaryDiseases = [...diseaseMap.keys()].filter(disease => diseaseMap.get(disease) === maxMatches);
            
            output.primary_diseases = primaryDiseases.map(disease => ({
                disease_name: disease,
                matched_symptoms: [...diseaseSymptoms.get(disease)]
            }));
        }

        // Add doctor suggestion if more than 3 symptoms match one disease
        if (output.primary_diseases.length === 1 && symptoms.length > 3) {
            const matchedSymptoms = output.primary_diseases[0].matched_symptoms;
            if (matchedSymptoms.length >= 3) {
                output.doctor_visit_suggestion = "You have multiple symptoms matching a single disease. Please consult a doctor immediately.";
            }
        }

        // Get patient history (unchanged)
        console.log("User ID:", user_id);
        console.log("Querying Medical History for:", output.primary_diseases.map(d => d.disease_name));        
        let historyMatches = await MedicalHistory.find({
            user_id,
            disease_name: { $in: output.primary_diseases.map(d => d.disease_name) }
        });        
        console.log("Previous Disease History:", historyMatches); 

        if (historyMatches.length > 0) {
            output.previous_disease_history = historyMatches.map(hist => ({
                disease_name: hist.disease_name,
                previous_treatment: hist.treatment,
                status: hist.status
            }));
        } else {
            output.previous_disease_history = [];
        }

        // Symptom-based medicine recommendation (unchanged)
        let medicineRecommendations = [];
        const lowerSymptoms = symptoms.map(s => s.toLowerCase());

        if (
            lowerSymptoms.includes("cough") &&
            lowerSymptoms.includes("leg pain") &&
            lowerSymptoms.includes("low bp")
        ) {
            // Add `age` check only if `age` is defined in session or input
            const age = req.session.user?.age || 0;
            if (age > 60) {
                medicineRecommendations.push({ common_for_age: "It is common for your age." });
            }
            medicineRecommendations.push(
                { symptom: "Cough", medicine: "Cough Syrup" },
                { symptom: "Leg Pain", medicine: "Omni Gel" },
                { symptom: "Low BP", medicine: "Stepnid" }
            );
        }

        
        // Health data processing (unchanged)
        if (health_data) {
            let { stress_level, spO2, blood_pressure } = health_data;

            // Stress Level Advice (unchanged)
            if (stress_level) {
                stress_level = stress_level.toLowerCase();
                if (stress_level === "normal") {
                    output.stress_advice = "No medicine required.";
                } else if (stress_level === "medium") {
                    output.stress_advice = "Try breathing techniques, sleep more, and engage in physical activity.";
                } else if (stress_level === "high") {
                    output.stress_advice = "Consider yoga or visiting a psychologist.";
                }
            }

            // SpO2 Check (unchanged)
            if (typeof spO2 !== "undefined" && spO2 < 95) {  
                output.low_spO2_advice = "Quit smoking. If you smoke cigarettes. Breathe in fresh air.";
            }
        
            // Blood Pressure Check (unchanged)
            if (typeof blood_pressure !== "undefined" && blood_pressure < 90) {
                output.low_bp_advice = "Eat more fruits.";
            }
        }

        output.medicine_recommendations = medicineRecommendations;
        res.json(output);
    } catch (error) {
        console.error("Error:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});

module.exports = app;