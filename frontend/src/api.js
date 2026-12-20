
import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
    headers: {
        "Content-Type": "application/json"
    },
    timeout: 15000
});

// Attach JWT token to every request.
api.interceptors.request.use(
    config => {
        const token = localStorage.getItem("token");

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    error => Promise.reject(error)
);

// Handle common API errors.
api.interceptors.response.use(
    response => response,
    error => {
        if (error.response?.status === 401) {
            // Remove expired or invalid login credentials.
            localStorage.removeItem("token");
            localStorage.removeItem("user");

            // Redirect to login if the user is not already there.
            if (window.location.pathname !== "/login") {
                window.location.href = "/login";
            }
        }

        return Promise.reject(error);
    }
);

export default api;
