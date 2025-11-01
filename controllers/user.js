const express = require("express");
// const db = require('../mysqlconnect');
const {Disease, Medicine, Symptom } = require('../models/disease');


async function userDisease(req, res)  {
  const { symptoms } = req.body; 

  if (!symptoms || symptoms.trim() === "") {
      return res.render("sympCker", { result: "Please enter symptoms." });
  }

  let symptomList = symptoms.split(",").map(s => s.trim());
  let diseaseMap = new Map();
  let diseaseSymptoms = new Map();
  let unmatchedSymptoms = {};

  try {
      for (let symptom of symptomList) {
          const results = await Symptom.find({
              symptoms_name: { $regex: `^${symptom}$`, $options: "i" }
          });

          if (results.length === 0) {
              unmatchedSymptoms[symptom] = ["No disease found"];
          } else {
              results.forEach(result => {
                  const diseaseName = result.disease.disease_name;
                  diseaseMap.set(diseaseName, (diseaseMap.get(diseaseName) || 0) + 1);

                  if (!diseaseSymptoms.has(diseaseName)) {
                      diseaseSymptoms.set(diseaseName, new Set());
                  }
                  diseaseSymptoms.get(diseaseName).add(symptom);
              });
          }
      }

      if (diseaseMap.size === 0) {
          return res.render("sympCker", { result: "No matching disease found." });
      }

      let maxMatches = 0;
      let primaryDiseases = [];

      diseaseMap.forEach((matchCount, disease) => {
          if (matchCount > maxMatches) {
              maxMatches = matchCount;
              primaryDiseases = [disease];
          } else if (matchCount === maxMatches) {
              primaryDiseases.push(disease);
          }
      });

      let diseaseDetails = primaryDiseases.map(disease => ({
          disease_name: disease,
          matched_symptoms: [...diseaseSymptoms.get(disease)]
      }));

      res.render("sympcker", { result: diseaseDetails });

  } catch (error) {
      console.error("Error:", error);
      res.render("sympcker", { result: "Internal server error." });
  }
};




async function userMedicine(req, res)  {
  const diseaseName = req.body.disease_name;
  try {
    const disease = await Disease.findOne({ disease_name: diseaseName });
    if (!disease) {
      return res.render('tablet', { medicine: null, error: 'No disease found.' });
    }
    const medicine = await Medicine.findOne({ disease_id: disease.disease_id });
    if (medicine) {
      res.render('tablet', { medicine, error: null });
    } else {
      res.render('tablet', { medicine: null, error: 'No medicine found for this disease.' });
    }
  } catch (err) {
    res.render('tablet', { medicine: null, error: 'Error retrieving data.' });
  }
};


module.exports = {
     userDisease,
     userMedicine,
        // chatBot,
        // history
     };