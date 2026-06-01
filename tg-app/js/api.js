/**
 * api.js — HTTP-клиент для бэкенда.
 * Читает studioId из ?s= URL-параметра.
 * Добавляет X-Telegram-Init-Data к каждому запросу.
 * Доступен глобально: window.API
 */

(function () {
  const BASE_URL  = (window.APP_CONFIG && window.APP_CONFIG.apiUrl) || 'http://localhost:3000';
  const studioId  = new URLSearchParams(window.location.search).get('s');
  const initData  = (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) || '';

  function prefix(path) {
    return BASE_URL + '/api/' + studioId + path;
  }

  async function req(url, options) {
    options = options || {};
    var res = await fetch(url, Object.assign({}, options, {
      headers: Object.assign({
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      }, options.headers || {}),
    }));
    if (!res.ok) {
      var err = await res.json().catch(function () { return { error: res.statusText }; });
      throw new Error(err.error || 'HTTP ' + res.status);
    }
    return res.json();
  }

  window.API = {
    get studioId() { return studioId; },

    getStudio: function () {
      return req(prefix('/studio'));
    },
    getServices: function (category) {
      return req(prefix('/services' + (category ? '?category=' + category : '')));
    },
    getService: function (serviceId) {
      return req(prefix('/services/' + serviceId));
    },
    getSlots: function (date, serviceId) {
      return req(prefix('/slots?date=' + date + '&service_id=' + serviceId));
    },
    createBooking: function (data) {
      return req(prefix('/bookings'), { method: 'POST', body: JSON.stringify(data) });
    },
    getMyBookings: function () {
      return req(prefix('/bookings/my'));
    },
    cancelBooking: function (bookingId) {
      return req(prefix('/bookings/' + bookingId + '/cancel'), { method: 'POST' });
    },
    getPortfolio: function (category) {
      return req(prefix('/portfolio' + (category ? '?category=' + category : '')));
    },
  };
})();
