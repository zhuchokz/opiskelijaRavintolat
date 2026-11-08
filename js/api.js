// js/api.js
const API_BASE_URL = 'https://media2.edu.metropolia.fi/restaurant';

export const API = {
    async getRestaurants() {
        const response = await fetch(`${API_BASE_URL}/api/v1/restaurants`);
        if (!response.ok) throw new Error(`Status ${response.status}`);
        return await response.json();
    },

    async getDailyMenu(id, lang = 'fi') {
        return await fetch(`${API_BASE_URL}/api/v1/restaurants/daily/${id}/${lang}`);
    },
    async getWeeklyMenu(id, lang = 'fi') {
        return await fetch(`${API_BASE_URL}/api/v1/restaurants/weekly/${id}/${lang}`);
    },

    async login(username, password) {
        const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })

        });
        return await response.json();
    },
    async updateProfile(token, favouriteRestaurant) {
        const response = await fetch(`${API_BASE_URL}/api/v1/users`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ favouriteRestaurant })
        });
        return await response.json();
    }

};
