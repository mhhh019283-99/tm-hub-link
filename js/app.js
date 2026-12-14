(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const t = (key, vars) => (window.TM_I18N && window.TM_I18N.t ? window.TM_I18N.t(key, vars) : key);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const STORE = {
    camUrl: 'tmlink.camUrl',
    mapCenter: 'tmlink.mapCenter',
    installDismissed: 'tmlink.installDismissed',
    youtubeKey: 'tmhub.youtubeKey',
    channels: 'tmhub.channels'
  };

  const DEFAULT_CENTER = { lat: 24.7136, lng: 46.6753, zoom: 13 };
  const TILE_CACHE = 'tmlink-tiles-v1';
  const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
  // OpenStreetMap (osmfr) tiles served through this app's own server.
  // The proxy keeps the map working when a mobile network blocks external
  // tile hosts, and the service worker caches tiles for offline use.
  const TILE_URL = '/api/tiles/osm/{z}/{x}/{y}.png';
  const FALLBACK_TILE_URL = '/api/tiles/esri/{z}/{x}/{y}.png';
  const TILE_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
  const tileBitmapUrl = (z, x, y) => `/api/tiles/osm/${z}/${x}/${y}.png`;

  const state = {
    screen: 'home',
    camUrl: localStorage.getItem(STORE.camUrl) || '',
    camConnected: false,
    camKind: null,
    mediaStream: null,
    playlist: [],
    currentTrack: -1,
    isSeeking: false,
    deferredPrompt: null,
    map: null,
    marker: null,
    accuracyCircle: null,
    located: false,
    locating: false,
    autoLocateChecked: false,
    locateHintShown: false,
    tileFallback: false,
    tileLoaded: false,
    tileWatchdog: null,
    armTileWatchdog: null,
    tileRetry: null,
    mapResizeObserver: null,
    mapHome: null,
    mapNext: null,
    tileLayer: null,
    resultLayer: null,
    poiLayer: null,
    poiItems: [],
    poiGroup: 'all',
    poiBusy: false,
    poiLabels: false,
    poiTimer: null,
    poiAbort: null,
    poiKey: '',
    poiMarkers: null,
    poiRequestId: 0,
    poiRequestedAt: 0,
    mapCenter: readCenter(),
    youtubeKey: localStorage.getItem(STORE.youtubeKey) || '',
    youtubeResults: [],
    youtubeBusy: false,
    youtubeAppending: false,
    youtubeQuery: '',
    youtubeNextPage: '',
    youtubeLoaded: 0,
    channels: (() => {
      try {
        const raw = JSON.parse(localStorage.getItem(STORE.channels) || '[]');
        if (!Array.isArray(raw)) return [];
        return raw
          .filter((item) => item && typeof item.id === 'string' && /^UC[A-Za-z0-9_-]{20,30}$/.test(item.id))
          .map((item) => ({ id: item.id, title: String(item.title || item.id).slice(0, 120) }))
          .slice(0, 12);
      } catch (error) {
        return [];
      }
    })(),
    channelBusy: false
  };

  const el = {
    screens: $$('.screen'),
    tabs: $$('.tab'),
    camPill: $('#camPill'),
    camPillText: $('#camPillText'),
    homeCamDot: $('#homeCamDot'),
    homeCamState: $('#homeCamState'),
    cameraStatusPill: $('#cameraStatusPill'),
    cameraStatusText: $('#cameraStatusText'),
    cameraStage: $('#cameraStage'),
    camPlaceholder: $('#camPlaceholder'),
    camStream: $('#camStream'),
    deviceVideo: $('#deviceVideo'),
    camDemo: $('#camDemo'),
    cameraOverlay: $('#cameraOverlay'),
    cameraTime: $('#cameraTime'),
    btnFullscreenCamera: $('#btnFullscreenCamera'),
    camUrlInput: $('#camUrlInput'),
    settingsCamUrl: $('#settingsCamUrl'),
    cameraConfig: $('#cameraConfig'),
    mapEl: $('#map'),
    mapNetPill: $('#mapNetPill'),
    mapNetText: $('#mapNetText'),
    mapLatInput: $('#mapLatInput'),
    mapLngInput: $('#mapLngInput'),
    mapSearchInput: $('#mapSearchInput'),
    mapSearchResults: $('#mapSearchResults'),
    mapRadius: $('#mapRadius'),
    poiFilters: $('#poiFilters'),
    poiList: $('#poiList'),
    poiStatus: $('#poiStatus'),
    btnPoiToggle: $('#btnPoiToggle'),
    musicFileInput: $('#musicFileInput'),
    audioPlayer: $('#audioPlayer'),
    playerTitle: $('#playerTitle'),
    playerSubtitle: $('#playerSubtitle'),
    playerArt: $('#playerArt'),
    playerCurrent: $('#playerCurrent'),
    playerDuration: $('#playerDuration'),
    playerSeek: $('#playerSeek'),
    btnPlayPause: $('#btnPlayPause'),
    volumeInput: $('#volumeInput'),
    playlist: $('#playlist'),
    youtubeSearchInput: $('#youtubeSearchInput'),
    youtubeUrlInput: $('#youtubeUrlInput'),
    youtubeFrameWrap: $('#youtubeFrameWrap'),
    youtubeFrame: $('#youtubeFrame'),
    youtubeResults: $('#youtubeResults'),
    youtubeResultsHead: $('#youtubeResultsHead'),
    youtubeResultsTitle: $('#youtubeResultsTitle'),
    youtubeNowPlaying: $('#youtubeNowPlaying'),
    youtubeResultsMeta: $('#youtubeResultsMeta'),
    youtubeMore: $('#btnYoutubeMore'),
    youtubeApiKeyInput: $('#youtubeApiKeyInput'),
    ytSetupCard: $('#ytSetupCard'),
    ytChannelInput: $('#ytChannelInput'),
    ytChannelList: $('#ytChannelList'),
    btnAddChannel: $('#btnAddChannel'),
    toast: $('#toast'),
    installBanner: $('#installBanner'),
    installBtn: $('#installBtn'),
    appVersion: $('#appVersion')
  };

  const toast = (message, ms = 2800) => {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.toast.classList.remove('show'), ms);
  };

  const setOnlinePill = (pill, textEl, online, onlineText, offlineText) => {
    if (!pill) return;
    pill.classList.toggle('online', online);
    if (textEl) textEl.textContent = online ? onlineText : offlineText;
  };

  const setCamConnected = (connected, label = '') => {
    state.camConnected = connected;
    setOnlinePill(el.camPill, el.camPillText, connected, 'TM Cam متصل', 'TM Cam غير متصل');
    setOnlinePill(el.cameraStatusPill, el.cameraStatusText, connected, label || 'متصلة', 'غير متصلة');
    el.homeCamDot.classList.toggle('ok', connected);
    el.homeCamState.textContent = connected ? (label || 'الكاميرا متصلة') : 'الكاميرا غير متصلة';
    el.cameraOverlay.hidden = !connected;
    el.btnFullscreenCamera.hidden = !connected;
  };

  const hideCameraMedia = () => {
    el.camStream.hidden = true;
    el.deviceVideo.hidden = true;
    el.camDemo.hidden = true;
    el.camPlaceholder.hidden = false;
    el.camStream.removeAttribute('src');
    el.deviceVideo.pause();
    el.deviceVideo.removeAttribute('src');
    el.deviceVideo.srcObject = null;
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((track) => track.stop());
      state.mediaStream = null;
    }
  };

  const resetCamera = (notify = false) => {
    hideCameraMedia();
    setCamConnected(false);
    state.camKind = null;
    if (notify) toast('تم إيقاف الكاميرا.');
  };

  const showCameraSurface = (kind, label) => {
    el.camPlaceholder.hidden = true;
    el.camDemo.hidden = true;
    el.camStream.hidden = true;
    el.deviceVideo.hidden = true;

    if (kind === 'stream') el.camStream.hidden = false;
    if (kind === 'video') el.deviceVideo.hidden = false;
    if (kind === 'demo') el.camDemo.hidden = false;

    state.camKind = kind;
    setCamConnected(true, label);
  };

  const isHls = (url) => /\.m3u8(?:$|[?#])/i.test(url);

  // Only http(s) camera URLs are allowed. This blocks javascript:, data:,
  // file:, URLs with embedded credentials, and malformed input.
  const normalizeStreamUrl = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return { error: 'empty' };
    if (raw.length > 2048) return { error: 'too-long' };
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw)) return { error: 'scheme' };

    let parsed;
    try {
      const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`;
      parsed = new URL(candidate);
    } catch (error) {
      return { error: 'invalid' };
    }

    if (!/^https?:$/.test(parsed.protocol)) return { error: 'scheme' };
    if (!parsed.hostname || parsed.username || parsed.password) return { error: 'invalid' };
    return { url: parsed.href };
  };

  const connectCamera = (url = state.camUrl) => {
    const result = normalizeStreamUrl(url);
    if (!result.url) {
      el.cameraConfig.open = true;
      toast(result.error === 'empty'
        ? 'أدخل رابط بث TM Cam أولاً، أو استخدم الوضع التجريبي.'
        : 'رابط الكاميرا غير صالح. استخدم رابط http أو https فقط.');
      return;
    }
    const clean = result.url;

    state.camUrl = clean;
    localStorage.setItem(STORE.camUrl, clean);
    el.camUrlInput.value = clean;
    el.settingsCamUrl.value = clean;

    hideCameraMedia();

    if (isHls(clean)) {
      showCameraSurface('video', 'TM Cam · HLS');
      el.deviceVideo.src = clean;
      el.deviceVideo.muted = true;
      el.deviceVideo.play().catch(() => {
        toast('تم تحميل رابط HLS. اضغط تشغيل إذا لم يبدأ تلقائياً.');
      });
    } else {
      showCameraSurface('stream', 'TM Cam · بث');
      el.camStream.src = clean;
    }
  };

  const connectDemo = () => {
    hideCameraMedia();
    showCameraSurface('demo', 'TM Cam · تجريبي');
    toast('وضع تجريبي: هذه ليست كاميرا حقيقية.');
  };

  const connectDeviceCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('كاميرا الجهاز غير مدعومة في هذا المتصفح.');
      return;
    }
    try {
      hideCameraMedia();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      state.mediaStream = stream;
      showCameraSurface('video', 'كاميرا الجهاز · اختبار');
      el.deviceVideo.srcObject = stream;
      el.deviceVideo.muted = true;
      await el.deviceVideo.play().catch(() => {});
      toast('تم تشغيل كاميرا الجهاز للاختبار.');
    } catch (error) {
      resetCamera();
      toast('تعذر الوصول لكاميرا الجهاز. تحقق من الصلاحيات.');
    }
  };

  const snapshot = () => {
    if (!state.camConnected) {
      toast('لا توجد كاميرا متصلة.');
      return;
    }
    if (state.camKind === 'demo') {
      toast('الوضع التجريبي لا ينتج لقطة حقيقية.');
      return;
    }

    const source = state.camKind === 'stream' ? el.camStream : el.deviceVideo;
    const width = source.videoWidth || source.naturalWidth || source.clientWidth;
    const height = source.videoHeight || source.naturalHeight || source.clientHeight;
    if (!width || !height) {
      toast('البث لم يكتمل تحميله بعد.');
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0, width, height);
      const a = document.createElement('a');
      a.download = `tm-cam-${Date.now()}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast('تم حفظ اللقطة.');
    } catch (error) {
      toast('تعذر حفظ اللقطة. قد يمنع بث الكاميرا CORS.');
    }
  };

  const toggleCameraFullscreen = async () => {
    const stage = el.cameraStage;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen();
      } else if (stage.webkitRequestFullscreen) {
        stage.webkitRequestFullscreen();
      } else {
        toast('ملء الشاشة غير مدعوم هنا.');
      }
    } catch (error) {
      toast('تعذر تفعيل ملء الشاشة.');
    }
  };

  // ---------- Navigation ----------
  const go = (screen, options = {}) => {
    const target = el.screens.some((section) => section.dataset.screen === screen) ? screen : 'home';
    if (target !== 'map' && el.mapEl && el.mapEl.classList.contains('map-expanded')) {
      setMapExpanded(false);
    }
    state.screen = target;

    el.screens.forEach((section) => {
      section.classList.toggle('active', section.dataset.screen === target);
    });
    el.tabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.go === target);
    });

    const active = $(`#screen-${target}`);
    if (active) active.scrollTop = 0;
    $('.main').scrollTop = 0;

    if (target === 'home') startSpeedWatch();
    if (target === 'map' && state.map) {
      setTimeout(() => state.map.invalidateSize(), 80);
      setTimeout(() => {
        if (!state.tileLoaded && state.tileLayer) state.tileLayer.redraw();
        if (!state.tileLoaded && state.armTileWatchdog) state.armTileWatchdog();
      }, 220);
      if (state.lastKnownCoords && !state.located) {
        state.located = true;
        state.map.setView([state.lastKnownCoords.lat, state.lastKnownCoords.lng], 16, { animate: false });
        if (state.marker) state.marker.setLatLng([state.lastKnownCoords.lat, state.lastKnownCoords.lng]);
      }
      autoLocateIfPermitted();
      if (Date.now() - state.poiRequestedAt > 30000) schedulePoiLoad(500);
    }

    if (target === 'music' && options.focus === 'youtube') {
      setTimeout(() => {
        const card = $('#youtubeCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (el.youtubeSearchInput) el.youtubeSearchInput.focus({ preventScroll: true });
      }, 120);
    }

    if (target === 'camera') updateClock();
    if (target === 'settings') syncSettingsFields();

    // The hash is a convenience; it must not trigger a reload.
    if (location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }
  };

  document.addEventListener('click', (event) => {
    const goEl = event.target.closest('[data-go]');
    if (goEl) {
      const screen = goEl.dataset.go;
      if (goEl.tagName === 'A') event.preventDefault();
      go(screen, { focus: goEl.dataset.focus });
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (actionEl) {
      event.preventDefault();
      if (actionEl.dataset.action === 'install') showInstallHelp();
    }
  });

  // ---------- Camera events ----------
  $('#btnConnectCamera').addEventListener('click', () => connectCamera(el.camUrlInput.value));
  $('#btnDemoCamera').addEventListener('click', connectDemo);
  $('#btnDeviceCamera').addEventListener('click', connectDeviceCamera);
  $('#btnStopCamera').addEventListener('click', () => resetCamera(true));
  $('#btnSnapshot').addEventListener('click', snapshot);
  $('#btnFullscreenCamera').addEventListener('click', toggleCameraFullscreen);
  $('#btnSaveCamUrl').addEventListener('click', () => connectCamera(el.camUrlInput.value));
  $('#btnClearCamUrl').addEventListener('click', () => {
    state.camUrl = '';
    localStorage.removeItem(STORE.camUrl);
    el.camUrlInput.value = '';
    el.settingsCamUrl.value = '';
    resetCamera();
    toast('تم مسح رابط الكاميرا.');
  });

  el.camStream.addEventListener('load', () => {
    if (state.camKind === 'stream') {
      el.camPlaceholder.hidden = true;
      el.cameraOverlay.hidden = false;
    }
  });
  el.camStream.addEventListener('error', () => {
    if (state.camKind === 'stream') {
      resetCamera();
      el.cameraConfig.open = true;
      toast('تعذر فتح بث الكاميرا. تحقق من الرابط والشبكة.');
    }
  });
  el.deviceVideo.addEventListener('error', () => {
    if (state.camKind === 'video') {
      resetCamera();
      el.cameraConfig.open = true;
      toast('تعذر تشغيل الفيديو. تحقق من رابط HLS أو صلاحية الكاميرا.');
    }
  });

  // ---------- Map ----------
  function readCenter() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE.mapCenter) || 'null');
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng) && Number.isFinite(saved.zoom) &&
          Math.abs(saved.lat) <= 90 && Math.abs(saved.lng) <= 180) {
        return { lat: saved.lat, lng: saved.lng, zoom: Math.max(4, Math.min(19, Math.round(saved.zoom))) };
      }
    } catch (error) {
      // Ignore malformed saved state.
    }
    return { ...DEFAULT_CENTER };
  }

  const saveCenter = () => {
    if (!state.map) return;
    const center = state.map.getCenter();
    state.mapCenter = { lat: center.lat, lng: center.lng, zoom: state.map.getZoom() };
    localStorage.setItem(STORE.mapCenter, JSON.stringify(state.mapCenter));
    if (el.mapLatInput) el.mapLatInput.value = center.lat.toFixed(6);
    if (el.mapLngInput) el.mapLngInput.value = center.lng.toFixed(6);
  };

  const setupMap = () => {
    if (!el.mapEl || typeof L === 'undefined') return;

    const center = state.mapCenter;
    state.map = L.map(el.mapEl, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
      zoomAnimation: true,
      zoomAnimationThreshold: 8,
      fadeAnimation: true,
      markerZoomAnimation: true,
      inertia: true,
      inertiaDeceleration: 3400,
      inertiaMaxSpeed: 1500,
      easeLinearity: 0.2,
      wheelDebounceTime: 30,
      wheelPxPerZoomLevel: 120,
      bounceAtZoomLimits: false,
      updateWhenZooming: false,
      tap: false
    }).setView([center.lat, center.lng], center.zoom || 13);

    let tileSuccess = 0;
    let tileFailures = 0;
    let retryButton = null;

    const setTileUi = (mode) => {
      if (!el.mapEl) return;
      el.mapEl.classList.toggle('map-loading', mode === 'loading');
      el.mapEl.classList.toggle('map-tile-error', mode === 'error');
      if (retryButton) retryButton.hidden = mode !== 'error';
    };

    const markTilesOk = () => {
      tileSuccess += 1;
      if (state.tileLoaded) return;
      state.tileLoaded = true;
      clearTimeout(state.tileWatchdog);
      state.tileWatchdog = null;
      setTileUi('ready');
    };

    const showTileError = () => {
      if (state.tileLoaded || !el.mapEl) return;
      clearTimeout(state.tileWatchdog);
      state.tileWatchdog = null;
      setTileUi('error');
      if (!retryButton) {
        retryButton = document.createElement('button');
        retryButton.type = 'button';
        retryButton.className = 'btn primary small map-retry-btn';
        retryButton.textContent = t('map.retry');
        retryButton.addEventListener('click', (event) => {
          event.stopPropagation();
          if (state.tileRetry) state.tileRetry();
        });
        el.mapEl.appendChild(retryButton);
      }
      retryButton.hidden = false;
    };

    const armTileWatchdog = () => {
      if (!state.map || state.tileLoaded) return;
      clearTimeout(state.tileWatchdog);
      // If no tile arrives, try the alternate provider, then show a retry button.
      state.tileWatchdog = setTimeout(() => {
        if (state.tileLoaded) return;
        if (!state.tileFallback) {
          useFallbackTiles();
          state.tileWatchdog = setTimeout(() => {
            if (!state.tileLoaded) showTileError();
          }, 6000);
        } else {
          showTileError();
        }
      }, 6000);
    };

    state.armTileWatchdog = armTileWatchdog;
    state.tileRetry = () => {
      if (!state.map || !state.tileLayer) return;
      tileSuccess = 0;
      tileFailures = 0;
      state.tileLoaded = false;
      setTileUi('loading');
      state.tileLayer.redraw();
      armTileWatchdog();
    };

    setTileUi('loading');
    if (el.mapEl) el.mapEl.classList.add('map-osm-dark');
    const primaryTiles = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      detectRetina: false,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 6,
      crossOrigin: true,
      attribution: TILE_ATTRIBUTION
    });
    primaryTiles.on('tileload', markTilesOk);
    primaryTiles.on('tileerror', () => {
      tileFailures += 1;
      if (tileFailures >= 3 && tileSuccess === 0) useFallbackTiles();
    });
    state.tileLayer = primaryTiles.addTo(state.map);

    function useFallbackTiles() {
      if (state.tileFallback || !state.map) return;
      state.tileFallback = true;
      tileSuccess = 0;
      tileFailures = 0;
      if (state.tileLayer) state.map.removeLayer(state.tileLayer);
      const fallbackTiles = L.tileLayer(FALLBACK_TILE_URL, {
        maxZoom: 16,
        detectRetina: false,
        updateWhenIdle: true,
        updateWhenZooming: false,
        keepBuffer: 6,
        className: 'map-fallback-tiles',
        attribution: '&copy; Esri &copy; OpenStreetMap'
      });
      fallbackTiles.on('tileload', markTilesOk);
      fallbackTiles.on('tileerror', () => { tileFailures += 1; });
      state.tileLayer = fallbackTiles.addTo(state.map);
      const attribution = $('#mapAttribution');
      if (attribution) attribution.textContent = '© Esri · OpenStreetMap';
      if (el.mapEl) {
        el.mapEl.classList.remove('map-osm-dark');
        el.mapEl.classList.add('map-fallback');
      }
      toast(t('map.fallback'));
    }

    if (state.screen === 'map') armTileWatchdog();

    const markerIcon = L.divIcon({
      className: 'tm-map-marker',
      html: '<span></span>',
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });

    state.marker = L.marker([center.lat, center.lng], { icon: markerIcon }).addTo(state.map);
    state.accuracyCircle = L.circle([center.lat, center.lng], {
      radius: 0,
      weight: 1,
      color: '#34d399',
      opacity: 0.7,
      fillColor: '#10b981',
      fillOpacity: 0.12,
      interactive: false
    });
    state.resultLayer = L.layerGroup().addTo(state.map);
    state.poiLayer = L.layerGroup().addTo(state.map);
    state.poiMarkers = new Map();
    L.control.zoom({ position: 'bottomleft' }).addTo(state.map);
    state.map.on('moveend', () => {
      saveCenter();
      schedulePoiLoad();
    });
    state.map.on('zoomend', () => {
      if (state.poiLabels && state.poiItems.length) renderPois();
    });

    const mapEl = $('#map');
    if (mapEl) {
      mapEl.addEventListener('fullscreenchange', () => setTimeout(() => state.map.invalidateSize(), 120));
      mapEl.addEventListener('webkitfullscreenchange', () => setTimeout(() => state.map.invalidateSize(), 120));
    }

    let resizeTimer = null;
    const refreshMapSize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.map) state.map.invalidateSize({ animate: false });
      }, 120);
    };
    window.addEventListener('resize', refreshMapSize, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(refreshMapSize, 250), { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', refreshMapSize, { passive: true });
    if (typeof ResizeObserver === 'function' && mapEl) {
      const mapResizeObserver = new ResizeObserver(refreshMapSize);
      mapResizeObserver.observe(mapEl);
      state.mapResizeObserver = mapResizeObserver;
    }

    updateNetworkPills();
  };

  const setMapExpanded = (expanded) => {
    if (!el.mapEl) return;
    const alreadyExpanded = el.mapEl.classList.contains('map-expanded');
    if (expanded && !alreadyExpanded) {
      // Move the map to <body> so position:fixed is measured against the
      // viewport even when it lives inside a transformed/scrolling screen.
      state.mapHome = el.mapEl.parentNode;
      state.mapNext = el.mapEl.nextSibling;
      document.body.appendChild(el.mapEl);
    } else if (!expanded && alreadyExpanded && state.mapHome) {
      if (state.mapNext && state.mapNext.parentNode === state.mapHome) {
        state.mapHome.insertBefore(el.mapEl, state.mapNext);
      } else {
        state.mapHome.appendChild(el.mapEl);
      }
      state.mapHome = null;
      state.mapNext = null;
    }

    let closeButton = el.mapEl.querySelector('.map-close-btn');
    if (expanded && !closeButton) {
      closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'btn ghost small map-close-btn';
      closeButton.textContent = '✕ ' + t('map.close');
      closeButton.addEventListener('click', (event) => {
        event.stopPropagation();
        setMapExpanded(false);
      });
      el.mapEl.appendChild(closeButton);
    }
    el.mapEl.classList.toggle('map-expanded', expanded);
    document.body.classList.toggle('map-expanded-open', expanded);
    if (closeButton) closeButton.hidden = !expanded;
    setTimeout(() => {
      if (state.map) state.map.invalidateSize({ animate: false });
    }, 180);
  };

  const updateNetworkPills = () => {
    const online = navigator.onLine;
    setOnlinePill(el.mapNetPill, el.mapNetText, online, t('map.online'), t('map.offline'));
  };

  const locate = (options = {}) => {
    if (!navigator.geolocation) {
      toast(t('toast.locationUnsupported'));
      return;
    }
    if (!window.isSecureContext) {
      toast(t('toast.locationSecure'), 5000);
      return;
    }
    if (state.locating) return;
    state.locating = true;
    startSpeedWatch();
    toast(t('toast.searching'));

    const finish = (message) => {
      state.locating = false;
      if (message) toast(message, 4000);
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const radius = Math.max(Number(accuracy) || 0, 15);
        const targetZoom = radius > 800 ? 13 : radius > 250 ? 15 : 17;

        if (state.map) {
          if (state.marker) state.marker.setLatLng([latitude, longitude]);
          if (state.accuracyCircle) {
            state.accuracyCircle.setLatLng([latitude, longitude]).setRadius(radius);
            if (!state.map.hasLayer(state.accuracyCircle)) state.accuracyCircle.addTo(state.map);
          }
          state.located = true;
          state.map.flyTo([latitude, longitude], targetZoom, { animate: true, duration: 0.85 });
          setTimeout(() => { if (state.map) state.map.invalidateSize(); }, 420);
        }
        if (options.fillInputs) {
          el.mapLatInput.value = latitude.toFixed(6);
          el.mapLngInput.value = longitude.toFixed(6);
        }
        state.mapCenter = { lat: latitude, lng: longitude, zoom: targetZoom };
        localStorage.setItem(STORE.mapCenter, JSON.stringify(state.mapCenter));
        finish(t('toast.locationUpdated'));
      },
      (error) => {
        const messages = {
          1: t('toast.locationDenied'),
          2: t('toast.locationUnavailable'),
          3: t('toast.locationTimeout')
        };
        finish(messages[error.code] || t('toast.locationFail'));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const autoLocateIfPermitted = () => {
    if (state.autoLocateChecked || state.located) return;
    state.autoLocateChecked = true;
    if (!navigator.geolocation || !window.isSecureContext) return;
    if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return;
    navigator.permissions.query({ name: 'geolocation' }).then((status) => {
      if (status.state === 'granted' && state.screen === 'map' && !state.locating) {
        locate({ fillInputs: true });
      }
    }).catch(() => {});
  };

  const cacheCurrentArea = async () => {
    if (!state.map) return;
    if (!('caches' in window)) {
      toast('التخزين الأوفلاين غير مدعوم في هذا المتصفح.');
      return;
    }
    if (!navigator.onLine) {
      toast('أنت أوفلاين بالفعل؛ افتح الخريطة أونلاين مرة واحدة أولاً.');
      return;
    }

    const zoom = state.map.getZoom();
    const levels = [zoom, Math.min(zoom + 1, 18)];
    const blocks = Math.min(Math.max(Number(el.mapRadius?.value) || 2, 1), 3);
    const center = state.map.getCenter();
    const urls = [];

    levels.forEach((z) => {
      const centerTile = latLngToTile(center.lat, center.lng, z);
      for (let dx = -blocks; dx <= blocks; dx += 1) {
        for (let dy = -blocks; dy <= blocks; dy += 1) {
          const x = centerTile.x + dx;
          const y = centerTile.y + dy;
          urls.push(tileBitmapUrl(z, x, y));
        }
      }
    });

    try {
      const cache = await caches.open(TILE_CACHE);
      let saved = 0;
      const fetchTile = async (url) => {
        try {
          const cached = await cache.match(url);
          if (cached) return true;
          const response = await fetch(url, { mode: 'cors', cache: 'no-cache' });
          if (!response.ok) return false;
          await cache.put(url, response.clone());
          return true;
        } catch (error) {
          return false;
        }
      };

      const batchSize = 8;
      for (let index = 0; index < urls.length; index += batchSize) {
        const batch = urls.slice(index, index + batchSize);
        const results = await Promise.all(batch.map(fetchTile));
        saved += results.filter(Boolean).length;
      }

      const levelLabel = { 1: 'صغيرة', 2: 'متوسطة', 3: 'كبيرة' }[blocks] || 'متوسطة';
      toast(saved ? `تم تخزين ${saved} بلاطة (منطقة ${levelLabel}).` : 'لم يتم تخزين أي بلاطة. تحقق من الاتصال.', 4200);
    } catch (error) {
      toast('تعذر تخزين الخريطة.');
    }
  };

  const latLngToTile = (lat, lng, zoom) => {
    const n = 2 ** zoom;
    const x = Math.floor(((lng + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    return { x, y };
  };

  const saveMapCenterFromInputs = () => {
    const lat = Number(el.mapLatInput.value);
    const lng = Number(el.mapLngInput.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      toast('أدخل إحداثيات صحيحة.');
      return;
    }
    if (state.map) {
      state.map.setView([lat, lng], state.map.getZoom());
      if (state.marker) state.marker.setLatLng([lat, lng]);
      saveCenter();
    }
    toast('تم حفظ مركز الخريطة.');
  };

  const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));

  const clearMapSearchResults = () => {
    if (!el.mapSearchResults) return;
    el.mapSearchResults.innerHTML = '';
    el.mapSearchResults.hidden = true;
  };

  const placeSearchMarker = (lat, lng, title) => {
    if (!state.map || !state.resultLayer) return;
    state.resultLayer.clearLayers();
    const icon = L.divIcon({
      className: 'shop-marker',
      html: '<span></span>',
      iconSize: [12, 12],
      iconAnchor: [6, 12]
    });
    L.marker([lat, lng], { icon })
      .addTo(state.resultLayer)
      .bindPopup(`<strong>${escapeHtml(String(title || 'مكان').slice(0, 200))}</strong>`)
      .openPopup();
  };

  const searchPlace = async () => {
    const query = String(el.mapSearchInput?.value || '').trim();
    if (!query) {
      toast(t('map.searchEmptyQuery'));
      return;
    }
    if (!navigator.onLine) {
      toast(t('map.searchOffline'));
      return;
    }

    toast(t('toast.searching'));
    try {
      const lang = (window.TM_I18N && window.TM_I18N.getLang) ? window.TM_I18N.getLang() : 'ar';
      const url = `/api/geocode?q=${encodeURIComponent(query)}&lang=${lang}&limit=8`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error((data && data.error) || `HTTP ${response.status}`);
      const results = Array.isArray(data.results) ? data.results : [];
      if (!results.length) {
        clearMapSearchResults();
        toast(t('map.searchNoResults'));
        return;
      }

      el.mapSearchResults.innerHTML = '';
      results.forEach((result) => {
        const lat = Number(result.lat);
        const lng = Number(result.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const parts = String(result.display_name || '').split(',').map((part) => part.trim()).filter(Boolean);
        const title = String(result.name || parts[0] || query).slice(0, 200);
        const subtitle = parts.slice(1, 4).join(' · ');

        const item = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = title;
        const small = document.createElement('small');
        small.textContent = subtitle || result.type || '';
        item.append(strong, small);
        item.addEventListener('click', () => {
          if (!state.map) return;
          const zoom = /shop|amenity|restaurant|cafe|fuel|pharmacy|bank|supermarket|hotel/.test(String(result.class || result.type || '')) ? 17 : 16;
          state.map.setView([lat, lng], zoom);
          placeSearchMarker(lat, lng, title);
          saveCenter();
          clearMapSearchResults();
          toast(t('map.movedTo', { name: title }));
        });
        el.mapSearchResults.appendChild(item);
      });
      el.mapSearchResults.hidden = false;
      toast(t('map.searchFound', { n: results.length }), 4200);
    } catch (error) {
      clearMapSearchResults();
      toast(t('map.searchFail'));
    }
  };

  // ---------- Nearby places (POIs) ----------
  const POI_RADIUS = 2000;
  const POI_MAX_MARKERS = 130;
  const POI_GROUPS = {
    all: 'map.all',
    shops: 'map.shops',
    hotels: 'map.hotels',
    food: 'map.food',
    health: 'map.health',
    services: 'map.services',
    fun: 'map.fun',
    landmark: 'map.landmark',
    public: 'map.public',
    other: 'map.other'
  };

  const isPoiGroup = (value) => Object.prototype.hasOwnProperty.call(POI_GROUPS, value);
  const poiGroupLabel = (group) => t(POI_GROUPS[group] || 'map.other');

  const poiIcon = (group) => L.divIcon({
    className: `poi-marker poi-${isPoiGroup(group) ? group : 'other'}`,
    html: '<span class="poi-pin"></span>',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12]
  });

  const distanceMeters = (lat1, lng1, lat2, lng2) => {
    const toRad = (value) => (value * Math.PI) / 180;
    const earth = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(earth * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  const formatDistance = (meters) => meters < 950
    ? t('map.distanceM', { n: meters })
    : t('map.distanceKm', { n: (meters / 1000).toFixed(1) });

  const setPoiStatus = (text) => {
    if (el.poiStatus) el.poiStatus.textContent = text;
  };

  const renderPoiList = (items, center) => {
    if (!el.poiList) return;
    el.poiList.innerHTML = '';
    if (!items.length) {
      el.poiList.hidden = true;
      return;
    }

    items.slice(0, 25).forEach((poi) => {
      const item = document.createElement('li');
      item.className = 'poi-item';

      const dot = document.createElement('span');
      dot.className = `poi-item-dot poi-${poi.group}`;

      const body = document.createElement('span');
      body.className = 'poi-item-body';
      const name = document.createElement('strong');
      name.textContent = poi.name;
      const meta = document.createElement('small');
      meta.textContent = [poi.label, poi.address].filter(Boolean).join(' · ');
      body.append(name, meta);

      const distance = document.createElement('span');
      distance.className = 'poi-item-distance';
      distance.textContent = formatDistance(distanceMeters(center.lat, center.lng, poi.lat, poi.lng));

      item.append(dot, body, distance);
      item.addEventListener('click', () => {
        if (!state.map) return;
        state.map.setView([poi.lat, poi.lng], Math.max(state.map.getZoom(), 17));
        const marker = state.poiMarkers && state.poiMarkers.get(poi.id);
        if (marker) marker.openPopup();
      });
      el.poiList.appendChild(item);
    });
    el.poiList.hidden = false;
  };

  const renderPois = () => {
    if (!state.map || !state.poiLayer) return;
    state.poiLayer.clearLayers();
    if (state.poiMarkers) state.poiMarkers.clear();

    const center = state.map.getCenter();
    const zoom = state.map.getZoom();
    const limit = zoom >= 15 ? POI_MAX_MARKERS : zoom >= 13 ? 90 : 60;
    const filtered = state.poiItems
      .filter((poi) => state.poiGroup === 'all' || poi.group === state.poiGroup)
      .map((poi) => ({ poi, distance: distanceMeters(center.lat, center.lng, poi.lat, poi.lng) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, limit)
      .map((entry) => entry.poi);

    filtered.forEach((poi) => {
      const marker = L.marker([poi.lat, poi.lng], {
        icon: poiIcon(poi.group),
        title: poi.name,
        riseOnHover: true
      });

      marker.bindTooltip(poi.name, {
        permanent: state.poiLabels,
        direction: 'top',
        className: 'poi-tip',
        offset: [0, -12],
        opacity: 0.98
      });

      const popup = document.createElement('div');
      popup.className = 'poi-popup';
      const title = document.createElement('strong');
      title.textContent = poi.name;
      const meta = document.createElement('small');
      meta.textContent = [poi.label, poi.address, poi.phone].filter(Boolean).join(' · ');
      popup.appendChild(title);
      if (meta.textContent) popup.appendChild(meta);

      marker.bindPopup(popup);
      marker.addTo(state.poiLayer);
      if (state.poiMarkers) state.poiMarkers.set(poi.id, marker);
    });

    renderPoiList(filtered, center);
    const groupLabel = poiGroupLabel(state.poiGroup);
    if (filtered.length) {
      setPoiStatus(t('map.statusGrouped', { n: filtered.length, group: groupLabel }));
    } else if (state.poiItems.length) {
      setPoiStatus(t('map.statusNoGroup', { group: groupLabel }));
    } else {
      setPoiStatus(t('map.statusNoneNear'));
    }
  };

  const normalizePoi = (item) => {
    if (!item || typeof item !== 'object') return null;
    const lat = Number(item.lat);
    const lng = Number(item.lng);
    const name = String(item.name || '').trim().slice(0, 160);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || !name) return null;
    return {
      id: String(item.id || `${lat},${lng}`).slice(0, 80),
      lat,
      lng,
      name,
      label: String(item.label || 'مكان').slice(0, 60),
      group: isPoiGroup(item.group) && item.group !== 'all' ? item.group : 'other',
      address: String(item.address || '').slice(0, 180),
      phone: String(item.phone || '').slice(0, 40)
    };
  };

  const loadPois = async (force = false) => {
    if (!state.map || !state.poiLayer) return;
    if (!navigator.onLine) {
      setPoiStatus(t('map.poiOffline'));
      return;
    }
    if (state.poiBusy) return;

    const center = state.map.getCenter();
    const lang = (window.TM_I18N && window.TM_I18N.getLang) ? window.TM_I18N.getLang() : 'ar';
    const key = `${center.lat.toFixed(3)},${center.lng.toFixed(3)},${lang}`;
    if (!force && key === state.poiKey && state.poiItems.length) return;

    if (state.poiAbort) state.poiAbort.abort();
    const controller = new AbortController();
    state.poiAbort = controller;
    state.poiBusy = true;
    state.poiKey = key;
    const requestId = state.poiRequestId + 1;
    state.poiRequestId = requestId;
    setPoiStatus(t('map.statusLoading'));

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 32000);
    try {
      const radii = [POI_RADIUS, POI_RADIUS * 4];
      let items = [];
      for (const radius of radii) {
        const url = `/api/pois?lat=${center.lat.toFixed(6)}&lng=${center.lng.toFixed(6)}&radius=${radius}&lang=${lang}`;
        const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
        const data = await response.json().catch(() => null);
        if (requestId !== state.poiRequestId) return;
        if (!response.ok || !data) {
          const message = data && data.message ? String(data.message) : `HTTP ${response.status}`;
          throw new Error(message);
        }
        items = Array.isArray(data.elements) ? data.elements.map(normalizePoi).filter(Boolean) : [];
        if (items.length) break;
      }
      state.poiItems = items.slice(0, 500);
      state.poiRequestedAt = Date.now();
      renderPois();
      if (!items.length) {
        setPoiStatus(t('map.statusNone'));
      }
    } catch (error) {
      if (requestId !== state.poiRequestId) return;
      if (timedOut || error.name !== 'AbortError') {
        state.poiKey = '';
        setPoiStatus(t('map.statusFail'));
      }
    } finally {
      clearTimeout(timer);
      if (requestId === state.poiRequestId) state.poiBusy = false;
    }
  };

  const schedulePoiLoad = (delay = 900) => {
    clearTimeout(state.poiTimer);
    state.poiTimer = setTimeout(() => {
      if (state.screen === 'map') loadPois();
    }, delay);
  };

  const togglePoiLabels = () => {
    if (!state.poiItems.length) {
      loadPois(true);
      return;
    }
    state.poiLabels = !state.poiLabels;
    renderPois();
    toast(state.poiLabels ? t('toast.poiShown') : t('toast.poiHidden'));
  };

  $('#btnLocate').addEventListener('click', () => locate());
  if (el.btnPoiToggle) el.btnPoiToggle.addEventListener('click', togglePoiLabels);
  if (el.poiFilters) {
    $$('#poiFilters .chip').forEach((button) => {
      button.addEventListener('click', () => {
        const group = button.dataset.cat;
        state.poiGroup = isPoiGroup(group) ? group : 'all';
        $$('#poiFilters .chip').forEach((chip) => chip.classList.toggle('active', chip === button));
        if (!state.poiItems.length) loadPois();
        else renderPois();
      });
    });
  }
  $('#btnMapSearch').addEventListener('click', searchPlace);
  if (el.mapSearchInput) {
    el.mapSearchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchPlace();
      }
    });
  }
  $('#btnCacheMap').addEventListener('click', cacheCurrentArea);
  $('#btnMapFullscreen').addEventListener('click', () => {
    if (!el.mapEl) return;
    setMapExpanded(!el.mapEl.classList.contains('map-expanded'));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && el.mapEl && el.mapEl.classList.contains('map-expanded')) {
      setMapExpanded(false);
    }
  });
  $('#btnSaveMapCenter').addEventListener('click', saveMapCenterFromInputs);
  $('#btnUseLocation').addEventListener('click', () => locate({ fillInputs: true }));

  window.addEventListener('online', updateNetworkPills);
  window.addEventListener('offline', updateNetworkPills);

  // ---------- Music ----------
  const MUSIC_DB = 'tmlink-music';
  const MUSIC_STORE = 'tracks';
  let musicDbPromise = null;

  const openMusicDb = () => {
    if (!('indexedDB' in window)) return Promise.resolve(null);
    if (musicDbPromise) return musicDbPromise;
    musicDbPromise = new Promise((resolve) => {
      let request;
      try {
        request = indexedDB.open(MUSIC_DB, 1);
      } catch (error) {
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(MUSIC_STORE)) {
          db.createObjectStore(MUSIC_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
    return musicDbPromise;
  };

  const musicDbWrite = async (mode, action) => {
    const db = await openMusicDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(MUSIC_STORE, mode);
        const store = tx.objectStore(MUSIC_STORE);
        action(store);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (error) {
        resolve(false);
      }
    });
  };

  const persistMusicTrack = (track) => musicDbWrite('readwrite', (store) => {
    store.put({
      id: track.id,
      name: track.name,
      type: track.file.type || 'audio/mpeg',
      blob: track.file,
      addedAt: Date.now()
    });
  });

  const deleteStoredTrack = (id) => musicDbWrite('readwrite', (store) => store.delete(id));

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const remaining = total % 60;
    return `${minutes}:${String(remaining).padStart(2, '0')}`;
  };

  const removeTrack = (index) => {
    const track = state.playlist[index];
    if (!track) return;
    if (track.url) URL.revokeObjectURL(track.url);
    state.playlist.splice(index, 1);
    if (!state.playlist.length) {
      state.currentTrack = -1;
      el.audioPlayer.pause();
      el.audioPlayer.removeAttribute('src');
      el.audioPlayer.load();
      updatePlayerUI();
    } else if (index < state.currentTrack) {
      state.currentTrack -= 1;
    } else if (index === state.currentTrack) {
      state.currentTrack = Math.min(index, state.playlist.length - 1);
      loadTrack(state.currentTrack, false);
    }
    renderPlaylist();
    deleteStoredTrack(track.id);
  };

  const restoreStoredTracks = async () => {
    const db = await openMusicDb();
    if (!db) return;
    const rows = await new Promise((resolve) => {
      try {
        const tx = db.transaction(MUSIC_STORE, 'readonly');
        const request = tx.objectStore(MUSIC_STORE).getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => resolve([]);
      } catch (error) {
        resolve([]);
      }
    });
    if (!Array.isArray(rows) || !rows.length) return;
    rows
      .filter((row) => row && row.id && row.blob)
      .sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0))
      .forEach((row) => {
        state.playlist.push({
          id: row.id,
          name: row.name || 'مقطع صوتي',
          file: row.blob,
          url: URL.createObjectURL(row.blob),
          stored: true
        });
      });
    renderPlaylist();
    if (state.currentTrack < 0) updatePlayerUI();
  };

  const renderPlaylist = () => {
    el.playlist.innerHTML = '';
    if (!state.playlist.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'لم تتم إضافة أغاني بعد.';
      el.playlist.appendChild(empty);
      return;
    }

    state.playlist.forEach((track, index) => {
      const item = document.createElement('li');
      if (index === state.currentTrack) item.classList.add('active');
      item.dataset.index = String(index);

      const number = document.createElement('span');
      number.className = 'track-index';
      number.textContent = String(index + 1).padStart(2, '0');

      const name = document.createElement('span');
      name.className = 'track-name';
      name.textContent = track.name;

      const mark = document.createElement('span');
      mark.className = 'muted small';
      mark.textContent = index === state.currentTrack ? 'قيد التشغيل' : '';

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'track-remove';
      remove.textContent = '✕';
      remove.title = 'حذف من القائمة';
      remove.setAttribute('aria-label', `حذف ${track.name}`);
      remove.addEventListener('click', (event) => {
        event.stopPropagation();
        removeTrack(index);
      });

      item.append(number, name, mark, remove);
      item.addEventListener('click', () => loadTrack(index, true));
      el.playlist.appendChild(item);
    });
  };

  const updatePlayerUI = () => {
    const track = state.playlist[state.currentTrack];
    if (el.playerTitle) el.playerTitle.textContent = track ? track.name : t('music.noTrack');
    if (el.playerSubtitle) el.playerSubtitle.textContent = track ? t('music.localSource') : t('music.choose');
    if (el.playerArt) el.playerArt.textContent = '♪';
    if (el.btnPlayPause) el.btnPlayPause.textContent = el.audioPlayer.paused ? '▶' : '⏸';
    if (el.playerCurrent && el.audioPlayer.paused && !el.audioPlayer.currentTime) {
      el.playerCurrent.textContent = '0:00';
    }
  };

  const loadTrack = (index, autoplay = true) => {
    if (index < 0 || index >= state.playlist.length) return;
    state.currentTrack = index;
    const track = state.playlist[index];
    el.audioPlayer.src = track.url;
    el.audioPlayer.load();
    renderPlaylist();
    updatePlayerUI();
    if (autoplay) {
      el.audioPlayer.play().catch(() => {
        toast(t('music.choose'));
      });
    }
  };

  const nextTrack = () => {
    if (!state.playlist.length) return;
    loadTrack((state.currentTrack + 1) % state.playlist.length, true);
  };

  const prevTrack = () => {
    if (!state.playlist.length) return;
    const index = (state.currentTrack - 1 + state.playlist.length) % state.playlist.length;
    loadTrack(index, true);
  };

  $('#musicFileInput').addEventListener('change', async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const audioFiles = files.filter((file) => file.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(file.name));
    event.target.value = '';
    if (!audioFiles.length) {
      toast('اختر ملفات صوتية (MP3 أو M4A أو WAV).');
      return;
    }

    const added = audioFiles.map((file, offset) => ({
      id: `track_${Date.now()}_${offset}_${Math.random().toString(36).slice(2, 8)}`,
      name: file.name.replace(/\.[^.]+$/, ''),
      file,
      url: URL.createObjectURL(file),
      stored: false
    }));
    added.forEach((track) => state.playlist.push(track));
    renderPlaylist();
    if (state.currentTrack < 0 && state.playlist.length) loadTrack(0, false);

    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }

    const results = await Promise.all(added.map(async (track) => {
      const saved = await persistMusicTrack(track);
      track.stored = saved;
      return saved;
    }));
    const savedCount = results.filter(Boolean).length;
    if (savedCount === added.length) {
      toast(`تمت إضافة ${added.length} ملف صوتي وسيعمل دون إنترنت.`);
    } else if (savedCount) {
      toast(`تمت إضافة ${added.length} ملف صوتي، وحُفظ ${savedCount} منها دون إنترنت.`);
    } else {
      toast(`تمت إضافة ${added.length} ملف صوتي، لكن تعذر حفظها دون إنترنت.`);
    }
  });

  $('#btnPlayPause').addEventListener('click', () => {
    if (!state.playlist.length) {
      el.musicFileInput.click();
      return;
    }
    if (state.currentTrack < 0) {
      loadTrack(0, true);
      return;
    }
    if (el.audioPlayer.paused) {
      el.audioPlayer.play().catch(() => toast('تعذر تشغيل الملف.'));
    } else {
      el.audioPlayer.pause();
    }
  });

  $('#btnNextTrack').addEventListener('click', nextTrack);
  $('#btnPrevTrack').addEventListener('click', prevTrack);

  el.audioPlayer.addEventListener('timeupdate', () => {
    if (state.isSeeking) return;
    const duration = el.audioPlayer.duration;
    el.playerCurrent.textContent = formatTime(el.audioPlayer.currentTime);
    if (Number.isFinite(duration) && duration > 0) {
      el.playerSeek.value = String(Math.round((el.audioPlayer.currentTime / duration) * 1000));
    }
  });
  el.audioPlayer.addEventListener('loadedmetadata', () => {
    el.playerDuration.textContent = formatTime(el.audioPlayer.duration);
    updatePlayerUI();
  });
  el.audioPlayer.addEventListener('play', updatePlayerUI);
  el.audioPlayer.addEventListener('pause', updatePlayerUI);
  el.audioPlayer.addEventListener('ended', nextTrack);
  el.audioPlayer.addEventListener('error', () => {
    if (el.playerSubtitle) el.playerSubtitle.textContent = 'تعذر تشغيل الملف';
    updatePlayerUI();
  });

  el.playerSeek.addEventListener('input', () => {
    state.isSeeking = true;
    const duration = el.audioPlayer.duration;
    if (Number.isFinite(duration) && duration > 0) {
      el.playerCurrent.textContent = formatTime((Number(el.playerSeek.value) / 1000) * duration);
    }
  });
  el.playerSeek.addEventListener('change', () => {
    const duration = el.audioPlayer.duration;
    if (Number.isFinite(duration) && duration > 0) {
      el.audioPlayer.currentTime = (Number(el.playerSeek.value) / 1000) * duration;
    }
    state.isSeeking = false;
  });

  el.volumeInput.addEventListener('input', () => {
    el.audioPlayer.volume = Number(el.volumeInput.value);
  });
  el.audioPlayer.volume = Number(el.volumeInput.value);

  // ---------- YouTube ----------
  const extractYouTubeId = (value) => {
    const input = String(value || '').trim();
    if (!input) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;
    const patterns = [
      /[?&]v=([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/
    ];
    for (const pattern of patterns) {
      const match = input.match(pattern);
      if (match) return match[1];
    }
    return null;
  };

  const isAllowedThumbnail = (value) => {
    try {
      const parsed = new URL(String(value || ''));
      if (parsed.protocol !== 'https:') return false;
      return parsed.hostname === 'i.ytimg.com' ||
        parsed.hostname === 'img.youtube.com' ||
        parsed.hostname.endsWith('.ytimg.com');
    } catch (error) {
      return false;
    }
  };

  const isValidChannelId = (value) => /^UC[A-Za-z0-9_-]{20,30}$/.test(String(value || ''));

  const playYouTube = (value, title = '') => {
    const id = extractYouTubeId(value);
    if (!id) {
      toast('ألصق رابط يوتيوب صحيحاً أو معرّف فيديو.');
      return;
    }
    if (!navigator.onLine) {
      toast('يوتيوب يحتاج إنترنت.');
      return;
    }
    const safeTitle = String(title || '').slice(0, 300);
    el.youtubeFrame.src = `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1`;
    el.youtubeFrame.title = safeTitle ? `يوتيوب: ${safeTitle}` : 'مشغل يوتيوب';
    el.youtubeFrameWrap.hidden = false;
    if (el.youtubeNowPlaying) {
      el.youtubeNowPlaying.textContent = safeTitle ? `قيد التشغيل: ${safeTitle}` : '';
      el.youtubeNowPlaying.hidden = !safeTitle;
    }
    el.youtubeFrameWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('جارٍ تشغيل الفيديو عبر مشغل يوتيوب الرسمي.');
  };

  $('#btnYoutubePlay').addEventListener('click', () => playYouTube(el.youtubeUrlInput.value));
  $('#youtubeUrlInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      playYouTube(el.youtubeUrlInput.value);
    }
  });

  const thumbnailFromSnippet = (snippet) => {
    const thumbs = snippet && snippet.thumbnails ? snippet.thumbnails : {};
    const source = thumbs.medium || thumbs.high || thumbs.default || null;
    return source && isAllowedThumbnail(source.url) ? source.url : '';
  };

  const normalizeDataVideo = (item) => {
    if (!item) return null;
    const snippet = item.snippet || {};
    const videoId = String((item.id && item.id.videoId) || (typeof item.id === 'string' ? item.id : ''));
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return {
      id: videoId,
      title: String(snippet.title || 'فيديو').slice(0, 300),
      channel: String(snippet.channelTitle || 'YouTube').slice(0, 120),
      thumbnail: thumbnailFromSnippet(snippet),
      published: String(snippet.publishedAt || ''),
      views: null
    };
  };

  const normalizeFeedVideo = (item) => {
    if (!item) return null;
    const videoId = String(item.id || '');
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return {
      id: videoId,
      title: String(item.title || 'فيديو').slice(0, 300),
      channel: String(item.channelTitle || 'YouTube').slice(0, 120),
      thumbnail: isAllowedThumbnail(item.thumbnail) ? item.thumbnail : '',
      published: String(item.published || ''),
      views: Number.isFinite(item.views) ? item.views : null
    };
  };

  const renderYouTubeResults = (videos, append = false) => {
    if (!append) el.youtubeResults.innerHTML = '';
    videos.slice(0, 50).forEach((video) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'yt-item';

      const thumb = document.createElement('span');
      thumb.className = 'yt-thumb';
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.alt = '';
      if (video.thumbnail) img.src = video.thumbnail;
      thumb.appendChild(img);
      const playBadge = document.createElement('span');
      playBadge.className = 'yt-thumb-play';
      playBadge.textContent = '▶';
      thumb.appendChild(playBadge);

      const body = document.createElement('span');
      body.className = 'yt-item-body';
      const title = document.createElement('strong');
      title.textContent = video.title;
      const channel = document.createElement('small');
      channel.className = 'yt-channel';
      channel.textContent = video.channel;
      body.append(title, channel);

      card.append(thumb, body);
      card.addEventListener('click', () => playYouTube(video.id, video.title));
      el.youtubeResults.appendChild(card);
    });
  };

  const showYouTubeResults = (videos, title, meta = '', options = {}) => {
    const append = Boolean(options.append);
    if (!append) state.youtubeNextPage = options.nextPage || '';
    if (!videos.length) {
      if (!append) {
        el.youtubeResultsHead.hidden = true;
        el.youtubeResults.hidden = true;
        if (el.youtubeMore) el.youtubeMore.hidden = true;
        toast('لا توجد نتائج.');
      }
      return;
    }
    renderYouTubeResults(videos, append);
    el.youtubeResultsTitle.textContent = title;
    if (el.youtubeResultsMeta) el.youtubeResultsMeta.textContent = meta;
    el.youtubeResultsHead.hidden = false;
    el.youtubeResults.hidden = false;
    if (el.youtubeMore) el.youtubeMore.hidden = !options.nextPage;
    if (!append) el.youtubeResults.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const updateYoutubeCard = () => {
    // Search works without a key now; keep the optional-key card out of the way.
    if (el.ytSetupCard) el.ytSetupCard.hidden = true;
  };

  const requireYouTubeKey = () => {
    if (el.ytSetupCard) el.ytSetupCard.hidden = false;
    toast('الرائج يحتاج مفتاح YouTube Data API اختياري. البحث العادي يعمل الآن بدون مفتاح، وقنواتك المحفوظة تعمل أيضاً.', 7000);
    if (el.ytSetupCard) el.ytSetupCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const saveChannels = () => {
    try {
      localStorage.setItem(STORE.channels, JSON.stringify(state.channels));
    } catch (error) {
      // Storage may be full or blocked; channels still work for this session.
    }
  };

  const renderChannels = () => {
    if (!el.ytChannelList) return;
    el.ytChannelList.innerHTML = '';
    if (!state.channels.length) {
      const empty = document.createElement('li');
      empty.className = 'yt-channel-empty';
      empty.textContent = 'لا توجد قنوات محفوظة بعد. أضف قناة بالأسفل.';
      el.ytChannelList.appendChild(empty);
      return;
    }

    state.channels.forEach((channel) => {
      const item = document.createElement('li');
      item.className = 'yt-channel-item';

      const info = document.createElement('span');
      info.className = 'yt-channel-info';
      const name = document.createElement('strong');
      name.textContent = channel.title;
      const id = document.createElement('small');
      id.textContent = channel.id;
      info.append(name, id);

      const actions = document.createElement('span');
      actions.className = 'yt-channel-actions';

      const load = document.createElement('button');
      load.type = 'button';
      load.className = 'btn ghost small';
      load.textContent = 'آخر الفيديوهات';
      load.addEventListener('click', () => loadChannelFeed(channel.id, channel.title));

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn ghost small danger';
      remove.textContent = 'حذف';
      remove.addEventListener('click', () => {
        state.channels = state.channels.filter((saved) => saved.id !== channel.id);
        saveChannels();
        renderChannels();
        toast('تم حذف القناة.');
      });

      actions.append(load, remove);
      item.append(info, actions);
      el.ytChannelList.appendChild(item);
    });
  };

  const readChannelIdInput = () => {
    const raw = String(el.ytChannelInput?.value || '').trim();
    if (!raw) return '';
    if (isValidChannelId(raw)) return raw;
    const match = raw.match(/\/channel\/(UC[A-Za-z0-9_-]{20,30})/);
    return match ? match[1] : '';
  };

  const loadChannelFeed = async (channelId, channelTitle = '') => {
    if (!isValidChannelId(channelId)) {
      toast('معرّف القناة غير صالح. يجب أن يبدأ بـ UC.');
      return;
    }
    if (!navigator.onLine) {
      toast('فيديوهات القنوات تحتاج إنترنت.');
      return;
    }
    if (state.channelBusy) return;
    state.channelBusy = true;
    toast('جارٍ تحميل آخر فيديوهات القناة...');
    try {
      const response = await fetch(`/api/youtube/feed?channel=${encodeURIComponent(channelId)}`, {
        headers: { Accept: 'application/json' }
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        throw new Error(data && data.message ? String(data.message) : `HTTP ${response.status}`);
      }

      const saved = state.channels.find((channel) => channel.id === channelId);
      if (saved && data.channel && data.channel.title && saved.title !== data.channel.title) {
        saved.title = String(data.channel.title).slice(0, 120);
        saveChannels();
        renderChannels();
      }

      const videos = Array.isArray(data.items) ? data.items.map(normalizeFeedVideo).filter(Boolean) : [];
      showYouTubeResults(
        videos,
        channelTitle || (data.channel && data.channel.title) || 'آخر الفيديوهات',
        'RSS · بدون مفتاح API'
      );
    } catch (error) {
      toast(`تعذر تحميل القناة: ${error.message}`, 6000);
    } finally {
      state.channelBusy = false;
    }
  };

  const loadChannelsFeed = async () => {
    if (!state.channels.length) {
      toast('أضف قناة أولاً بالأسفل.');
      if (el.ytChannelInput) el.ytChannelInput.focus();
      return;
    }
    if (!navigator.onLine) {
      toast('فيديوهات القنوات تحتاج إنترنت.');
      return;
    }
    if (state.channelBusy) return;
    state.channelBusy = true;
    toast('جارٍ تحميل آخر فيديوهات قنواتك...');

    const videos = [];
    try {
      for (const channel of state.channels.slice(0, 6)) {
        try {
          const response = await fetch(`/api/youtube/feed?channel=${encodeURIComponent(channel.id)}`, {
            headers: { Accept: 'application/json' }
          });
          if (!response.ok) continue;
          const data = await response.json().catch(() => null);
          if (!data || !Array.isArray(data.items)) continue;
          data.items.forEach((item) => {
            const video = normalizeFeedVideo(item);
            if (video) videos.push({ ...video, channel: video.channel || channel.title });
          });
        } catch (error) {
          // Skip a channel that fails and continue with the rest.
        }
      }

      const seen = new Set();
      const unique = videos
        .filter((video) => (seen.has(video.id) ? false : (seen.add(video.id), true)))
        .sort((a, b) => String(b.published).localeCompare(String(a.published)))
        .slice(0, 36);

      if (!unique.length) {
        toast('تعذر تحميل فيديوهات القنوات الآن. جرّب لاحقاً.');
        return;
      }
      showYouTubeResults(unique, 'قنواتي', `${Math.min(state.channels.length, 6)} قناة · RSS`);
    } finally {
      state.channelBusy = false;
    }
  };

  const addChannel = () => {
    const channelId = readChannelIdInput();
    if (!channelId) {
      toast('ألصق معرّف قناة يبدأ بـ UC أو رابط /channel/UC...');
      return;
    }
    if (state.channels.some((channel) => channel.id === channelId)) {
      toast('هذه القناة مضافة مسبقاً.');
      if (el.ytChannelInput) el.ytChannelInput.value = '';
      return;
    }
    if (state.channels.length >= 12) {
      toast('الحد الأقصى 12 قناة محفوظة.');
      return;
    }
    state.channels.push({ id: channelId, title: channelId });
    saveChannels();
    renderChannels();
    if (el.ytChannelInput) el.ytChannelInput.value = '';
    toast('تمت إضافة القناة. جارٍ تحميل آخر فيديوهاتها...');
    loadChannelFeed(channelId);
  };

  const loadTrendingYouTube = async () => {
    if (!navigator.onLine) {
      toast('يوتيوب يحتاج إنترنت.');
      return;
    }
    if (!state.youtubeKey) {
      if (state.channels.length) {
        loadChannelsFeed();
        return;
      }
      requireYouTubeKey();
      return;
    }
    toast('جارٍ تحميل الرائج...');
    state.youtubeQuery = '';
    state.youtubeNextPage = '';
    state.youtubeLoaded = 0;
    state.youtubeResults = [];
    if (el.youtubeMore) el.youtubeMore.hidden = true;
    try {
      const url = 'https://www.googleapis.com/youtube/v3/videos' +
        `?part=snippet&chart=mostPopular&regionCode=SA&maxResults=50&key=${encodeURIComponent(state.youtubeKey)}`;
      const response = await fetch(url);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        const message = data && data.error && data.error.message ? data.error.message : `HTTP ${response.status}`;
        throw new Error(message);
      }
      const videos = (Array.isArray(data.items) ? data.items : []).map(normalizeDataVideo).filter(Boolean);
      state.youtubeResults = videos;
      state.youtubeLoaded = videos.length;
      showYouTubeResults(videos, 'الرائج الآن', `${videos.length} فيديو · YouTube Data API`);
    } catch (error) {
      toast(`تعذر تحميل الرائج: ${error.message}.`, 6000);
    }
  };

  const searchYouTube = async (pageToken = '', append = false) => {
    const typed = String(el.youtubeSearchInput.value || '').trim().slice(0, 200);
    const query = (append ? state.youtubeQuery : typed).slice(0, 200);
    if (!query) {
      toast('اكتب اسم الأغنية أو الفيديو أولاً.');
      return;
    }
    if (!navigator.onLine) {
      toast('البحث في يوتيوب يحتاج إنترنت.');
      return;
    }

    if (!state.youtubeKey && !append) {
      const saved = state.channels.find((channel) =>
        channel.title && (channel.title.includes(query) || query.includes(channel.title)));
      if (saved) {
        loadChannelFeed(saved.id, saved.title);
        return;
      }
    }

    if (state.youtubeBusy) return;
    state.youtubeBusy = true;

    if (!append) {
      state.youtubeQuery = query;
      state.youtubeNextPage = '';
      state.youtubeLoaded = 0;
      state.youtubeResults = [];
      if (el.youtubeMore) {
        el.youtubeMore.hidden = true;
        el.youtubeMore.disabled = true;
        el.youtubeMore.textContent = 'جارٍ التحميل...';
      }
    } else if (el.youtubeMore) {
      el.youtubeMore.disabled = true;
      el.youtubeMore.textContent = 'جارٍ التحميل...';
    }

    const collectVideos = (rawItems) => {
      const seen = new Set(state.youtubeResults.map((video) => video.id));
      return (Array.isArray(rawItems) ? rawItems : [])
        .map(normalizeFeedVideo)
        .filter((video) => video && !seen.has(video.id));
    };

    const runDataSearch = async (cursor) => {
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        maxResults: '50',
        order: 'relevance',
        videoEmbeddable: 'true',
        safeSearch: 'moderate',
        q: query,
        key: state.youtubeKey
      });
      if (cursor) params.set('pageToken', cursor);

      const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        const message = data && data.error && data.error.message ? data.error.message : `HTTP ${response.status}`;
        throw new Error(message);
      }
      return {
        videos: collectVideos(data.items),
        nextPage: String(data.nextPageToken || ''),
        source: 'YouTube Data API'
      };
    };

    const runServerSearch = async (cursor) => {
      const params = new URLSearchParams({ q: query });
      if (cursor) params.set('cursor', cursor);

      const response = await fetch(`/api/youtube/search?${params.toString()}`, {
        headers: { Accept: 'application/json' }
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        const message = data && data.error === 'rate_limited'
          ? 'طلبات كثيرة، انتظر دقيقة ثم حاول'
          : `HTTP ${response.status}`;
        throw new Error(message);
      }
      return {
        videos: collectVideos(data.items),
        nextPage: String(data.next || ''),
        source: 'YouTube · بحث داخل التطبيق'
      };
    };

    toast(append ? 'جارٍ تحميل المزيد من النتائج...' : 'جارٍ البحث في يوتيوب...');
    try {
      let result;
      if (state.youtubeKey) {
        try {
          result = await runDataSearch(pageToken);
        } catch (apiError) {
          result = await runServerSearch(pageToken);
        }
      } else {
        result = await runServerSearch(pageToken);
      }

      state.youtubeResults = append ? state.youtubeResults.concat(result.videos) : result.videos;
      state.youtubeNextPage = result.nextPage;
      state.youtubeLoaded = state.youtubeResults.length;

      const meta = `${state.youtubeLoaded} فيديو · ${result.source}${state.youtubeNextPage ? ' · المزيد متاح' : ''}`;
      showYouTubeResults(result.videos, `نتائج: ${query}`, meta, {
        append,
        nextPage: state.youtubeNextPage
      });

      if (append) {
        toast(result.videos.length ? `تمت إضافة ${result.videos.length} فيديو — الإجمالي ${state.youtubeLoaded}.` : 'لا توجد نتائج إضافية.');
      } else if (result.videos.length) {
        toast(`تم العثور على ${result.videos.length} فيديو.`);
      }
    } catch (error) {
      toast(`تعذر البحث في يوتيوب: ${error.message}.`, 6500);
    } finally {
      state.youtubeBusy = false;
      if (el.youtubeMore) {
        el.youtubeMore.disabled = false;
        el.youtubeMore.textContent = 'عرض المزيد من النتائج';
        el.youtubeMore.hidden = !state.youtubeNextPage;
      }
    }
  };

  $('#btnYoutubeSearch').addEventListener('click', () => searchYouTube());
  if (el.youtubeMore) {
    el.youtubeMore.addEventListener('click', () => {
      if (state.youtubeNextPage) searchYouTube(state.youtubeNextPage, true);
    });
  }
  $('#youtubeSearchInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      searchYouTube();
    }
  });
  $('#btnYoutubeTrending').addEventListener('click', loadTrendingYouTube);
  $('#btnYoutubeSubs').addEventListener('click', loadChannelsFeed);
  if (el.btnAddChannel) el.btnAddChannel.addEventListener('click', addChannel);
  if (el.ytChannelInput) {
    el.ytChannelInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addChannel();
      }
    });
  }
  $$('#youtubeSuggest button[data-query]').forEach((button) => {
    button.addEventListener('click', () => {
      el.youtubeSearchInput.value = button.dataset.query || button.textContent || '';
      searchYouTube();
    });
  });

  // ---------- Settings ----------
  const syncSettingsFields = () => {
    el.settingsCamUrl.value = state.camUrl;
    el.camUrlInput.value = state.camUrl;
    if (el.youtubeApiKeyInput) el.youtubeApiKeyInput.value = state.youtubeKey;
    if (state.map) {
      const center = state.map.getCenter();
      el.mapLatInput.value = center.lat.toFixed(6);
      el.mapLngInput.value = center.lng.toFixed(6);
    } else {
      el.mapLatInput.value = state.mapCenter.lat.toFixed(6);
      el.mapLngInput.value = state.mapCenter.lng.toFixed(6);
    }
  };

  $('#btnSettingsSaveCam').addEventListener('click', () => connectCamera(el.settingsCamUrl.value));
  $('#btnSettingsTestCam').addEventListener('click', () => {
    const url = el.settingsCamUrl.value.trim();
    if (!url) {
      toast('أدخل رابط الكاميرا أولاً.');
      return;
    }
    connectCamera(url);
    go('camera');
  });

  $('#btnSaveYoutubeKey').addEventListener('click', () => {
    const key = String(el.youtubeApiKeyInput?.value || '').trim();
    if (key.length > 128 || !/^AIza[0-9A-Za-z_-]{20,128}$/.test(key)) {
      toast('المفتاح يبدو غير صحيح. مفتاح YouTube Data API يبدأ بـ AIza.');
      return;
    }
    state.youtubeKey = key;
    localStorage.setItem(STORE.youtubeKey, key);
    updateYoutubeCard();
    toast('تم حفظ مفتاح يوتيوب على هذا الجهاز.');
  });

  $('#btnClearYoutubeKey').addEventListener('click', () => {
    state.youtubeKey = '';
    localStorage.removeItem(STORE.youtubeKey);
    if (el.youtubeApiKeyInput) el.youtubeApiKeyInput.value = '';
    updateYoutubeCard();
    toast('تم مسح مفتاح يوتيوب.');
  });

  $('#btnClearTileCache').addEventListener('click', async () => {
    if (!('caches' in window)) {
      toast('التخزين غير مدعوم.');
      return;
    }
    try {
      await caches.delete(TILE_CACHE);
      toast('تم مسح كاش الخريطة.');
    } catch (error) {
      toast('تعذر مسح كاش الخريطة.');
    }
  });

  // ---------- Install / PWA ----------
  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const showInstallHelp = async () => {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      const result = await state.deferredPrompt.userChoice;
      state.deferredPrompt = null;
      if (result && result.outcome === 'accepted') {
        el.installBanner.hidden = true;
        toast('تم بدء تثبيت TM HUB.');
      }
      return;
    }

    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) {
      toast('على iPhone/iPad: اضغط زر المشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية».', 6000);
    } else if (/Android/i.test(ua)) {
      toast('على Android: افتح قائمة المتصفح ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', 5000);
    } else {
      toast('افتح التطبيق من متصفح يدعم PWA، ثم اختر «تثبيت».', 5000);
    }
  };

  const maybeShowInstallBanner = () => {
    if (isStandalone()) return;
    if (localStorage.getItem(STORE.installDismissed) === '1') return;
    if (state.deferredPrompt) {
      el.installBanner.hidden = false;
      el.installBtn.hidden = false;
    }
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.deferredPrompt = event;
    maybeShowInstallBanner();
  });

  window.addEventListener('appinstalled', () => {
    state.deferredPrompt = null;
    el.installBanner.hidden = true;
    el.installBtn.hidden = true;
    toast('تم تثبيت TM HUB.');
  });

  $('#btnInstallNow').addEventListener('click', showInstallHelp);
  $('#btnDismissInstall').addEventListener('click', () => {
    el.installBanner.hidden = true;
    localStorage.setItem(STORE.installDismissed, '1');
  });
  $('#btnInstallSettings').addEventListener('click', showInstallHelp);
  el.installBtn.addEventListener('click', showInstallHelp);

  window.addEventListener('hashchange', () => {
    const hash = location.hash.replace('#', '');
    const target = hash && el.screens.some((section) => section.dataset.screen === hash) ? hash : 'home';
    if (target !== state.screen) go(target);
  });

  // ---------- Car dashboard: clock + speed ----------
  const dash = {
    clock: document.getElementById('dashClock'),
    clockZone: document.getElementById('dashClockZone'),
    speedValue: document.getElementById('speedValue'),
    speedRing: document.getElementById('speedRing'),
    gps: document.getElementById('dashGps'),
    location: document.getElementById('dashLocation')
  };

  const pad2 = (n) => String(n).padStart(2, '0');
  const deviceTimeZone = () => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (e) {
      return '';
    }
  };
  const clockLocale = () => {
    const lang = (window.TM_I18N && window.TM_I18N.getLang) ? window.TM_I18N.getLang() : 'ar';
    // Force Latin digits but keep localized AM/PM labels; 12-hour clock always.
    return lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US';
  };
  const formatClock = () => {
    const now = new Date();
    let timeText = '';
    try {
      timeText = new Intl.DateTimeFormat(clockLocale(), {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }).format(now);
    } catch (e) {
      const hours = now.getHours() % 12 || 12;
      timeText = hours + ':' + pad2(now.getMinutes()) + ' ' + (now.getHours() < 12 ? 'AM' : 'PM');
    }
    return { time: timeText, zone: deviceTimeZone() };
  };
  const updateClock = () => {
    const { time, zone } = formatClock();
    if (dash.clock) dash.clock.textContent = time;
    if (dash.clockZone) {
      if (zone) {
        dash.clockZone.textContent = zone.replace(/_/g, ' ');
        dash.clockZone.hidden = false;
      } else {
        dash.clockZone.hidden = true;
      }
    }
    if (el.cameraTime) el.cameraTime.textContent = time;
  };

  let dashSpeedWatchId = null;
  let dashLastFix = 0;
  const setDashSpeed = (kmh) => {
    const v = Math.max(0, Math.min(999, Math.round(kmh)));
    if (dash.speedValue) dash.speedValue.textContent = String(v);
    if (dash.speedRing) {
      const scale = 180; // full ring = 180 km/h
      const circumference = 2 * Math.PI * 96;
      const arc = circumference * 0.78; // matches CSS dash 530/700
      const pct = Math.min(v / scale, 1);
      dash.speedRing.style.strokeDasharray = (arc * pct).toFixed(1) + ' ' + circumference.toFixed(1);
    }
  };
  const setDashGps = (text) => {
    if (dash.gps) dash.gps.textContent = text;
  };
  const setDashLocation = (lat, lng) => {
    if (!dash.location) return;
    if (typeof lat !== 'number' || typeof lng !== 'number') { dash.location.textContent = '--'; return; }
    dash.location.textContent = lat.toFixed(4) + ', ' + lng.toFixed(4);
  };
  const handleDashPosition = (position) => {
    const c = position && position.coords ? position.coords : {};
    if (typeof c.latitude === 'number' && typeof c.longitude === 'number') {
      dashLastFix = Date.now();
      setDashLocation(c.latitude, c.longitude);
      state.lastKnownCoords = { lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, at: Date.now() };
      setDashGps(t('status.connected'));
      if (state.map && state.marker) {
        state.marker.setLatLng([c.latitude, c.longitude]);
        if (state.accuracyCircle) {
          state.accuracyCircle.setLatLng([c.latitude, c.longitude]).setRadius(Math.max(Number(c.accuracy) || 0, 15));
          if (!state.map.hasLayer(state.accuracyCircle)) state.accuracyCircle.addTo(state.map);
        }
        // Center once on first real GPS fix so user sees correct location.
        if (!state.located) {
          state.located = true;
          state.map.setView([c.latitude, c.longitude], 16, { animate: false });
          saveCenter();
        }
      }
    }
    if (typeof c.speed === 'number' && c.speed >= 0) {
      setDashSpeed(c.speed * 3.6);
    } else {
      setDashSpeed(0);
    }
  };
  const handleDashError = () => {
    setDashGps(t('status.notConnected'));
  };
  const startSpeedWatch = () => {
    if (!navigator.geolocation || dashSpeedWatchId !== null) return;
    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    try {
      dashSpeedWatchId = navigator.geolocation.watchPosition(handleDashPosition, handleDashError, {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000
      });
    } catch (e) {
      dashSpeedWatchId = null;
    }
  };
  const stopSpeedWatch = () => {
    if (dashSpeedWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(dashSpeedWatchId);
      dashSpeedWatchId = null;
    }
  };
  // If no GPS fix for 20s, show 0 instead of a stale speed.
  setInterval(() => {
    if (dashLastFix && Date.now() - dashLastFix > 20000) setDashSpeed(0);
  }, 5000);

  // ---------- Boot ----------
  const boot = () => {
    startSpeedWatch();
    if (window.TM_I18N) {
      window.TM_I18N.applyLang(window.TM_I18N.getLang());
      const langSel = document.getElementById('langSelect');
      if (langSel) {
        langSel.value = window.TM_I18N.getLang();
        langSel.addEventListener('change', () => {
          window.TM_I18N.applyLang(langSel.value);
          updateNetworkPills();
          renderPlaylist();
          updateClock();
          if (state.map && state.poiItems.length) renderPois();
          if (state.map && state.screen === 'map') loadPois(true);
          const closeBtn = el.mapEl ? el.mapEl.querySelector('.map-close-btn') : null;
          if (closeBtn) closeBtn.textContent = '✕ ' + window.TM_I18N.t('map.close');
          const retryBtn = el.mapEl ? el.mapEl.querySelector('.map-retry-btn') : null;
          if (retryBtn) retryBtn.textContent = window.TM_I18N.t('map.retry');
          toast(window.TM_I18N.t('toast.langChanged'));
        });
      }
    }
    const storedCam = localStorage.getItem(STORE.camUrl) || '';
    const validatedCam = normalizeStreamUrl(storedCam);
    state.camUrl = validatedCam.url || '';
    if (storedCam && !validatedCam.url) localStorage.removeItem(STORE.camUrl);
    el.camUrlInput.value = state.camUrl;
    el.settingsCamUrl.value = state.camUrl;

    const storedKey = localStorage.getItem(STORE.youtubeKey) || '';
    if (/^AIza[0-9A-Za-z_-]{20,128}$/.test(storedKey)) {
      state.youtubeKey = storedKey;
    } else {
      state.youtubeKey = '';
      if (storedKey) localStorage.removeItem(STORE.youtubeKey);
    }

    const hash = location.hash.replace('#', '');
    setupMap();
    go(hash && el.screens.some((section) => section.dataset.screen === hash) ? hash : 'home');
    updateNetworkPills();
    updateClock();
    updateClock();
    setInterval(updateClock, 10000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateClock(); });
    renderPlaylist();
    restoreStoredTracks();
    renderChannels();
    updateYoutubeCard();

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(() => {
        // The app still works without offline caching.
      });
    }

    if (isStandalone()) {
      el.installBanner.hidden = true;
      el.installBtn.hidden = true;
    } else {
      setTimeout(maybeShowInstallBanner, 1200);
    }

    if (el.appVersion) {
      el.appVersion.textContent = 'TM HUB · Link 1.1.17';
    }
  };

  boot();
})();
