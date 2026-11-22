import { API, API_BASE_URL } from './api.js';

const state = {
    restaurants: [],
    filteredRestaurants: [],
    selectedRestaurantId: null,
    map: null,
    markers: [],
    token: localStorage.getItem('authToken') || null,
    user: null,
    favorites: JSON.parse(localStorage.getItem('favouriteRestaurants')) || []
};

const tbodyElement = document.getElementById('restaurant-tbody');
const dialogElement = document.getElementById('details-modal');
const authModal = document.getElementById('auth-modal');
const profileModal = document.getElementById('profile-modal');
const errorAlert = document.getElementById('error-alert');
const filterCityEl = document.getElementById('filter-city');
const filterCompanyEl = document.getElementById('filter-company');
const filterFavoritesEl = document.getElementById('filter-favorites');

function printErrorMessage(msg) {
    if (errorAlert) {
        errorAlert.textContent = msg;
        errorAlert.style.display = 'block';
    }
}

function updateAuthUI() {
    const loginNavBtn = document.getElementById('login-nav-btn');
    const userProfileNav = document.getElementById('user-profile-nav');
    const navUsername = document.getElementById('nav-username');
    const navAvatar = document.getElementById('nav-avatar');
    const profileAvatarPreview = document.getElementById('profile-avatar-preview');
    const favDisplay = document.getElementById('fav-restaurant-display');
    const favFilterBar = document.getElementById('favorites-filter-bar');
    const thFavorite = document.getElementById('th-favorite');

    const isLoggedIn = Boolean(state.user && state.token);

    if (isLoggedIn) {
        loginNavBtn?.classList.add('hidden');
        userProfileNav?.classList.remove('hidden');
        favFilterBar?.classList.remove('hidden');
        thFavorite?.classList.remove('hidden');

        if (navUsername) navUsername.textContent = state.user.username;

        if (state.user.avatar) {
            const avatarUrl = state.user.avatar.startsWith('http')
                ? state.user.avatar
                : `${API_BASE_URL}/uploads/${state.user.avatar}`;
            if (navAvatar) {
                navAvatar.src = avatarUrl;
                navAvatar.classList.remove('hidden');
            }
            if (profileAvatarPreview) {
                profileAvatarPreview.src = avatarUrl;
                profileAvatarPreview.classList.remove('hidden');
            }
        }

        if (state.user.favouriteRestaurant && !state.favorites.includes(state.user.favouriteRestaurant)) {
            state.favorites.push(state.user.favouriteRestaurant);
            localStorage.setItem('favouriteRestaurants', JSON.stringify(state.favorites));
        }

        if (favDisplay) {
            const favRest = state.restaurants.find(r => r._id === state.user.favouriteRestaurant);
            favDisplay.textContent = favRest
                ? `Suosikkiravintola: ${favRest.name}`
                : 'Suosikkiravintola: Ei valittu';
        }
    } else {
        loginNavBtn?.classList.remove('hidden');
        userProfileNav?.classList.add('hidden');
        navAvatar?.classList.add('hidden');
        favFilterBar?.classList.add('hidden');
        thFavorite?.classList.add('hidden');

        if (filterFavoritesEl && filterFavoritesEl.checked) {
            filterFavoritesEl.checked = false;
            filterRestaurants();
        }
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

        if (state.token) {
            try {
                state.user = await API.getUserByToken(state.token);
            } catch {
                state.token = null;
                localStorage.removeItem('authToken');
            }
        }

        updateAuthUI();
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

    setTimeout(() => state.map.invalidateSize(), 100);
}
function populateCityFilter() {
    if (!filterCityEl) return;
    const cities = [...new Set(state.restaurants.map(r => r.city).filter(Boolean))].sort();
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

    const isLoggedIn = Boolean(state.user && state.token);

    state.filteredRestaurants.forEach(restaurant => {
        const tr = document.createElement('tr');
        tr.dataset.id = restaurant._id;

        if (restaurant._id === state.selectedRestaurantId) tr.classList.add('highlight');
        if (restaurant._id === closestId) tr.classList.add('closest');

        const isFav = isLoggedIn && (state.favorites.includes(restaurant._id) || state.user?.favouriteRestaurant === restaurant._id);
        if (isFav) tr.classList.add('favorite');

        const starSymbol = isFav ? '★' : '☆';

        tr.innerHTML = `
            <td>${restaurant.name}</td>
            <td>${restaurant.address}</td>
            ${isLoggedIn ? `<td class="star-cell"><span class="star-click">${starSymbol}</span></td>` : ''}
        `;

        if (isLoggedIn) {
            const starEl = tr.querySelector('.star-click');
            starEl?.addEventListener('click', async (e) => {
                e.stopPropagation();

                const index = state.favorites.indexOf(restaurant._id);
                if (index === -1) {
                    state.favorites.push(restaurant._id);
                } else {
                    state.favorites.splice(index, 1);
                }
                localStorage.setItem('favouriteRestaurants', JSON.stringify(state.favorites));

                try {
                    const updated = await API.updateProfile(state.token, { favouriteRestaurant: restaurant._id });
                    if (updated?.data) {
                        state.user = updated.data;
                        updateAuthUI();
                    }
                } catch (err) {
                    console.error('Suosikin tallennus epäonnistui:', err);
                }

                filterRestaurants();
            });
        }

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
            marker.bindPopup(`<b>${res.name}</b><br><small>Klikkaa riviä tai merkkiä</small>`);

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

    dialogElement.innerHTML = `
      <h2>${restaurant.name}</h2>
      <p><strong>Osoite:</strong> ${restaurant.address}, ${restaurant.city}</p>
      <p><strong>Ketju:</strong> ${restaurant.company}</p>
      
      <div class="menu-tabs" style="margin: 15px 0; display: flex; gap: 10px;">
        <button id="btn-daily-menu" class="active" style="padding: 8px 14px; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">Päivän ruokalista</button>
        <button id="btn-weekly-menu" style="padding: 8px 14px; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">Viikon ruokalista</button>
      </div>
      
      <div id="menu-content-area"><p>Ladataan ruokalistaa</p></div>
      
      <hr style="border: none; border-top: 1px solid #ddd6fe; margin: 15px 0;">
      <button id="modal-close-trigger">Sulje</button>
    `;

    dialogElement.showModal();

    const contentArea = document.getElementById('menu-content-area');
    const btnDaily = document.getElementById('btn-daily-menu');
    const btnWeekly = document.getElementById('btn-weekly-menu');

    function setActiveTab(activeBtn) {
        [btnDaily, btnWeekly].forEach(btn => {
            btn.style.background = '#eee';
            btn.style.color = '#1f2937';
        });
        activeBtn.style.background = '#6d28d9';
        activeBtn.style.color = '#ffffff';
    }

    async function loadDaily() {
        setActiveTab(btnDaily);
        contentArea.innerHTML = '<p>Ladataan päivän ruokalistaa...</p>';
        try {
            const menuResponse = await API.getDailyMenu(restaurant._id, 'fi');
            let compiled = '';
            if (menuResponse.ok) {
                const menuPayload = await menuResponse.json();
                if (menuPayload.courses && menuPayload.courses.length > 0) {
                    menuPayload.courses.forEach(dish => {
                        compiled += `
                            <p style="margin: 6px 0; padding-left: 8px; font-size: 0.9rem; border-left: 2px solid #ddd6fe;">
                              ${dish.name} <em>(${dish.diets || 'Standard'})</em> — <strong>${dish.price || 'N/A'}</strong>
                            </p>`;
                    });
                } else {
                    compiled += `<p>Ei ruokalistaa tälle päivälle.</p>`;
                }
            } else {
                compiled += `<p style="color: red;">Päivän ruokalista ei ole saatavilla.</p>`;
            }
            contentArea.innerHTML = compiled;
        } catch (err) {
            contentArea.innerHTML = `<p style="color: red;">Virhe ladattaessa päivän ruokalistaa.</p>`;
        }
    }
    async function loadWeekly() {
        setActiveTab(btnWeekly);
        contentArea.innerHTML = 'Ladataan viikon ruokalistaa...';
        try {
            const menuResponse = await API.getWeeklyMenu(restaurant._id, 'fi');
            let compiled = '';
            if (menuResponse.ok) {
                const menuPayload = await menuResponse.json();
                if (menuPayload.days && menuPayload.days.length > 0) {
                    menuPayload.days.forEach(day => {
                        compiled += `<h3 style="margin-top: 15px; font-size: 1rem; color: #4c1d95;">${day.date || 'Päivämäärä puuttuu'}</h3>`;
                        if (day.courses && day.courses.length > 0) {
                            day.courses.forEach(dish => {
                                compiled += `<p style="margin: 4px 0 4px 10px; padding-left: 8px; font-size: 0.9rem; border-left: 2px solid #c084fc;"> ${dish.name} <em>(${dish.diets || 'Standard'})</em> — <strong>${dish.price || 'N/A'}</strong> </p>`;
                            });
                        } else {
                            compiled += `<p style="margin-left: 10px; font-style: italic; color: #666;">Ei ruokia ilmoitettu.</p>`;
                        }
                    });
                } else {
                    compiled += `<p>Ei viikon ruokalistaa saatavilla.</p>`;
                }
            } else {
                compiled += `<p style="color: red;">Viikon ruokalista ei ole saatavilla.</p>`;
            }
            contentArea.innerHTML = compiled;
        } catch (e) {
            contentArea.innerHTML = `<p style="color: red;">Virhe ladattaessa viikon ruokalistaa.</p>`;
        }
    }
    btnDaily.addEventListener('click', loadDaily);
    btnWeekly.addEventListener('click', loadWeekly);
    document.getElementById('modal-close-trigger').addEventListener('click', () => {
        dialogElement.close();
    });
    await loadDaily();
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
function filterRestaurants() {
    const city = filterCityEl ? filterCityEl.value : 'all';
    const company = filterCompanyEl ? filterCompanyEl.value : 'all';
    const isLoggedIn = Boolean(state.user && state.token);
    const onlyFavorites = isLoggedIn && filterFavoritesEl ? filterFavoritesEl.checked : false;

    state.filteredRestaurants = state.restaurants.filter(res => {
        const matchCity = city === 'all' || res.city === city;
        const matchCompany = company === 'all' || res.company === company;
        const isFav = state.favorites.includes(res._id) || state.user?.favouriteRestaurant === res._id;
        const matchFav = !onlyFavorites || isFav;

        return matchCity && matchCompany && matchFav;
    });

    renderRestaurants();
    updateMapMarkers();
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
                findNearestRestaurant(latitude, longitude);
            }
        }, err => alert('Paikannus epäonnistui: ' + err.message));
    });
    safeListen('login-nav-btn', 'click', () => authModal?.showModal());
    safeListen('auth-close-trigger', 'click', () => authModal?.close());
    safeListen('profile-nav-btn', 'click', () => {
        if (state.user) {
            document.getElementById('edit-username').value = state.user.username || '';
            document.getElementById('edit-email').value = state.user.email || '';
            updateAuthUI();
            profileModal?.showModal();
        }
    });
    safeListen('profile-close-trigger', 'click', () => profileModal?.close());
    safeListen('logout-btn', 'click', () => {
        state.token = null;
        state.user = null;
        localStorage.removeItem('authToken');
        updateAuthUI();
        renderRestaurants();
    });
    safeListen('filter-favorites', 'change', filterRestaurants);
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
                    alert('Käyttäjätili luotu onnistuneesti!\n' + (res.message || ''));
                    tabLogin.click();
                    registerForm.reset();
                } else {
                    alert(res.message || 'Rekisteröinti epäonnistui!');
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
            try {
                const res = await API.login(user, pass);
                if (res && res.token) {
                    state.token = res.token;
                    state.user = res.data;
                    localStorage.setItem('authToken', res.token);
                    authModal?.close();
                    updateAuthUI();
                    renderRestaurants();
                } else {
                    alert(res.message || 'Kirjautumisvirhe');
                }
            } catch (error) {
                alert('Verkkovirhe kirjautumisen aikana.');
            }
        });
    }
    const avatarForm = document.getElementById('avatar-form');
    if (avatarForm) {
        avatarForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fileInput = document.getElementById('avatar-input');
            if (!fileInput.files || !state.token) return;
            try {
                const res = await API.uploadAvatar(state.token, fileInput.files[0]);
                if (res && res.data) {
                    state.user.avatar = res.data.avatar;
                    updateAuthUI();
                    alert('Profiilikuva päivitetty!');
                    avatarForm.reset();
                } else {
                    alert(res.message || 'Kuvan lataus epäonnistui.');
                }
            } catch (error) {
                alert('Virhe ladattaessa kuvaa.');
            }
        });
    }
    const profileUpdateForm = document.getElementById('profile-update-form');
    if (profileUpdateForm) {
        profileUpdateForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!state.token) return;
            const username = document.getElementById('edit-username').value.trim();
            const email = document.getElementById('edit-email').value.trim();
            const password = document.getElementById('edit-password').value.trim();
            const payload = {};
            if (username) payload.username = username;
            if (email) payload.email = email;
            if (password) payload.password = password;
            try {
                const res = await API.updateProfile(state.token, payload);
                if (res && res.data) {
                    state.user = { ...state.user, ...res.data };
                    updateAuthUI();
                    alert('Tiedot päivitetty!');
                    document.getElementById('edit-password').value = '';
                } else {
                    alert(res.message || 'Tietojen päivitys epäonnistui.');
                }
            } catch (error) {
                alert('Virhe päivitettäessä tietoja.');
            }
        });
    }
}
window.addEventListener('DOMContentLoaded', init);