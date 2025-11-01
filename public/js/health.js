document.addEventListener("DOMContentLoaded", async () => {
    const temperatureInput = document.getElementById("temperature");
    const locationInput = document.getElementById("location");

    // 🔹 Get Location & Temperature
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (position) => {
            const { latitude, longitude } = position.coords;
            locationInput.value = `Lat: ${latitude}, Lon: ${longitude}`;

            // Fetch Temperature from OpenWeatherMap API
            const apiKey = "625be77f5ba12f0c3413897676e78cd3";  // Replace with real API key
            const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&units=metric&appid=${apiKey}`;
            
            try {
                const response = await fetch(weatherUrl);
                const data = await response.json();
                temperatureInput.value = `${data.main.temp} °C`;
            } catch (error) {
                console.error("Weather API Error:", error);
                temperatureInput.value = "Error fetching temperature";
            }
        }, 
        (error) => {
            console.error("Geolocation Error:", error);
            locationInput.value = "Location access denied";
        });
    } else {
        locationInput.value = "Geolocation not supported";
    }

    // 🔹 Submit Form Data to Backend
    document.getElementById("healthForm").addEventListener("submit", function (event) {
        event.preventDefault();

        const healthData = {
            symptoms: document.getElementById("symptoms").value,
            bloodPressure: document.getElementById("bloodPressure").value,
            heartRate: document.getElementById("heartRate").value,
            temperature: document.getElementById("temperature").value,
            location: document.getElementById("location").value
        };

        console.log("Submitting Health Data:", healthData);  // ✅ Debugging Log

        fetch("/user/health-check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(healthData)
        })
        .then(response => response.json())
        .then(data => {
            document.getElementById("result").innerText = `Prediction: ${data.prediction}`;
        })
        .catch(error => console.error("Error:", error));
    });
});
