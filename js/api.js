// js/api.js
export const API_BASE_URL = 'https://media2.edu.metropolia.fi/restaurant';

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

    async register(username, email, password) {
        const response = await fetch(`${API_BASE_URL}/api/v1/users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });
        return await response.json();
    },

    async login(username, password) {
        const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        return await response.json();
    },

    async getUserByToken(token) {
        const response = await fetch(`${API_BASE_URL}/api/v1/users/token`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        if (!response.ok) throw new Error('Token invalid');
        return await response.json();
    },

    async updateProfile(token, updateData) {
        const response = await fetch(`${API_BASE_URL}/api/v1/users`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(updateData)
        });
        return await response.json();
    },

    async uploadAvatar(token, file) {
        const formData = new FormData();
        formData.append('avatar', file);

        const response = await fetch(`${API_BASE_URL}/api/v1/users/avatar`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: formData
        });
        return await response.json();
    }
};
