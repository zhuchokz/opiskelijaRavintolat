const API_BASE_URL = 'https://media2.edu.metropolia.fi/restaurant';

const API = {
    async getRestaurants() {
        const response = await fetch(`${API_BASE_URL}/api/v1/restaurants`);
        if (!response.ok) throw new Error(`Server returned status code ${response.status}`);
        return await response.json();
    },
    async getDailyMenu(id, lang = 'fi') {
        return await fetch(`${API_BASE_URL}/api/v1/restaurants/daily/${id}/${lang}`);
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
    }
};

const state = {
    restaurants: [],
    filteredRestaurants: [],
    selectedRestaurantId: null,
    map: null,
    markers: [],
    token: null,
    user: null
};

const tbodyElement = document.getElementById('restaurant-tbody');
const dialogElement = document.getElementById('details-modal');
const authModal = document.getElementById('auth-modal');
const errorAlert = document.getElementById('error-alert');
const filterCityEl = document.getElementById('filter-city');
const filterCompanyEl = document.getElementById('filter-company');

function printErrorMessage(msg) {
    if (errorAlert) {
        errorAlert.textContent = msg;
        errorAlert.style.display = 'block';
    }
}

async function init() {
    initMap();
    setupEventListeners();

    try {
        if (errorAlert) errorAlert.style.display = 'none';
        const dataCollection = await API.getRestaurants();

        dataCollection.sort((a, b) => a.name.localeCompare(b.name, 'fi'));

        state.restaurants = dataCollection;
        state.filteredRestaurants = [...dataCollection];

        populateCityFilter();
        renderRestaurants();
        updateMapMarkers();
    } catch (error) {
        printErrorMessage(`Network Connection Failure: ${error.message}`);
    }
}

function initMap() {
    state.map = L.map('map').setView([60.1699, 24.9384], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap'
    }).addTo(state.map);
}

function populateCityFilter() {
    if (!filterCityEl) return;
    const cities = [...new Set(state.restaurants.map(r => r.city))].sort();
    cities.forEach(city => {
        const option = document.createElement('option');
        option.value = city;
        option.textContent = city;
        filterCityEl.appendChild(option);
    });
}

function renderRestaurants(closestId = null) {
    if (!tbodyElement) return;
    tbodyElement.innerHTML = '';

    state.filteredRestaurants.forEach(restaurant => {
        const tr = document.createElement('tr');
        tr.dataset.id = restaurant._id;

        if (restaurant._id === state.selectedRestaurantId) tr.classList.add('highlight');
        if (restaurant._id === closestId) tr.classList.add('closest');

        tr.innerHTML = `<td>${restaurant.name}</td><td>${restaurant.address}</td>`;

        tr.addEventListener('click', () => dispatchRowActivation(restaurant, tr));
        tbodyElement.appendChild(tr);
    });
}

function updateMapMarkers() {
    if (!state.map) return;
    state.markers.forEach(m => state.map.removeLayer(m));
    state.markers = [];

    state.filteredRestaurants.forEach(res => {
        if (res.location?.coordinates) {
            const [lng, lat] = res.location.coordinates;
            const marker = L.marker([lat, lng]).addTo(state.map);
            marker.bindPopup(`<b>${res.name}</b><br><small>Click table row for menu</small>`);

            marker.on('click', () => {
                const tr = document.querySelector(`tr[data-id="${res._id}"]`);
                dispatchRowActivation(res, tr);
            });
            state.markers.push(marker);
        }
    });
}

async function dispatchRowActivation(restaurant, rowRef) {
    state.selectedRestaurantId = restaurant._id;

    if (rowRef) {
        const activeRows = tbodyElement.querySelectorAll('tr');
        activeRows.forEach(r => r.classList.remove('highlight'));
        rowRef.classList.add('highlight');
    }

    if (restaurant.location?.coordinates && state.map) {
        const [lng, lat] = restaurant.location.coordinates;
        state.map.setView([lat, lng], 14);
    }

    if (!dialogElement) return;
    dialogElement.innerHTML = `<p>Loading menu...</p>`;
    dialogElement.showModal();

    try {
        const menuResponse = await API.getDailyMenu(restaurant._id, 'fi');
        let compiledMenuStructure = '<p><strong>Päivän Ruokalista (Today\'s Menu):</strong></p>';

        if (menuResponse.ok) {
            const menuPayload = await menuResponse.json();
            if (menuPayload.courses && menuPayload.courses.length > 0) {
                menuPayload.courses.forEach(dish => {
                    compiledMenuStructure += `
                        <p style="margin: 4px 0; padding-left: 5px; font-size: 0.9rem; border-left: 2px solid #ddd6fe;">
                          ${dish.name} <em>(${dish.diets || 'Standard'})</em> — <strong>${dish.price || 'N/A'}</strong>
                        </p>`;
                });
            } else {
                compiledMenuStructure += `<p>No courses scheduled for today.</p>`;
            }
        } else {
            compiledMenuStructure += `<p style="color: red;">Daily menu currently unavailable.</p>';`
        }

        dialogElement.innerHTML = `
          <h2>${restaurant.name}</h2>
          <p><strong>Address:</strong> ${restaurant.address}, ${restaurant.city}</p>
          <p><strong>Company:</strong> ${restaurant.company}</p>
          <hr style="border: none; border-top: 1px solid #ddd6fe; margin: 10px 0;">
          ${compiledMenuStructure}
          <button id="modal-close-trigger">Close</button>
        `;

        document.getElementById('modal-close-trigger').addEventListener('click', () => {
            dialogElement.close();
        });

    } catch (error) {
        dialogElement.innerHTML = `
          <h2>Error</h2>
          <p style="color: red;">Failed to fetch daily menu streams.</p>
          <button id="modal-close-trigger">Close</button>
        `;
        document.getElementById('modal-close-trigger').addEventListener('click', () => {
            dialogElement.close();
        });
    }
}

function filterRestaurants() {
    const city = filterCityEl ? filterCityEl.value : 'all';
    const company = filterCompanyEl ? filterCompanyEl.value : 'all';

    state.filteredRestaurants = state.restaurants.filter(res => {
        const matchCity = city === 'all' || res.city === city;
        const matchCompany = company === 'all' || res.company === company;
        return matchCity && matchCompany;
    });

    renderRestaurants();
    updateMapMarkers();
}

function findNearestRestaurant(lat, lng) {
    let closest = null;
    let minDistance = Infinity;

    state.restaurants.forEach(res => {
        if (res.location?.coordinates) {
            const [rLng, rLat] = res.location.coordinates;
            const dist = Math.hypot(lat - rLat, lng - rLng);
            if (dist < minDistance) {
                minDistance = dist;
                closest = res;
            }
        }
    });

    if (closest) {
        const tr = document.querySelector(`tr[data-id="${closest._id}"]`);
        dispatchRowActivation(closest, tr);
        renderRestaurants(closest._id);
    }
}

function setupEventListeners() {
    const safeListen = (id, event, callback) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, callback);
    };

    safeListen('filter-city', 'change', filterRestaurants);
    safeListen('filter-company', 'change', filterRestaurants);

    safeListen('btn-locate', 'click', () => {
        navigator.geolocation.getCurrentPosition(position => {
            const { latitude, longitude } = position.coords;
            if (state.map) {
                L.marker([latitude, longitude]).addTo(state.map).bindPopup('Sinä olet tässä').openPopup();
                findNearestRestaurant(latitude, longitude);
            }
        }, err => alert('Paikannus epäonnistui: ' + err.message));
    });

    safeListen('login-nav-btn', 'click', () => authModal && authModal.showModal());
    safeListen('auth-close-trigger', 'click', () => authModal && authModal.close());

    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    if (tabLogin && tabRegister && loginForm && registerForm) {
        tabLogin.addEventListener('click', () => {
            tabLogin.classList.add('active');
            tabRegister.classList.remove('active');
            loginForm.classList.remove('hidden');
            registerForm.classList.add('hidden');
        });

        tabRegister.addEventListener('click', () => {
            tabRegister.classList.add('active');
            tabLogin.classList.remove('active');
            registerForm.classList.remove('hidden');
            loginForm.classList.add('hidden');
        });
    }
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault(); 
            
            const regUsername = document.getElementById('reg-username').value;
            const regEmail = document.getElementById('reg-email').value;
            const regPassword = document.getElementById('reg-password').value;

            try {
                const res = await API.register(regUsername, regEmail, regPassword);
                
                if (res && res.data) {
                    alert(`Käyttäjätili luotu onnistuneesti! \nMessage: ${res.message}`);
                    
                    tabLogin.click();
                    
                    registerForm.reset();
                } else {
                    alert(res.message || 'Rekisteröinti epäonnistui! Tarkista tiedot.');
                }
            } catch (error) {
                console.error('Virhe rekisteröinnissä:', error);
                alert('Verkkovirhe rekisteröinnin aikana.');
            }
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const user = document.getElementById('login-username').value;
            const pass = document.getElementById('login-password').value;

            const res = await API.login(user, pass);
            if (res && res.token) {
                state.token = res.token;
                state.user = res.data;
                if (authModal) authModal.close();
                const loginNavBtn = document.getElementById('login-nav-btn');
                const userProfileNav = document.getElementById('user-profile-nav');
                const navUsername = document.getElementById('nav-username');
                if (loginNavBtn) loginNavBtn.classList.add('hidden');
                if (userProfileNav) userProfileNav.classList.remove('hidden');
                if (navUsername) navUsername.textContent = state.user.username;
                alert('Kirjautuminen onnistui!');
            } else {
                alert(res.message || 'Kirjautumisvirhe');
            }
        });
    }
}
window.addEventListener('DOMContentLoaded', init);